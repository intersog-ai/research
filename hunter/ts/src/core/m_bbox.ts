// Port of m_bbox.c (1997 source release, GPLv2). Transliterated; see notes/geometry.md
import * as C from './consts';

export function M_ClearBox(box: Int32Array | number[]): void {
  box[C.BOXTOP] = box[C.BOXRIGHT] = C.MININT;
  box[C.BOXBOTTOM] = box[C.BOXLEFT] = C.MAXINT;
}

export function M_AddToBox(box: Int32Array | number[], x: number, y: number): void {
  if (x < box[C.BOXLEFT])
    box[C.BOXLEFT] = x;
  else if (x > box[C.BOXRIGHT])
    box[C.BOXRIGHT] = x;
  if (y < box[C.BOXBOTTOM])
    box[C.BOXBOTTOM] = y;
  else if (y > box[C.BOXTOP])
    box[C.BOXTOP] = y;
}
