# SYMBOLS: which TS module exports each C function

Import a function from its owner module by its exact C name: `import { P_TryMove } from "./p_map"`.
Functions listed for r_main.c, r_data.c, g_game.c are ported only where the game core needs them (see PORTING.md).

## p_maputl.c -> src/core/p_maputl.ts (agent A, 883 lines)
P_AproxDistance, P_PointOnLineSide, P_BoxOnLineSide, P_PointOnDivlineSide, P_MakeDivline, P_InterceptVector, P_LineOpening, P_UnsetThingPosition, P_SetThingPosition, PIT_AddLineIntercepts, PIT_AddThingIntercepts, P_TraverseIntercepts

## p_map.c -> src/core/p_map.ts (agent A, 1339 lines)
PIT_StompThing, P_TeleportMove, PIT_CheckLine, PIT_CheckThing, P_CheckPosition, P_TryMove, P_ThingHeightClip, P_HitSlideLine, PTR_SlideTraverse, P_SlideMove, PTR_AimTraverse, PTR_ShootTraverse, P_AimLineAttack, P_LineAttack, PTR_UseTraverse, P_UseLines, PIT_RadiusAttack, P_RadiusAttack, PIT_ChangeSector, P_ChangeSector

## p_sight.c -> src/core/p_sight.ts (agent A, 349 lines)
P_DivlineSide, P_InterceptVector2, P_CrossSubsector, P_CrossBSPNode, P_CheckSight

## r_main.c -> src/core/r_main.ts (agent A, 898 lines)
R_AddPointToBox, R_PointOnSide, R_PointOnSegSide, R_PointToAngle, R_PointToAngle2, R_PointToDist, R_InitPointToAngle, R_ScaleFromGlobalAngle, R_InitTables, R_InitTextureMapping, R_InitLightTables, R_SetViewSize, R_ExecuteSetViewSize, R_Init, R_PointInSubsector, R_SetupFrame, R_RenderPlayerView

## tables.c -> src/core/tables.ts (agent A, 2130 lines)
SlopeDiv

## m_bbox.c -> src/core/m_bbox.ts (agent A, 64 lines)
M_ClearBox, M_AddToBox

## p_enemy.c -> src/core/p_enemy.ts (agent B, 2008 lines)
P_RecursiveSound, P_NoiseAlert, P_CheckMeleeRange, P_CheckMissileRange, P_Move, P_TryWalk, P_NewChaseDir, P_LookForPlayers, A_KeenDie, A_Look, A_Chase, A_FaceTarget, A_PosAttack, A_SPosAttack, A_CPosAttack, A_CPosRefire, A_SpidRefire, A_BspiAttack, A_TroopAttack, A_SargAttack, A_HeadAttack, A_CyberAttack, A_BruisAttack, A_SkelMissile, A_Tracer, A_SkelWhoosh, A_SkelFist, PIT_VileCheck, A_VileChase, A_VileStart, A_StartFire, A_FireCrackle, A_Fire, A_VileTarget, A_VileAttack, A_FatRaise, A_FatAttack1, A_FatAttack2, A_FatAttack3, A_SkullAttack, A_PainShootSkull, A_PainAttack, A_PainDie, A_Scream, A_XScream, A_Pain, A_Fall, A_Explode, A_BossDeath, A_Hoof, A_Metal, A_BabyMetal, A_OpenShotgun2, A_LoadShotgun2, A_CloseShotgun2, A_BrainAwake, A_BrainPain, A_BrainScream, A_BrainExplode, A_BrainDie, A_BrainSpit, A_SpawnSound, A_SpawnFly, A_PlayerScream

## p_pspr.c -> src/core/p_pspr.ts (agent B, 879 lines)
P_SetPsprite, P_CalcSwing, P_BringUpWeapon, P_CheckAmmo, P_FireWeapon, P_DropWeapon, A_WeaponReady, A_ReFire, A_CheckReload, A_Lower, A_Raise, A_GunFlash, A_Punch, A_Saw, A_FireMissile, A_FireBFG, A_FirePlasma, P_BulletSlope, P_GunShot, A_FirePistol, A_FireShotgun, A_FireShotgun2, A_FireCGun, A_Light0, A_Light1, A_Light2, A_BFGSpray, A_BFGsound, P_SetupPsprites, P_MovePsprites

## p_inter.c -> src/core/p_inter.ts (agent B, 918 lines)
P_GiveAmmo, P_GiveWeapon, P_GiveBody, P_GiveArmor, P_GiveCard, P_GivePower, P_TouchSpecialThing, P_KillMobj, P_DamageMobj

## d_items.c -> src/core/d_items.ts (agent B, 138 lines)


## p_mobj.c -> src/core/p_mobj.ts (agent C, 988 lines)
P_SetMobjState, P_ExplodeMissile, P_XYMovement, P_ZMovement, P_NightmareRespawn, P_MobjThinker, P_SpawnMobj, P_RemoveMobj, P_RespawnSpecials, P_SpawnPlayer, P_SpawnMapThing, P_SpawnPuff, P_SpawnBlood, P_CheckMissileSpawn, P_SpawnMissile, P_SpawnPlayerMissile

## p_user.c -> src/core/p_user.ts (agent C, 386 lines)
P_Thrust, P_CalcHeight, P_MovePlayer, P_DeathThink, P_PlayerThink

## p_tick.c -> src/core/p_tick.ts (agent C, 158 lines)
P_InitThinkers, P_AddThinker, P_RemoveThinker, P_AllocateThinker, P_RunThinkers, P_Ticker

## p_telept.c -> src/core/p_telept.ts (agent C, 132 lines)
EV_Teleport

## m_random.c -> src/core/m_random.ts (agent C, 76 lines)
P_Random, M_Random, M_ClearRandom

## m_fixed.c -> src/core/m_fixed.ts (agent C, 87 lines)
FixedMul, FixedDiv, FixedDiv2

## p_spec.c -> src/core/p_spec.ts (agent D, 1362 lines)
P_InitPicAnims, getSide, getSector, twoSided, getNextSector, P_FindLowestFloorSurrounding, P_FindHighestFloorSurrounding, P_FindNextHighestFloor, P_FindLowestCeilingSurrounding, P_FindHighestCeilingSurrounding, P_FindSectorFromLineTag, P_FindMinSurroundingLight, P_CrossSpecialLine, P_ShootSpecialLine, P_PlayerInSpecialSector, P_UpdateSpecials, EV_DoDonut, P_SpawnSpecials

## p_switch.c -> src/core/p_switch.ts (agent D, 654 lines)
P_InitSwitchList, P_StartButton, P_ChangeSwitchTexture, P_UseSpecialLine

## p_doors.c -> src/core/p_doors.ts (agent D, 764 lines)
T_VerticalDoor, EV_DoLockedDoor, EV_DoDoor, EV_VerticalDoor, P_SpawnDoorCloseIn30, P_SpawnDoorRaiseIn5Mins, P_InitSlidingDoorFrames, P_FindSlidingDoorType, T_SlidingDoor, EV_SlidingDoor

## p_floor.c -> src/core/p_floor.ts (agent D, 555 lines)
T_MovePlane, T_MoveFloor, EV_DoFloor, EV_BuildStairs

## p_ceilng.c -> src/core/p_ceilng.ts (agent D, 335 lines)
T_MoveCeiling, EV_DoCeiling, P_AddActiveCeiling, P_RemoveActiveCeiling, P_ActivateInStasisCeiling, EV_CeilingCrushStop

## p_plats.c -> src/core/p_plats.ts (agent D, 314 lines)
T_PlatRaise, EV_DoPlat, P_ActivateInStasis, EV_StopPlat, P_AddActivePlat, P_RemoveActivePlat

## p_lights.c -> src/core/p_lights.ts (agent D, 357 lines)
T_FireFlicker, P_SpawnFireFlicker, T_LightFlash, P_SpawnLightFlash, T_StrobeFlash, P_SpawnStrobeFlash, EV_StartLightStrobing, EV_TurnTagLightsOff, EV_LightTurnOn, T_Glow, P_SpawnGlowingLight

## g_game.c -> src/core/g_game.ts (agent E, 1690 lines)
G_CmdChecksum, G_BuildTiccmd, G_DoLoadLevel, G_Responder, G_Ticker, G_InitPlayer, G_PlayerFinishLevel, G_PlayerReborn, G_CheckSpot, G_DeathMatchSpawnPlayer, G_DoReborn, G_ScreenShot, G_ExitLevel, G_SecretExitLevel, G_DoCompleted, G_WorldDone, G_DoWorldDone, G_LoadGame, G_DoLoadGame, G_SaveGame, G_DoSaveGame, G_DeferedInitNew, G_DoNewGame, G_InitNew, G_ReadDemoTiccmd, G_WriteDemoTiccmd, G_RecordDemo, G_BeginRecording, G_DeferedPlayDemo, G_DoPlayDemo, G_TimeDemo, G_CheckDemoStatus

## p_setup.c -> src/core/p_setup.ts (agent E, 708 lines)
P_LoadVertexes, P_LoadSegs, P_LoadSubsectors, P_LoadSectors, P_LoadNodes, P_LoadThings, P_LoadLineDefs, P_LoadSideDefs, P_LoadBlockMap, P_GroupLines, P_SetupLevel, P_Init

## w_wad.c -> src/core/w_wad.ts (agent E, 577 lines)
strupr, filelength, ExtractFileBase, W_AddFile, W_Reload, W_InitMultipleFiles, W_InitFile, W_NumLumps, W_CheckNumForName, W_GetNumForName, W_LumpLength, W_ReadLump, W_CacheLumpNum, W_CacheLumpName, W_Profile

## r_data.c -> src/core/r_data.ts (agent E, 849 lines)
R_DrawColumnInCache, R_GenerateComposite, R_GenerateLookup, R_GetColumn, R_InitTextures, R_InitFlats, R_InitSpriteLumps, R_InitColormaps, R_InitData, R_FlatNumForName, R_CheckTextureNumForName, R_TextureNumForName, R_PrecacheLevel

## r_sky.c -> src/core/r_sky.ts (agent E, 62 lines)
R_InitSkyMap

## Already written (scaffold)
m_fixed.c: FixedMul, FixedDiv, FixedDiv2 are in src/core/cint.ts (with i32 u32 s16 u16 s8 u8 idiv udiv cabs). m_fixed.ts re-exports them.
Sound, status bar, HUD, automap, menu: src/core/stubs.ts (S_StartSound, S_StopSound, S_StartMusic, S_ChangeMusic, S_Start, ST_Ticker, HU_Ticker, AM_Ticker, AM_Stop, ST_Start, HU_Start, M_Ticker, I_Error, I_Quit, WI_Start, WI_Ticker, F_StartFinale, F_Ticker).
