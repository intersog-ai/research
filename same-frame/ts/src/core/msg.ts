// Copyright (C) 1989 - 2007 Electronic Arts Inc. Modified version: TypeScript transliteration, 2026, Intersog.
// GNU GPL v3 or later, with the additional terms per GPL Section 7 reproduced in NOTICE.md (no trademark rights;
// modified versions must not be identified as the original program). Not the original program.
// Port of s_msg.c (Micropolis, GPLv3). Transliterated; see notes/eval-msg-disast-budget.md
import { G } from './state';
import { s16, i32, f32 } from './cint';
import { Rand } from './sim';
import { Eval, MakeSound, GetIndString, TickCount } from './stubs';

/* comefrom: Simulate */
export function SendMessages(): void {
  let z: number;
  let PowerPop: number;
  let TM: number;

  if ((G.ScenarioID) && (G.ScoreType) && (G.ScoreWait)) {
    G.ScoreWait = s16(G.ScoreWait - 1);
    if (!G.ScoreWait)
      DoScenarioScore(G.ScoreType);
  }

  CheckGrowth();

  G.TotalZPop = s16(G.ResZPop + G.ComZPop + G.IndZPop);
  PowerPop = s16(G.NuclearPop + G.CoalPop);

  z = G.CityTime & 63;

  switch (z) {
    case 1:
      if ((G.TotalZPop >> 2) >= G.ResZPop)
        SendMes(1); /* need Res */
      break;
    case 5:
      if ((G.TotalZPop >> 3) >= G.ComZPop)
        SendMes(2); /* need Com */
      break;
    case 10:
      if ((G.TotalZPop >> 3) >= G.IndZPop)
        SendMes(3); /* need Ind */
      break;
    case 14:
      if ((G.TotalZPop > 10) && ((G.TotalZPop << 1) > G.RoadTotal))
        SendMes(4);
      break;
    case 18:
      if ((G.TotalZPop > 50) && (G.TotalZPop > G.RailTotal))
        SendMes(5);
      break;
    case 22:
      if ((G.TotalZPop > 10) && (PowerPop === 0))
        SendMes(6); /* need Power */
      break;
    case 26:
      if ((G.ResPop > 500) && (G.StadiumPop === 0)) {
        SendMes(7); /* need Stad */
        G.ResCap = 1;
      } else
        G.ResCap = 0;
      break;
    case 28:
      if ((G.IndPop > 70) && (G.PortPop === 0)) {
        SendMes(8);
        G.IndCap = 1;
      } else G.IndCap = 0;
      break;
    case 30:
      if ((G.ComPop > 100) && (G.APortPop === 0)) {
        SendMes(9);
        G.ComCap = 1;
      } else G.ComCap = 0;
      break;
    case 32:
      TM = f32(G.unPwrdZCnt + G.PwrdZCnt); /* dec score for unpowered zones */
      if (TM)
        if (f32(f32(G.PwrdZCnt) / TM) < 0.7) // float promoted to double for compare with .7
          SendMes(15);
      break;
    case 35:
      if (G.PolluteAverage > /* 80 */ 60)
        SendMes(-10);
      break;
    case 42:
      if (G.CrimeAverage > 100)
        SendMes(-11);
      break;
    case 45:
      if ((G.TotalPop > 60) && (G.FireStPop === 0))
        SendMes(13);
      break;
    case 48:
      if ((G.TotalPop > 60) && (G.PolicePop === 0))
        SendMes(14);
      break;
    case 51:
      if (G.CityTax > 12)
        SendMes(16);
      break;
    case 54:
      if ((G.RoadEffect < 20) && (G.RoadTotal > 30))
        SendMes(17);
      break;
    case 57:
      if ((G.FireEffect < 700) && (G.TotalPop > 20))
        SendMes(18);
      break;
    case 60:
      if ((G.PoliceEffect < 700) && (G.TotalPop > 20))
        SendMes(19);
      break;
    case 63:
      if (G.TrafficAverage > 60)
        SendMes(-12);
      break;
  }
}

/* comefrom: SendMessages */
export function CheckGrowth(): void {
  let ThisCityPop: number;
  let z: number;

  if (!(G.CityTime & 3)) {
    z = 0;
    ThisCityPop = i32(((G.ResPop) + (G.ComPop * 8) + (G.IndPop * 8)) * 20);
    if (G.LastCityPop) {
      if ((G.LastCityPop < 2000) && (ThisCityPop >= 2000)) z = 35;
      if ((G.LastCityPop < 10000) && (ThisCityPop >= 10000)) z = 36;
      if ((G.LastCityPop < 50000) && (ThisCityPop >= 50000)) z = 37;
      if ((G.LastCityPop < 100000) && (ThisCityPop >= 100000)) z = 38;
      if ((G.LastCityPop < 500000) && (ThisCityPop >= 500000)) z = 39;
    }
    if (z)
      if (z !== G.LastCategory) {
        SendMes(-z);
        G.LastCategory = z;
      }
    G.LastCityPop = ThisCityPop;
  }
}

/* comefrom: SendMessages */
export function DoScenarioScore(type: number): void {
  let z: number;

  z = -200; /* you lose */
  switch (type) {
    case 1: /* Dullsville */
      if (G.CityClass >= 4) z = -100;
      break;
    case 2: /* San Francisco */
      if (G.CityClass >= 4) z = -100;
      break;
    case 3: /* Hamburg */
      if (G.CityClass >= 4) z = -100;
      break;
    case 4: /* Bern */
      if (G.TrafficAverage < 80) z = -100;
      break;
    case 5: /* Tokyo */
      if (G.CityScore > 500) z = -100;
      break;
    case 6: /* Detroit */
      if (G.CrimeAverage < 60) z = -100;
      break;
    case 7: /* Boston */
      if (G.CityScore > 500) z = -100;
      break;
    case 8: /* Rio de Janeiro */
      if (G.CityScore > 500) z = -100;
      break;
  }
  ClearMes();
  SendMes(z);

  if (z === -200)
    DoLoseGame();
}

export function ClearMes(): void {
  G.MessagePort = 0;
  G.MesX = 0;
  G.MesY = 0;
  G.LastPicNum = 0;
}

/* comefrom: MakeEarthquake MakeFire MakeFire MakeFlood SendMessages
             CheckGrowth DoScenarioScore DoPowerScan */
export function SendMes(Mnum: number): number {
  if (Mnum < 0) {
    if (Mnum !== G.LastPicNum) {
      G.MessagePort = s16(Mnum);
      G.MesX = 0;
      G.MesY = 0;
      G.LastPicNum = s16(Mnum);
      return (1);
    }
  } else {
    if (!(G.MessagePort)) {
      G.MessagePort = s16(Mnum);
      G.MesX = 0;
      G.MesY = 0;
      return (1);
    }
  }
  return (0);
}

/* comefrom: DoExplosion DoCopter ExplodeObject */
export function SendMesAt(Mnum: number, x: number, y: number): void {
  if (SendMes(s16(Mnum))) {
    G.MesX = s16(x);
    G.MesY = s16(y);
  }
}

export function doMessage(): void {
  let messageStr: string;
  let pictId: number;
  let firstTime: number;

  messageStr = '';

  if (G.MessagePort) {
    G.MesNum = G.MessagePort;
    G.MessagePort = 0;
    G.LastMesTime = i32(TickCount());
    firstTime = 1;
  } else {
    firstTime = 0;
    if (G.MesNum === 0) return;
    if (G.MesNum < 0) {
      G.MesNum = s16(-G.MesNum);
      G.LastMesTime = i32(TickCount());
    } else if (i32(TickCount() - G.LastMesTime) > (60 * 30)) {
      G.MesNum = 0;
      return;
    }
  }
  if (firstTime) {
    switch ((G.MesNum < 0) ? -G.MesNum : G.MesNum) {
      case 12:
        if (Rand(5) === 1) {
          MakeSound("city", "HonkHonk-Med");
        } else if (Rand(5) === 1) {
          MakeSound("city", "HonkHonk-Low");
        } else if (Rand(5) === 1) {
          MakeSound("city", "HonkHonk-High");
        }
        break;
      case 11:
      case 20:
      case 22:
      case 23:
      case 24:
      case 25:
      case 26:
      case 27:
        MakeSound("city", "Siren");
        break;
      case 21:
        MakeSound("city", "Monster -speed [MonsterSpeed]");
        break;
      case 30:
        MakeSound("city", "Explosion-Low");
        MakeSound("city", "Siren");
        break;
      case 43:
        MakeSound("city", "Explosion-High");
        MakeSound("city", "Explosion-Low");
        MakeSound("city", "Siren");
        break;
      case 44:
        MakeSound("city", "Siren");
        break;
    }
  }

  if (G.MesNum >= 0) {
    if (G.MesNum === 0)
      return;

    if (G.MesNum > 60) {
      G.MesNum = 0;
      return;
    }

    messageStr = GetIndString(301, G.MesNum);
    if (G.MesX || G.MesY) {
      /* TODO: draw goto button */
    }

    if (G.autoGo && (G.MesX || G.MesY)) {
      DoAutoGoto(G.MesX, G.MesY, messageStr);
      G.MesX = 0;
      G.MesY = 0;
    } else {
      SetMessageField(messageStr);
    }

  } else { /* picture message */
    pictId = s16(-(G.MesNum));

    if (pictId < 43)
      messageStr = GetIndString(301, pictId);
    else
      messageStr = '';

    DoShowPicture(pictId);

    G.MessagePort = pictId; /* resend text message */

    if (G.autoGo && (G.MesX || G.MesY)) {

      DoAutoGoto(G.MesX, G.MesY, messageStr);
      G.MesX = 0;
      G.MesY = 0;
    }
  }
}

export function DoAutoGoto(x: number, y: number, msg: string): number {
  SetMessageField(msg);
  Eval(`UIAutoGoto ${x} ${y}`);
  return 0;
}

export function SetMessageField(str: string): number {
  if (!G.HaveLastMessage ||
      G.LastMessage !== str) {
    G.LastMessage = str;
    G.HaveLastMessage = 1;
    Eval(`UISetMessage {${str}}`);
  }
  return 0;
}

export function DoShowPicture(id: number): number {
  Eval(`UIShowPicture ${id}`);
  return 0;
}

export function DoLoseGame(): number {
  Eval("UILoseGame");
  return 0;
}

export function DoWinGame(): number {
  Eval("UIWinGame");
  return 0;
}
