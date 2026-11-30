import { shoreDistance, shoreline } from "../art/shore";
import type { Point } from "./collision";

/** Shoreward speed of a swell in px/s. */
export const SWELL_SPEED = 8;
/** How fast the break runs down the coast in px/s; surfers ride the wave at this speed. */
export const PEEL_SPEED = 36;
/**
 * Swells lean against the coast, each pixel further down it this much further out,
 * so the break starts at the top of the coast and peels down it at PEEL_SPEED.
 */
export const LEAN = SWELL_SPEED / PEEL_SPEED;
/** Distance from the shore where swells break. */
export const BREAK_DISTANCE = 56;
/** Swells start this far out at the top of the coast, beyond the map. */
export const SWELL_START = 170;
/** A set of two or three waves rolls in every SET_MS. */
export const SET_MS = 32_000;
export const WAVE_SPACING_MS = 6_500;
/** How long the whitewater runs up the sand after reaching it. */
export const SURGE_MS = 1_800;
/** Height in px of a wave's face at the break, shoreward of the crest. */
export const FACE = 9;
/** How close a breaking face must be to a waiting surfer to catch it. */
const CATCH_RANGE = 4;
/** A surfer catches a wave about to break, on its face just ahead of the curl. */
const CATCH_AHEAD = 8;

/** A coast the swells can follow: the shore overlay's line, measured across and along. */
export interface Coast {
  points: NonNullable<ReturnType<typeof shoreline>>;
  origin: readonly [number, number];
  /** Unit vector down the coast, the way breaks peel. */
  ux: number;
  uy: number;
  length: number;
}

export function coastOf(ground: readonly string[]): Coast | null {
  const points = shoreline(ground);
  if (!points) return null;
  const [x0, y0] = points[1];
  const [x1, y1] = points[points.length - 2];
  const length = Math.hypot(x1 - x0, y1 - y0);
  if (length === 0) return null;
  return { points, origin: [x0, y0], ux: (x1 - x0) / length, uy: (y1 - y0) / length, length };
}

/**
 * Distance from the shore in px; positive is sea. Far out it is the distance
 * to the nearest point of the coastline, which stays smooth across the steps
 * in the coast. Within a tile and a half of the beach it eases into the shore
 * overlay's row-by-row measure, so whitewater meets the swash where it is drawn.
 */
export function distanceFromShore(coast: Coast, { x, y }: Point): number {
  const drawn = shoreDistance(coast.points, x, y);
  let nearest = Infinity;
  for (let i = 1; i < coast.points.length; i++) {
    const [x0, y0] = coast.points[i - 1];
    const [x1, y1] = coast.points[i];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
    nearest = Math.min(nearest, Math.hypot(x - x0 - t * dx, y - y0 - t * dy));
  }
  const smooth = drawn < 0 ? -nearest : nearest;
  const blend = Math.max(0, Math.min(1, (smooth - 8) / 16));
  return drawn + (smooth - drawn) * blend;
}

/** Distance down the coast from its top end in px. */
export function alongCoast(coast: Coast, { x, y }: Point): number {
  return (x - coast.origin[0]) * coast.ux + (y - coast.origin[1]) * coast.uy;
}

/** Hash a set index into 0 or 1 so sets vary between two and three waves. */
function extraWave(set: number) {
  return (Math.imul(set, 2654435761) >>> 28) % 2;
}

/**
 * Every swell still in the water at `time` (sea time in ms), as its front's
 * distance from the shore at the top of the coast. Elsewhere the front sits
 * at `base + LEAN × along`. Times are deterministic so sets line up with the
 * world clock across scene restarts.
 */
export function swellsAt(time: number, coast: Coast): number[] {
  const travel = SWELL_START + LEAN * (coast.length + 4 * 16) + SWELL_SPEED * SURGE_MS / 1000;
  const life = travel / SWELL_SPEED * 1000;
  const bases: number[] = [];
  for (let set = Math.floor((time - life) / SET_MS); set <= Math.floor(time / SET_MS); set++) {
    const count = 2 + extraWave(set);
    for (let wave = 0; wave < count; wave++) {
      const age = time - set * SET_MS - wave * WAVE_SPACING_MS;
      if (age >= 0 && age <= life) bases.push(SWELL_START - SWELL_SPEED * age / 1000);
    }
  }
  return bases;
}

/**
 * Whether a wave about to break has its face at the point now, so a surfer
 * waiting there can catch it. Riding along the break line at the peel speed
 * then keeps them on the face, just ahead of the curl.
 */
export function breakingAt(coast: Coast, swells: readonly number[], point: Point): boolean {
  const distance = distanceFromShore(coast, point);
  const along = alongCoast(coast, point);
  return swells.some((base) => {
    const front = base + LEAN * along;
    const onFace = front - FACE / 2;
    return front <= BREAK_DISTANCE + CATCH_AHEAD && Math.abs(onFace - distance) <= CATCH_RANGE;
  });
}

/** How many px a swell passing under the point lifts something floating there (0 to 2). */
export function swellLift(coast: Coast, swells: readonly number[], point: Point): number {
  const distance = distanceFromShore(coast, point);
  const along = alongCoast(coast, point);
  let lift = 0;
  for (const base of swells) {
    const front = base + LEAN * along;
    const behind = distance - front;
    if (front <= BREAK_DISTANCE || behind < -2 || behind > 10) continue;
    lift = Math.max(lift, Math.round(2 * Math.sin(Math.PI * (behind + 2) / 12)));
  }
  return lift;
}

/** Whether a surfer waiting at or riding to the point sits on the line where swells break. */
export function onBreakLine(coast: Coast, point: Point): boolean {
  return Math.abs(distanceFromShore(coast, point) - BREAK_DISTANCE) <= 6;
}
