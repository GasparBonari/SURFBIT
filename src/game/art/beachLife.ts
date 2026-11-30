import { type Ctx, ellipse, px, rect, shade } from "./canvas";
import { P } from "./palette";
import type { PropSpec } from "./props";

/** Flame strip drawn over the fire pit after sunset. */
export const FLAMES = { w: 14, h: 18, frames: 4 };
/** Small breaking wave under a riding surfer, curling toward the right. */
export const WAKE = { w: 44, h: 16, frames: 3 };
/** Column of the wake under the rider's feet. */
export const WAKE_PEAK = 32;
/** A board laid flat on the sand for waxing, nose to the right. */
export const FLAT_BOARD = { w: 22, h: 9 };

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

export function drawWake(ctx: Ctx, ox: number, frame: number) {
  const { w, h } = WAKE;
  for (let x = 0; x < w; x++) {
    // The swell rises to the rider and tapers along the open shoulder ahead.
    const t = x <= WAKE_PEAK ? x / WAKE_PEAK : (w - 1 - x) / (w - 1 - WAKE_PEAK);
    const face = Math.max(1, Math.round(8 * Math.sqrt(t)));
    const top = h - 2 - face;
    rect(ctx, ox + x, top + 1, 1, face, P.waterLight);
    if (face > 3) rect(ctx, ox + x, h - 4, 1, 2, P.water);
    px(ctx, ox + x, h - 1, P.waterDeeper);
    if (x < WAKE_PEAK - 2) {
      // Whitewater tumbling behind the rider.
      const churn = Math.round(1 + t * 3 + Math.sin((x + frame * 3) / 2.2));
      rect(ctx, ox + x, top - churn + 2, 1, churn + 1, P.foam);
      px(ctx, ox + x, top + 3, P.foamShade);
      if ((x + frame) % 3 === 0) px(ctx, ox + x, top + 4, P.foamShade);
    } else {
      px(ctx, ox + x, top, P.foam);
      px(ctx, ox + x, top + 1, P.foamShade);
    }
  }
  for (let i = 0; i < 3; i++) px(ctx, ox + 4 + ((i * 9 + frame * 4) % 24), 1 + ((i + frame) % 2), P.foam);
}

/** Leaves a pixel on every side for the outline. */
export function drawFlatBoard(ctx: Ctx, color: string) {
  const length = FLAT_BOARD.w - 2;
  const mid = 4;
  for (let i = 0; i < length; i++) {
    const half = i < 3 ? 1 + Math.floor(i / 2) : Math.round(2.6 * Math.sqrt(Math.max(0, 1 - ((i - 8) / 12) ** 2)));
    if (half < 1) continue;
    const x = i + 1;
    rect(ctx, x, mid - half, 1, 2 * half + 1, color);
    px(ctx, x, mid + half, shade(color, -0.18));
    if (half > 1) px(ctx, x, mid - half, shade(color, 0.3));
  }
  rect(ctx, 4, mid, 14, 1, shade(color, -0.12));
  // Fresh wax bumps on the deck.
  for (const [x, y] of [[7, 3], [13, 5]]) px(ctx, x, y, P.cream);
}
