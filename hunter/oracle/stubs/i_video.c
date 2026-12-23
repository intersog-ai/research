// R2 oracle: headless video stubs. I_InitGraphics runs the oracle loop and never returns.
#include "doomdef.h"
#include "i_video.h"
#include "v_video.h"
void Oracle_Run(void);
void I_ShutdownGraphics(void) {}
void I_StartFrame(void) {}
void I_StartTic(void) {}
void I_UpdateNoBlit(void) {}
void I_FinishUpdate(void) {}
void I_ReadScreen(byte* scr) { memcpy(scr, screens[0], SCREENWIDTH*SCREENHEIGHT); }
void I_SetPalette(byte* palette) {}
void I_InitGraphics(void) { Oracle_Run(); }
