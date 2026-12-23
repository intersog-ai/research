// R2 oracle: silent sound stubs (no device, no timer).
#include "doomdef.h"
#include "i_sound.h"
#include "sounds.h"
#include "w_wad.h"
#include <stdio.h>
void I_InitSound(void) {}
void I_UpdateSound(void) {}
void I_SubmitSound(void) {}
void I_ShutdownSound(void) {}
void I_SetChannels(void) {}
int I_GetSfxLumpNum(sfxinfo_t* sfx) { char n[20]; sprintf(n,"ds%s",sfx->name); return W_CheckNumForName(n); }
int I_StartSound(int id,int vol,int sep,int pitch,int priority) { return id; }
void I_StopSound(int handle) {}
int I_SoundIsPlaying(int handle) { return 0; }
void I_UpdateSoundParams(int handle,int vol,int sep,int pitch) {}
void I_InitMusic(void) {}
void I_ShutdownMusic(void) {}
void I_SetMusicVolume(int volume) {}
void I_SetSfxVolume(int volume) {}
void I_PauseSong(int handle) {}
void I_ResumeSong(int handle) {}
void I_PlaySong(int handle,int looping) {}
void I_StopSong(int handle) {}
int I_RegisterSong(void* data) { return 1; }
void I_UnRegisterSong(int handle) {}
char* sndserver_filename = "./sndserver ";
