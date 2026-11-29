import { type Ctx, ellipse, px, rect, rng, shade } from "./canvas";
import { autoOutline } from "./characters";
import { P } from "./palette";
import { rockFace } from "./townProps";

/** Wave column height: crest (0–9), face (10–87) and trough (88–95). */
export const WAVE_H = 96;
/** Rider y = 0 sits on this row of the wave column, just under the crest. */
export const LIP_H = 10;
export const CURL_W = 24;

export interface SurfSprite {
  w: number;
  h: number;
  frames?: number;
  draw(ctx: Ctx, ox: number, frame: number): void;
}

const W = 16;
const wrap = (v: number) => ((v % W) + W) % W;

// [row, start, length, color] face lines that drift with the water.
const FACE_LINES = [
  [15, 2, 6, P.foamShade], [21, 9, 4, P.foamShade], [33, 5, 5, P.waterLight], [41, 12, 4, P.waterLight],
  [49, 1, 3, P.waterLight], [62, 7, 5, P.water], [71, 13, 4, P.water], [80, 3, 6, P.water],
] as const;

/** Tileable face of the open wave: crest foam, the lit translucent band and a darker base. */
function drawFace(ctx: Ctx, ox: number, frame: number) {
  const drift = frame * 4;
  for (let x = 0; x < W; x++) {
    const crest = 3 + Math.round(Math.sin(((x + drift) * Math.PI) / 8) * 1.5);
    rect(ctx, ox + x, crest, 1, 8 - crest, P.foam);
    rect(ctx, ox + x, 8, 1, 2, P.foamShade);
    rect(ctx, ox + x, 10, 1, 2, P.waterDeeper);
    rect(ctx, ox + x, 12, 1, 16, P.waterLight);
    rect(ctx, ox + x, 28, 1, 28, P.water);
    rect(ctx, ox + x, 56, 1, 32, P.waterDeep);
    rect(ctx, ox + x, 88, 1, 8, P.water);
    // Dither the band edges so the face reads as one curve.
    if ((x + frame) % 2 === 0) {
      px(ctx, ox + x, 28, P.waterLight);
      px(ctx, ox + x, 56, P.water);
      px(ctx, ox + x, 87, P.water);
    }
    if (wrap(x - drift) % 8 < 3) px(ctx, ox + x, 89, P.foamShade);
  }
  for (const [row, start, length, color] of FACE_LINES) {
    for (let j = 0; j < length; j++) px(ctx, ox + wrap(start + j - drift), row, color);
  }
  px(ctx, ox + wrap(5 + drift), 1, P.foam);
  px(ctx, ox + wrap(12 + drift), 2, P.foam);
}

/** Whitewater tiles are wider than a ground tile so the churn doesn't read as a grid. */
const WHITEWATER_W = 48;
const churnRandom = rng(4711);
// [x, y, radius] lumps of tumbling foam.
const CHURN = Array.from({ length: 26 }, () => [
  Math.floor(churnRandom() * WHITEWATER_W),
  10 + Math.floor(churnRandom() * 72),
  1 + Math.floor(churnRandom() * 3),
] as const);

/** Tileable whitewater behind the curl. Lumps swell and settle in turn. */
function drawWhitewater(ctx: Ctx, ox: number, frame: number) {
  const turn = (frame * Math.PI) / 2;
  const angle = (x: number, waves: number) => (x * waves * 2 * Math.PI) / WHITEWATER_W;
  for (let x = 0; x < WHITEWATER_W; x++) {
    const top = 1 + Math.round(Math.sin(angle(x, 3) + turn));
    const bottom = 89 + Math.round(2 * Math.sin(angle(x, 2) + turn) + Math.sin(angle(x, 7)));
    rect(ctx, ox + x, top, 1, bottom - top, P.foam);
    rect(ctx, ox + x, bottom - 4, 1, 4, P.foamShade);
    if ((x + frame * 3) % 7 === 0) px(ctx, ox + x, bottom + 2, P.foamShade);
  }
  for (const [index, [cx, cy, size]] of CHURN.entries()) {
    const r = size + ((index + frame) % 4 === 0 ? 1 : 0);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + 1) continue;
        // Shade the lower right of each lump so it reads as rolling foam lit from the top left.
        if (dx + dy > -r) px(ctx, ox + (cx + dx + WHITEWATER_W) % WHITEWATER_W, cy + dy, P.foamShade);
      }
    }
    if (index % 5 === frame) px(ctx, ox + (cx + 1) % WHITEWATER_W, cy + r + 1, P.waterLight);
  }
}

/** The breaking edge: a diagonal foam front with the barrel's shadow below it. Its right edge is the curl. */
function drawCurl(ctx: Ctx, ox: number, frame: number) {
  for (let c = 0; c < CURL_W; c++) {
    const t = c / (CURL_W - 1);
    const front = Math.round(90 - Math.pow(t, 0.6) * 80 + Math.sin(((c + frame * 3) * Math.PI) / 6));
    const top = 1 + Math.round(Math.sin(((2 * c + 3 * frame) * Math.PI) / 8));
    rect(ctx, ox + c, top, 1, front - top, P.foam);
    rect(ctx, ox + c, front - 4, 1, 4, P.foamShade);
    if (c >= 3) rect(ctx, ox + c, front, 1, Math.max(0, Math.min(8, WAVE_H - 8 - front)), P.waterDeeper);
    if ((c + frame) % 4 === 0) px(ctx, ox + c, front + 1, P.foam);
  }
}

/** Top-down board, nose pointing right. */
function drawBoardTop(ctx: Ctx, ox: number) {
  const tailRows = [1, 2, 2, 3];
  for (let x = 0; x < 26; x++) {
    const half = x < tailRows.length ? tailRows[x] : Math.round(3 * Math.sqrt(Math.max(0, 1 - ((x - 11) / 15) ** 2)));
    const left = ox + 1 + x;
    rect(ctx, left, 4 - half, 1, 2 * half + 1, P.coral);
    px(ctx, left, 4 + half, P.coralDark);
    if (half > 1) px(ctx, left, 4 - half, shade(P.coral, 0.3));
  }
  rect(ctx, ox + 4, 4, 19, 1, P.cream);
  rect(ctx, ox + 2, 3, 3, 3, P.navy);
  autoOutline(ctx, ox, 0, 28, 9, P.outline);
}

// Droplets thrown off the tail: [x, y, color] per frame.
const SPRAY = [
  [[10, 6, P.foam], [9, 4, P.foam], [11, 3, P.foamShade], [7, 6, P.foamShade]],
  [[9, 5, P.foam], [7, 2, P.foam], [5, 4, P.foamShade], [10, 1, P.foamShade], [4, 7, P.foam]],
  [[6, 3, P.foamShade], [3, 1, P.foam], [2, 5, P.foamShade], [8, 6, P.foamShade]],
] as const;

function drawSpray(ctx: Ctx, ox: number, frame: number) {
  for (const [x, y, color] of SPRAY[frame]) {
    px(ctx, ox + x, y, color);
    if (color === P.foam) px(ctx, ox + x + 1, y, P.foamShade);
  }
}

// Glint positions along the rim, then off.
const GLINTS = [[3, 2], [6, 1], [8, 3], null] as const;

function drawToken(ctx: Ctx, ox: number, frame: number) {
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (dx * dx + dy * dy > 18) continue;
      px(ctx, ox + 5 + dx, 5 + dy, dx + dy > 3 ? P.sunDark : P.sun);
    }
  }
  // Wave mark.
  rect(ctx, ox + 4, 4, 3, 1, P.navy);
  px(ctx, ox + 3, 5, P.navy);
  px(ctx, ox + 6, 5, P.navy);
  px(ctx, ox + 5, 6, P.navy);
  const glint = GLINTS[frame];
  if (glint) px(ctx, ox + glint[0], glint[1], P.cream);
  autoOutline(ctx, ox, 0, 11, 11, P.navyDark);
}

function drawRock(ctx: Ctx, ox: number, frame: number) {
  rockFace(ctx, ox + 3, 1, 16, 11);
  rockFace(ctx, ox + 14, 6, 7, 6);
  // Foam ring around the base, drawn behind the stone.
  ctx.save();
  ctx.globalCompositeOperation = "destination-over";
  ellipse(ctx, ox + 11, 12, 9 + frame, 2, P.foam);
  ellipse(ctx, ox + 11, 12, 9, 2 + frame, P.foamShade);
  ctx.restore();
}

// Kelp strands: [x, y, length].
const KELP = [[1, 2, 17], [5, 5, 18], [2, 8, 15]] as const;

function drawKelp(ctx: Ctx, ox: number, frame: number) {
  for (const [x, y, length] of KELP) {
    for (let j = 0; j < length; j++) {
      const row = y + Math.round(Math.sin((j + frame * 2) / 2.5));
      px(ctx, ox + x + j, row, j % 3 === 1 ? P.leaf : P.leafDark);
    }
    px(ctx, ox + x + length, y, P.trunkDark);
    px(ctx, ox + x + Math.floor(length / 2), y - 1, P.trunk);
  }
}

// Foam burst on a wipeout.
function drawSplash(ctx: Ctx, ox: number, frame: number) {
  if (frame === 0) {
    ellipse(ctx, ox + 13, 17, 6, 3, P.foamShade);
    ellipse(ctx, ox + 13, 16, 4, 2, P.foam);
    for (const [x, y] of [[8, 11], [18, 10], [13, 8]]) px(ctx, ox + x, y, P.foam);
  } else if (frame === 1) {
    ellipse(ctx, ox + 13, 16, 9, 4, P.foamShade);
    ellipse(ctx, ox + 13, 12, 5, 7, P.foam);
    for (const [x, y] of [[4, 6], [22, 5], [9, 2], [17, 1], [2, 13], [24, 12]]) px(ctx, ox + x, y, P.foam);
  } else {
    ellipse(ctx, ox + 13, 17, 12, 4, P.foamShade);
    ellipse(ctx, ox + 13, 17, 8, 2, P.foam);
    for (const [x, y] of [[3, 9], [23, 8], [12, 4], [18, 6]]) px(ctx, ox + x, y, P.foamShade);
  }
}

/** Sprite sheets for the surf session, exported with the town atlas. */
export const SURF_SPRITES = {
  surfWave: { w: W, h: WAVE_H, frames: 4, draw: drawFace },
  surfWhitewater: { w: WHITEWATER_W, h: WAVE_H, frames: 4, draw: drawWhitewater },
  surfCurl: { w: CURL_W, h: WAVE_H, frames: 4, draw: drawCurl },
  surfBoard: { w: 28, h: 9, draw: drawBoardTop },
  surfSpray: { w: 12, h: 8, frames: 3, draw: drawSpray },
  surfToken: { w: 11, h: 11, frames: 4, draw: drawToken },
  surfRock: { w: 22, h: 15, frames: 2, draw: drawRock },
  surfKelp: { w: 24, h: 10, frames: 2, draw: drawKelp },
  surfSplash: { w: 26, h: 22, frames: 3, draw: drawSplash },
} satisfies Record<string, SurfSprite>;

export type SurfSpriteKey = keyof typeof SURF_SPRITES;
