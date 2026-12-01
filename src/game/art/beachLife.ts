import { type Ctx, ellipse, px, rect, shade } from "./canvas";
import { P } from "./palette";
import type { PropSpec } from "./props";

/** Flame strip drawn over the fire pit after sunset. */
export const FLAMES = { w: 14, h: 18, frames: 4 };
/** A board laid flat on the sand for waxing, nose to the right. */
export const FLAT_BOARD = { w: 32, h: 11 };

// Width and rail edges of each run, from the squash tail to the lifted nose.
const WAX_BOARD_RAILS = [
  [1, 4, 7], [2, 3, 8], [4, 3, 9], [12, 2, 9], [3, 2, 8],
  [3, 2, 7], [2, 2, 6], [1, 3, 5], [1, 3, 4], [1, 3, 3],
] as const;

function stone(ctx: Ctx, x: number, y: number, w: number, h: number) {
  rect(ctx, x + 1, y, w - 2, h, P.rockDark);
  rect(ctx, x, y + 1, w, h - 2, P.rockDark);
  rect(ctx, x + 1, y + h - 1, w - 2, 1, P.rockDeep);
  rect(ctx, x + 1, y, w - 2, 1, P.rock);
  px(ctx, x + 1, y + 1, P.wallStone);
}

function firePit(ctx: Ctx, x: number) {
  ellipse(ctx, x + 12, 11, 11, 3, P.shadow);
  ellipse(ctx, x + 12, 10, 7, 2, P.wallStoneDark);
  ellipse(ctx, x + 12, 10, 5, 1, P.iron);
  // Charred logs crossed in the middle, with a few cold coals.
  for (let i = 0; i < 10; i++) {
    px(ctx, x + 7 + i, 6 + Math.floor(i / 3), P.woodDeep);
    px(ctx, x + 7 + i, 7 + Math.floor(i / 3), P.outline);
    px(ctx, x + 16 - i, 6 + Math.floor(i / 3), P.woodDark);
    px(ctx, x + 16 - i, 7 + Math.floor(i / 3), P.woodDeep);
  }
  for (const [dx, dy] of [[10, 9], [14, 10], [12, 8]]) px(ctx, x + dx, dy, P.terracottaDark);
  // Ring of stones, the front ones larger.
  const stones = [[0, 7, 5, 4], [3, 4, 5, 4], [8, 2, 5, 4], [13, 2, 5, 4], [18, 4, 5, 4], [19, 7, 5, 4],
    [16, 10, 6, 4], [9, 10, 6, 4], [2, 10, 6, 4]] as const;
  for (const [sx, sy, w, h] of stones) stone(ctx, x + sx, sy, w, h);
}

/** Driftwood lying east to west, outlined in its own darkest brown, with a snapped branch and pale end grain. */
function driftLog(ctx: Ctx, x: number) {
  ellipse(ctx, x + 10, 10, 10, 2, P.shadow);
  rect(ctx, x + 2, 2, 16, 8, P.woodDeep);
  rect(ctx, x + 1, 3, 18, 6, P.woodDeep);
  rect(ctx, x + 2, 3, 15, 6, P.trunk);
  rect(ctx, x + 3, 3, 13, 1, shade(P.trunk, 0.3));
  rect(ctx, x + 2, 7, 15, 2, P.trunkDark);
  for (const [gx, gy, gw] of [[4, 5, 3], [9, 4, 2], [12, 6, 3]]) rect(ctx, x + gx, gy, gw, 1, P.trunkDark);
  // Snapped branch stub.
  rect(ctx, x + 6, 0, 2, 3, P.woodDeep);
  px(ctx, x + 6, 1, P.trunk);
  // End grain with a ring.
  rect(ctx, x + 16, 3, 3, 6, P.woodDeep);
  rect(ctx, x + 16, 4, 2, 4, P.woodLight);
  px(ctx, x + 16, 5, P.wood);
}

export const BEACH_LIFE_PROPS = {
  firePit: {
    w: 24, h: 14, foot: { w: 1, h: 1 }, solid: true, outline: false,
    lightSources: [{ x: 12, y: 9, kind: "fire" }],
    draw: (c, x) => firePit(c, x),
  },
  driftLog: { w: 20, h: 11, foot: { w: 1, h: 1 }, solid: true, outline: false, draw: (c, x) => driftLog(c, x) },
} satisfies Record<string, PropSpec>;

// [center x, height, phase] of each tongue of flame.
const TONGUES = [[4, 10, 0], [7, 15, 1], [10, 11, 2]] as const;
const SWAY = [0, 1, 0, -1];

export function drawFlames(ctx: Ctx, ox: number, frame: number) {
  const base = FLAMES.h - 1;
  for (const [layer, color, scale] of [[0, P.terracotta, 1], [1, P.sun, 0.66], [2, P.glow, 0.36]] as const) {
    for (const [cx, height, phase] of TONGUES) {
      const h = Math.round((height + ((frame + phase) % 2 ? 1 : -1)) * scale) + (layer === 0 ? 0 : 1);
      for (let row = 0; row < h; row++) {
        const t = row / h;
        const half = Math.round((layer === 0 ? 2.6 : 1.8) * (1 - t) * (layer === 2 ? 0.8 : 1));
        const x = cx + Math.round(SWAY[(frame + phase) % 4] * t);
        rect(ctx, ox + x - half, base - row, 2 * half + 1 - (half === 0 ? 0 : 1), 1, color);
      }
    }
  }
  // A spark drifting up.
  px(ctx, ox + 3 + ((frame * 3) % 8), 3 - (frame % 2) * 2, P.sun);
}

/** Leaves a pixel on every side for the outline. */
export function drawFlatBoard(ctx: Ctx, color: string) {
  const litRail = shade(color, 0.3);
  const shadedRail = shade(color, -0.18);
  const stringer = shade(color, -0.12);
  let x = 1;
  for (const [width, top, bottom] of WAX_BOARD_RAILS) {
    rect(ctx, x, top, width, bottom - top + 1, color);
    if (bottom > top) rect(ctx, x, bottom, width, 1, shadedRail);
    if (bottom - top > 2) rect(ctx, x, top, width, 1, litRail);
    x += width;
  }
  rect(ctx, 3, 6, 17, 1, stringer);
  rect(ctx, 20, 5, 5, 1, stringer);
  rect(ctx, 25, 4, 4, 1, stringer);
  for (const [x, y] of [[6, 5], [9, 7], [11, 5], [13, 7]]) px(ctx, x, y, P.cream);
}
