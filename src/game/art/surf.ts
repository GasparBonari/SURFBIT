import { type Ctx, ellipse, px, rect, shade } from "./canvas";
import { autoOutline } from "./characters";
import { P } from "./palette";
import { rockFace } from "./townProps";

/** Wave column height: crest (0–9), face (10–87) and trough (88–95). Drawn per pixel by `surfWavePixel`. */
export const WAVE_H = 96;
/** Rider y = 0 sits on this row of the wave column, just under the crest. */
export const LIP_H = 10;
/** Whitewater the camera keeps in view behind the curl. */
export const CURL_W = 24;

export interface SurfSprite {
  w: number;
  h: number;
  frames?: number;
  draw(ctx: Ctx, ox: number, frame: number): void;
}

const hash = (a: number, b: number) => (((a * 73856093) ^ (b * 19349663)) >>> 0) % 97;
function ease(from: number, to: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Row of the crest foam's top edge. */
const CREST = 4;
/** Row of the trough at the base of the face, where it meets flat water. */
const BASE = 88;
/** How far ahead of the curl the lip is still throwing over a barrel. */
export const BARREL_W = 64;
/** The wave flattens over this stretch of the shoulder (px ahead of the curl). */
const SHOULDER: readonly [number, number] = [320, 720];
/** Spray and foam can rise this far above the wave column. */
export const SPRAY_H = 6;

function crestRow(x: number, step: number) {
  return CREST + Math.round(1.5 * Math.sin(((x + step * 2) * Math.PI) / 9));
}

type Column = (y: number) => string | undefined;

/** 4 × 4 ordered dither thresholds, so gradients blend in an even pixel pattern instead of bands. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/**
 * Picks along a ramp of colors at `t` (0 to 1). Colors hold as flat bands and
 * dither into their neighbours only across the middle `blend` of each step,
 * the way pixel art shades.
 */
function ramp(colors: readonly string[], t: number, x: number, y: number, blend = 0.35) {
  const at = Math.max(0, Math.min(1, t)) * (colors.length - 1);
  const low = Math.floor(at);
  if (low >= colors.length - 1) return colors[colors.length - 1];
  const mix = Math.max(0, Math.min(1, (at - low - 0.5) / blend + 0.5));
  return mix > BAYER[(y & 3) * 4 + (x & 3)] ? colors[low + 1] : colors[low];
}

/** Smooth value noise in 0–1 on a lattice of `size` px cells. */
function noise(x: number, y: number, size: number) {
  const gx = x / size;
  const gy = y / size;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash(x0, y0) + (hash(x0 + 1, y0) - hash(x0, y0)) * sx;
  const bottom = hash(x0, y0 + 1) + (hash(x0 + 1, y0 + 1) - hash(x0, y0 + 1)) * sx;
  return (top + (bottom - top) * sy) / 96;
}

const FACE_RAMP = [P.waterLight, P.water, P.waterDeep, P.waterDeeper] as const;
const TUBE_RAMP = [P.waterLight, P.water, P.waterDeep, P.waterDeeper, P.navyDark] as const;
const FOAM_RAMP = [P.foam, P.foamShade, P.waterLight] as const;

/** Rows of crest foam on top of the face. */
const LIP = 3;

/** The open face: lit just under the lip, deepening toward the trough, with streaks of water climbing it. */
function faceColumn(x: number, ahead: number, crest: number, base: number, step: number, shadow = 0): Column {
  // Spray feathers off the crest near the curl, and the face is hollower and darker there.
  const spray = 34 * (1 - ease(0, 150, ahead));
  const hollow = 0.15 * (1 - ease(0, 120, ahead)) + shadow;
  const climb = Math.floor(step / 2);
  const trough = (x + step * 2) % 9 < 4 ? P.foamShade : P.water;
  return (y) => {
    if (y < crest) return y >= crest - 3 && hash(x + step * 3, y + step) < spray ? P.foam : undefined;
    if (y < crest + LIP) return P.foam;
    if (y < crest + LIP + 2) return ramp([P.foam, P.foamShade, P.waterLight], (y - crest - LIP) / 2, x, y);
    if (y >= base) return y < base + 2 ? trough : undefined;
    const t = (y - crest - LIP - 2) / (base - crest - LIP - 2);
    const streak = (y + climb) % 8 === 0 && (x + step * 2 + Math.floor((y + climb) / 8) * 7) % 26 < 5;
    const color = ramp(FACE_RAMP, t * 0.9 + hollow, x, y);
    if (!streak) return color;
    return color === P.waterLight ? P.foamShade : color === P.water ? P.waterLight : P.water;
  };
}

/**
 * Over the pocket the lip throws out ahead of the curl and falls back onto
 * the face in a curve: shallow where it leaves the crest, steep where it
 * lands near the curl. Under it the tube is lit where the lip is thin and
 * darkest deep inside toward the curl. A line of foam and spray marks the
 * falling lip; below it the face carries on in its shadow.
 */
function barrelColumn(x: number, ahead: number, crest: number, base: number, step: number): Column {
  const open = ahead / BARREL_W;
  const reach = 1 - open;
  // The lip arcs out from the crest and down, enclosing the tube, until it lands near the curl.
  const curtain = crest + LIP + (base - 6 - crest - LIP) * Math.sqrt(Math.max(0, 1 - open * open)) ** 1.3;
  const face = faceColumn(x, ahead, crest, base, step, 0.12 * reach);
  const spray = 50 * reach;
  // The lip thickens as it curls over the tube, with a ragged underside.
  const lip = crest + LIP + Math.round(3 * reach * noise(x, step, 4));
  return (y) => {
    if (y < crest) return y >= crest - 4 && hash(x + step * 3, y + step) < spray ? P.foam : undefined;
    if (y < lip) return P.foam;
    const noisy = hash(x + (step >> 1), y) / 97;
    if (y < lip + 1 && reach > 0.2) return noisy < 0.5 ? P.foamShade : P.waterLight;
    if (y < curtain - 2) {
      // 0 just inside the falling lip, 1 up under the crest.
      const inside = (curtain - 2 - y) / Math.max(1, curtain - 2 - lip);
      const depth = Math.min(1, inside * 1.4) * (0.5 + 0.5 * reach);
      // The lip's underside lets light through along the top of the tube.
      const underside = y < lip + 3 ? 0.25 : 0;
      return ramp(TUBE_RAMP, depth - underside, x, y);
    }
    // The falling lip: a sheet of foam, shaded on its inner side.
    if (y < curtain - 1) return noisy < 0.6 ? P.foamShade : P.foam;
    if (y < curtain + 1) return noisy < 0.12 ? P.foamShade : P.foam;
    if (y < curtain + 4 && noisy < 0.35 * reach) return P.foam;
    return face(y);
  };
}

/**
 * Behind the curl: churning whitewater, brightest along its lumpy top and
 * shading down into the water, settling lower and breaking into lace the
 * further back it is.
 */
function whitewaterColumn(x: number, behind: number, crest: number, step: number): Column {
  const drift = x - step * 1.5;
  const top = crest - 2 + Math.round(18 * ease(30, 260, behind) + 4 * noise(drift, 0, 7) - 2);
  const ball = behind < 30 ? Math.round(6 * (1 - behind / 30)) : 0;
  const bottom = BASE + 2 + ball + Math.round(3 * noise(drift, 50, 6) - 1);
  const spray = 0.3 * (1 - ease(0, 40, behind));
  const lace = 0.42 * ease(50, 320, behind);
  return (y) => {
    const noisy = hash(x + (step >> 1), y + step) / 97;
    if (y < top) return y >= top - 4 && noisy < spray ? P.foam : undefined;
    if (y > bottom) return y <= bottom + 3 && noisy < 0.25 ? P.foamShade : undefined;
    const churn = 0.65 * noise(drift, y - step, 6) + 0.35 * noise(drift + 40, y + step, 3);
    // Older foam breaks up into patches of open water.
    if (churn < lace) return ramp([P.waterLight, P.water], (lace - churn) * 4, x, y);
    // Mostly bright foam with soft shaded clouds, darkening only at the very base.
    const depth = (y - top) / Math.max(1, bottom - top);
    return ramp(FOAM_RAMP, Math.max(0, churn - 0.6) * 1.8 + Math.max(0, depth - 0.75) * 2.4, x, y, 0.5);
  };
}

/**
 * How far the foam ball's edge reaches ahead of the curl on each row: a
 * rounded bulge low on the face, tucked under the lip at the top.
 */
const rolls = new Map<number, Int8Array>();
function rollAt(y: number, step: number) {
  let rows = rolls.get(step);
  if (!rows) {
    rows = Int8Array.from({ length: WAVE_H + SPRAY_H }, (_, row) => {
      const at = row - SPRAY_H;
      const bulge = 1 - ((at - BASE * 0.7) / (BASE * 0.55)) ** 2;
      return Math.round(16 * Math.sqrt(Math.max(0, bulge)) + 5 * noise(at, step * 2, 4) - 3);
    });
    if (rolls.size > 8) rolls.clear();
    rolls.set(step, rows);
  }
  return rows[Math.max(0, Math.min(rows.length - 1, y + SPRAY_H))];
}
const MAX_ROLL = 18;

/**
 * Colors of one column of the surf session wave at world pixel `x`, as a
 * function of the row `y` (0 to WAVE_H, down to −SPRAY_H for spray) that
 * returns undefined to show the open water behind it. The curl breaks at
 * `curlX`: whitewater behind it, the barrel over the pocket ahead of it, and
 * the face lowering along the shoulder. `step` animates the water. Work that
 * only depends on the column is done once.
 */
export function surfWaveColumn(x: number, curlX: number, step: number): Column {
  const crest = crestRow(x, step);
  const ahead = x - curlX;
  const base = BASE - Math.round(12 * ease(SHOULDER[0], SHOULDER[1], ahead));
  const open = ahead >= 0 && ahead < BARREL_W
    ? barrelColumn(x, ahead, crest, base, step)
    : faceColumn(x, ahead, crest, base, step);
  if (ahead >= MAX_ROLL) return open;
  const white = whitewaterColumn(x, Math.max(0, -ahead), crest, step);
  return (y) => (ahead < rollAt(y, step) ? white : open)(y);
}

export function surfWavePixel(x: number, y: number, curlX: number, step: number): string | undefined {
  return surfWaveColumn(x, curlX, step)(y);
}

/** Board tilt per frame: level, nose up the face, nose down it. */
const BOARD_TILT = [0, -1, 1] as const;

/** Top-down board, nose pointing right. Tilted frames lift or drop the front half. */
function drawBoardTop(ctx: Ctx, ox: number, frame: number) {
  const tilt = BOARD_TILT[frame];
  const mid = 6;
  const tailRows = [1, 2, 2, 3];
  const lift = (x: number) => Math.round(tilt * 2 * Math.max(0, x - 11) / 15);
  for (let x = 0; x < 26; x++) {
    const half = x < tailRows.length ? tailRows[x] : Math.round(3 * Math.sqrt(Math.max(0, 1 - ((x - 11) / 15) ** 2)));
    const left = ox + 1 + x;
    const center = mid + lift(x);
    rect(ctx, left, center - half, 1, 2 * half + 1, P.coral);
    px(ctx, left, center + half, P.coralDark);
    if (half > 1) px(ctx, left, center - half, shade(P.coral, 0.3));
    if (x >= 3 && x < 22) px(ctx, left, center, P.cream);
  }
  rect(ctx, ox + 2, mid - 1, 3, 3, P.navy);
  autoOutline(ctx, ox, 0, 28, 13, P.outline);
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
  surfBoard: { w: 28, h: 13, frames: BOARD_TILT.length, draw: drawBoardTop },
  surfSpray: { w: 12, h: 8, frames: 3, draw: drawSpray },
  surfToken: { w: 11, h: 11, frames: 4, draw: drawToken },
  surfRock: { w: 22, h: 15, frames: 2, draw: drawRock },
  surfKelp: { w: 24, h: 10, frames: 2, draw: drawKelp },
  surfSplash: { w: 26, h: 22, frames: 3, draw: drawSplash },
} satisfies Record<string, SurfSprite>;

export type SurfSpriteKey = keyof typeof SURF_SPRITES;
