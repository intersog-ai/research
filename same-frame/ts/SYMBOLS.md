# Symbol map: which TS module (src/core/<module>.ts) exports each C function

Import by C name from the owning module. Functions listed under `stubs` are UI no-ops already written; do not re-implement them.

- **alloc.ts**: initMapArrays
- **budget.ts**: DoBudget, DoBudgetFromMenu, DoBudgetNow, InitFundingLevel, ReallyDrawBudgetWindow, ReallyDrawCurrPercents, SetBudget, SetBudgetValues, ShowBudgetWindowAndStartWaiting, UpdateBudget, UpdateBudgetWindow, drawBudgetWindow, drawCurrPercents
- **con.ts**: ConnecTile, _FixSingle, _FixZone, _LayDoze, _LayRail, _LayRoad, _LayWire
- **disast.ts**: DoDisasters, DoFlood, FireBomb, MakeEarthquake, MakeFire, MakeFlood, MakeMeltdown, ScenarioDisaster, SetFire, Vunerable
- **eval.ts**: AverageTrf, CityEvaluation, DoPopNum, DoProblems, DoVotes, EvalInit, GetAssValue, GetFire, GetScore, GetUnemployment, VoteProblems
- **fileio.ts**: DidLoadCity, DidLoadScenario, DidSaveCity, DidntLoadCity, DidntSaveCity, DoSaveCityAs, LoadCity, LoadScenario, SaveCity, SaveCityAs, _half_swap_longs, _load_file, _load_long, _load_short, _save_long, _save_short, _swap_longs, _swap_shorts, loadFile, saveFile
- **gen.ts**: BRivPlop, ClearMap, ClearUnnatural, DoBRiv, DoRivers, DoSRiv, DoTrees, ERand, GenerateMap, GenerateNewCity, GenerateSomeCity, GetRandStart, IsTree, MakeIsland, MakeLakes, MakeNakedIsland, MoveMap, PutOnMap, SRivPlop, SmoothRiver, SmoothTrees, SmoothWater, TreeSplash
- **init.ts**: InitWillStuff, ResetEditorState, ResetMapState
- **msg.ts**: CheckGrowth, ClearMes, DoAutoGoto, DoLoseGame, DoScenarioScore, DoShowPicture, DoWinGame, SendMes, SendMesAt, SendMessages, SetMessageField, doMessage
- **power.ts**: DoPowerScan, MoveMapSim, PullPowerStack, PushPowerStack, SetPowerBit, TestForCond, TestPowerBit
- **rand.ts**: sim_rand, sim_srand
- **scan.ts**: ClrTemArray, CrimeScan, DistIntMarket, GetDisCC, GetPDen, GetPValue, SmoothFSMap, SmoothPSMap, SmoothTerrain
- **sim.ts**: ClearCensus, CoalSmoke, CollectTax, DoAirport, DoBridge, DoFire, DoMeltdown, DoNilPower, DoRadTile, DoRail, DoRoad, DoSPZone, DoSimInit, DrawStadium, FireZone, GetBoatDis, InitSimMemory, MapScan, Rand, Rand16, Rand16Signed, RepairZone, SeedRand, SetCommonInits, SetValves, SimFrame, SimLoadInit, Simulate, TakeCensus, UpdateFundEffects
- **sprite.ts**: CanDriveOn, CheckSpriteCollision, Destroy, DestroyAllSprites, DestroySprite, DoAirplaneSprite, DoBusSprite, DoCopterSprite, DoExplosionSprite, DoMonsterSprite, DoShipSprite, DoSpriteCmd, DoTornadoSprite, DoTrainSprite, DrawObjects, DrawSprite, ExplodeSprite, GenerateBus, GenerateCopter, GeneratePlane, GenerateShip, GenerateTrain, GetChar, GetDir, GetDis, GetSprite, InitSprite, MakeAirCrash, MakeExplosion, MakeExplosionAt, MakeMonster, MakeNewSprite, MakeShipHere, MakeSprite, MakeTornado, MonsterHere, MoveObjects, NewSprite, OFireZone, SPRITECMD_GET_STR, SpriteCmd, SpriteCmdInit, SpriteNotInBounds, StartFire, TryOther, TurnTo, checkWet, sprite_command_init
- **stubs.ts**: ChangeCensus, ChangeEval, DoEarthQuake, DoNewGame, DoUpdateHeads, Eval, EventuallyRedrawView, GetIndString, InitGraphMax, InvalidateEditors, InvalidateMaps, Kick, MakeSound, MakeSoundOn, Pause, RandomlySeedRand, ResetLastKeys, SetGameLevel, TickCount, UpdateFunds, doAllGraphs, initGraphs, makeDollarDecimalStr, setAnyCityName, setCityName, setSkips, setSpeed
- **tool.ts**: ChalkStart, ChalkTo, ChalkTool, DidTool, DoPendTool, DoSetWandState, DoShowZoneStatus, DoTool, EraserStart, EraserTo, EraserTool, InkInBox, ToolDown, ToolDrag, ToolUp, airport_tool, bulldozer_tool, check3x3, check3x3border, check4x4, check4x4border, check6x6, check6x6border, checkBigZone, checkSize, coal_power_plant_tool, commercial_tool, current_tool, doZoneStatus, do_tool, fire_dept_tool, getDensityStr, industrial_tool, network_tool, nuclear_power_plant_tool, park_tool, police_dept_tool, put3x3Rubble, put4x4Rubble, put6x6Rubble, putDownNetwork, putDownPark, query_tool, rail_tool, residential_tool, road_tool, seaport_tool, setWandState, special_tool, stadium_tool, tally, wire_tool
- **traf.ts**: DriveDone, GetFromMap, MakeTraf, PullPos, PushPos, RoadTest, SetTrafMem, TryDrive, TryGo
- **wstubs.ts**: DoPlayNewCity, DoReallyStartGame, DoStartLoad, DoStartScenario, DropFireBombs, GameStarted, InitGame, NewPtr, ReallyQuit, SetFunds, Spend
- **zone.ts**: BuildHouse, CZPop, ComPlop, DoComIn, DoComOut, DoCommercial, DoFreePop, DoHospChur, DoIndIn, DoIndOut, DoIndustrial, DoResIn, DoResOut, DoResidential, DoZone, EvalCom, EvalInd, EvalLot, EvalRes, GetCRVal, IZPop, IncROG, IndPlop, MakeHosp, RZPop, ResPlop, SetSmoke, ZonePlop
