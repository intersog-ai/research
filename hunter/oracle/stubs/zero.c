// R2 oracle variant "zeroed": every Z_Malloc block is cleared before use (link-time wrap, no source change).
// Used to measure how much of the original's behaviour comes from leftover memory.
#include <string.h>
void* __real_Z_Malloc(int size, int tag, void* user);
void* __wrap_Z_Malloc(int size, int tag, void* user) { void* p = __real_Z_Malloc(size, tag, user); memset(p, 0, size); return p; }
