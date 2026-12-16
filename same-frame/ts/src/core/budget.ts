// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of w_budget.c (Micropolis, GPLv3). Transliterated; see notes/eval-msg-disast-budget.md
import { G } from './state';
import { s16, i32, f32, ftoi } from './cint';
import { Eval, Pause, DoUpdateHeads, makeDollarDecimalStr } from './stubs';
import { Spend } from './wstubs';
import { ClearMes, SendMes } from './msg';

export function InitFundingLevel(): void {
  G.firePercent = f32(1.0); /* 1.0 */
  G.fireValue = 0;
  G.policePercent = f32(1.0); /* 1.0 */
  G.policeValue = 0;
  G.roadPercent = f32(1.0); /* 1.0 */
  G.roadValue = 0;
  drawBudgetWindow();
  drawCurrPercents();
}

export function DoBudget(): number {
  DoBudgetNow(0);
  return 0;
}

export function DoBudgetFromMenu(): number {
  DoBudgetNow(1);
  return 0;
}

export function DoBudgetNow(fromMenu: number): number {
  let yumDuckets: number;
  let total: number;
  let moreDough: number;
  let fireInt: number, policeInt: number, roadInt: number;

  // (int)(((float)Fund) * percent): float * float, truncated to int
  fireInt = ftoi(f32(f32(G.FireFund) * G.firePercent));
  policeInt = ftoi(f32(f32(G.PoliceFund) * G.policePercent));
  roadInt = ftoi(f32(f32(G.RoadFund) * G.roadPercent));

  total = i32(fireInt + policeInt + roadInt);

  yumDuckets = i32(G.TaxFund + G.TotalFunds);

  if (yumDuckets > total) {
    G.fireValue = fireInt;
    G.policeValue = policeInt;
    G.roadValue = roadInt;
  } else if (total > 0) {
    if (yumDuckets > roadInt) {
      G.roadValue = roadInt;
      yumDuckets = i32(yumDuckets - roadInt);

      if (yumDuckets > fireInt) {
        G.fireValue = fireInt;
        yumDuckets = i32(yumDuckets - fireInt);

        if (yumDuckets > policeInt) {
          G.policeValue = policeInt;
          yumDuckets = i32(yumDuckets - policeInt);
        } else {
          G.policeValue = yumDuckets;
          if (yumDuckets > 0)
            G.policePercent = f32(f32(yumDuckets) / f32(G.PoliceFund));
          else
            G.policePercent = f32(0.0);
        }
      } else {
        G.fireValue = yumDuckets;
        G.policeValue = 0;
        G.policePercent = f32(0.0);
        if (yumDuckets > 0)
          G.firePercent = f32(f32(yumDuckets) / f32(G.FireFund));
        else
          G.firePercent = f32(0.0);
      }
    } else {
      G.roadValue = yumDuckets;
      if (yumDuckets > 0)
        G.roadPercent = f32(f32(yumDuckets) / f32(G.RoadFund));
      else
        G.roadPercent = f32(0.0);

      G.fireValue = 0;
      G.policeValue = 0;
      G.firePercent = f32(0.0);
      G.policePercent = f32(0.0);
    }
  } else {
    G.fireValue = 0;
    G.policeValue = 0;
    G.roadValue = 0;
    G.firePercent = f32(1.0);
    G.policePercent = f32(1.0);
    G.roadPercent = f32(1.0);
  }

  G.fireMaxValue = G.FireFund;
  G.policeMaxValue = G.PoliceFund;
  G.roadMaxValue = G.RoadFund;

  drawCurrPercents();

  noMoney: for (;;) {
    if ((!G.autoBudget) || fromMenu) {
      if (!G.autoBudget) {
        /* TODO: append the the current year to the budget string */
      }

      ShowBudgetWindowAndStartWaiting();

      if (!fromMenu) {
        G.FireSpend = G.fireValue;
        G.PoliceSpend = G.policeValue;
        G.RoadSpend = G.roadValue;

        total = i32(G.FireSpend + G.PoliceSpend + G.RoadSpend);
        moreDough = i32(G.TaxFund - total);
        Spend(i32(-moreDough));
      }
      drawBudgetWindow();
      drawCurrPercents();
      DoUpdateHeads();

    } else { /* autoBudget & !fromMenu */
      if ((yumDuckets) > total) {
        moreDough = i32(G.TaxFund - total);
        Spend(i32(-moreDough));
        G.FireSpend = G.FireFund;
        G.PoliceSpend = G.PoliceFund;
        G.RoadSpend = G.RoadFund;
        drawBudgetWindow();
        drawCurrPercents();
        DoUpdateHeads();
      } else {
        G.autoBudget = 0; /* XXX: force autobudget */
        G.MustUpdateOptions = 1;
        ClearMes();
        SendMes(29);
        continue noMoney; // goto noMoney
      }
    }
    break;
  }
  return 0;
}

export function drawBudgetWindow(): number {
  G.MustDrawBudgetWindow = 1;
  return 0;
}

export function ReallyDrawBudgetWindow(): number {
  let cashFlow: number, cashFlow2: number;
  let dollarStr: string, collectedStr: string,
    flowStr: string, previousStr: string, currentStr: string;

  cashFlow = s16(G.TaxFund - G.fireValue - G.policeValue - G.roadValue);

  cashFlow2 = cashFlow;
  if (cashFlow < 0) {
    cashFlow = s16(-cashFlow);
    dollarStr = makeDollarDecimalStr(`${cashFlow}`);
    flowStr = `-${dollarStr}`;
  } else {
    dollarStr = makeDollarDecimalStr(`${cashFlow}`);
    flowStr = `+${dollarStr}`;
  }

  previousStr = makeDollarDecimalStr(`${G.TotalFunds | 0}`);

  currentStr = makeDollarDecimalStr(`${i32(cashFlow2 + G.TotalFunds)}`);

  collectedStr = makeDollarDecimalStr(`${G.TaxFund | 0}`);

  SetBudget(flowStr, previousStr, currentStr, collectedStr, G.CityTax);
  return 0;
}

export function drawCurrPercents(): number {
  G.MustDrawCurrPercents = 1;
  return 0;
}

export function ReallyDrawCurrPercents(): number {
  const fireWant = makeDollarDecimalStr(`${G.fireMaxValue | 0}`);
  const policeWant = makeDollarDecimalStr(`${G.policeMaxValue | 0}`);
  const roadWant = makeDollarDecimalStr(`${G.roadMaxValue | 0}`);
  // (int)(QUAD * float): int converted to float, float multiply
  const fireGot = makeDollarDecimalStr(`${ftoi(f32(f32(G.fireMaxValue) * G.firePercent))}`);
  const policeGot = makeDollarDecimalStr(`${ftoi(f32(f32(G.policeMaxValue) * G.policePercent))}`);
  const roadGot = makeDollarDecimalStr(`${ftoi(f32(f32(G.roadMaxValue) * G.roadPercent))}`);

  SetBudgetValues(roadGot, roadWant,
    policeGot, policeWant,
    fireGot, fireWant);
  return 0;
}

export function UpdateBudgetWindow(): number {
  if (G.MustDrawCurrPercents) {
    ReallyDrawCurrPercents();
    G.MustDrawCurrPercents = 0;
  }
  if (G.MustDrawBudgetWindow) {
    ReallyDrawBudgetWindow();
    G.MustDrawBudgetWindow = 0;
  }
  return 0;
}

export function UpdateBudget(): number {
  drawCurrPercents();
  drawBudgetWindow();
  Eval("UIUpdateBudget");
  return 0;
}

/** UI only: shows the budget window. Eval and Pause are headless no-ops (as in the oracle stubs). */
export function ShowBudgetWindowAndStartWaiting(): number {
  Eval("UIShowBudgetAndWait");

  Pause();
  return 0;
}

export function SetBudget(flowStr: string, previousStr: string,
  currentStr: string, collectedStr: string, tax: number): number {
  Eval(`UISetBudget {${flowStr}} {${previousStr}} {${currentStr}} {${collectedStr}} {${tax}}`);
  return 0;
}

export function SetBudgetValues(roadGot: string, roadWant: string,
  policeGot: string, policeWant: string,
  fireGot: string, fireWant: string): number {
  Eval(`UISetBudgetValues {${roadGot}} {${roadWant}} ${ftoi(f32(G.roadPercent * 100))} ` +
    `{${policeGot}} {${policeWant}} ${ftoi(f32(G.policePercent * 100))} ` +
    `{${fireGot}} {${fireWant}} ${ftoi(f32(G.firePercent * 100))}`);
  return 0;
}
