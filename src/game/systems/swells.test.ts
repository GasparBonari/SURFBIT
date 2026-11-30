import { describe, expect, it } from "vitest";
import { P } from "../art/palette";
import { swellPixel } from "../art/swells";
import town from "../maps/town";
import { tileCenter } from "./pathfinding";
import {
  alongCoast, BREAK_DISTANCE, breakingAt, coastOf, distanceFromShore, LEAN, PEEL_SPEED, SET_MS, swellLift, swellsAt,
  SWELL_SPEED, WAVE_SPACING_MS,
} from "./swells";

const coast = coastOf(town.ground)!;

/** First time from `from` that a wave breaks at the point, sampled every 50 ms. */
function nextBreak(point: { x: number; y: number }, from: number) {
  for (let time = from; time < from + 4 * SET_MS; time += 50) {
    if (breakingAt(coast, swellsAt(time, coast), point)) return time;
  }
  throw new Error("No wave broke there");
}

describe("swells", () => {
  it("measures the town coast down from its top-right end", () => {
    expect(coast.ux).toBeLessThan(0);
    expect(coast.uy).toBeGreaterThan(0);
    const steve = tileCenter({ x: 43, y: 42 });
    expect(distanceFromShore(coast, steve)).toBeCloseTo(BREAK_DISTANCE, -1);
    expect(alongCoast(coast, tileCenter({ x: 37, y: 43 }))).toBeGreaterThan(alongCoast(coast, steve));
  });

  it("rolls in as sets of two or three waves, the same at the same time", () => {
    // Two spacings in, the set's waves are the ones still further out than the last set's.
    const fresh = (time: number) => swellsAt(time, coast).filter((base) => base > 60).length;
    for (let set = 0; set < 8; set++) {
      const count = fresh(set * SET_MS + 2 * WAVE_SPACING_MS + 100);
      expect(count === 2 || count === 3).toBe(true);
    }
    expect(swellsAt(123_456, coast)).toEqual(swellsAt(123_456, coast));
    // Every front moves shoreward at the swell speed.
    const [before, after] = [swellsAt(50_000, coast), swellsAt(51_000, coast)];
    expect(after[0]).toBeCloseTo(before[0] - SWELL_SPEED, 5);
  });

  it("peels down the coast at the riding speed", () => {
    const kai = tileCenter({ x: 53, y: 39 });
    const steve = tileCenter({ x: 43, y: 42 });
    const first = nextBreak(kai, 0);
    const later = nextBreak(steve, first);
    const seconds = (alongCoast(coast, steve) - alongCoast(coast, kai)) / PEEL_SPEED;
    // Allow for the catch window and the two spots' slightly different distances out.
    expect((later - first) / 1000).toBeGreaterThan(seconds - 1.5);
    expect((later - first) / 1000).toBeLessThan(seconds + 1.5);
    expect(LEAN * PEEL_SPEED).toBeCloseTo(SWELL_SPEED, 5);
  });

  it("lifts a surfer waiting beyond the break as a swell passes, and never by more than 2 px", () => {
    const point = tileCenter({ x: 48, y: 43 });
    const lifts = Array.from({ length: 800 }, (_, i) => swellLift(coast, swellsAt(i * 100, coast), point));
    expect(Math.max(...lifts)).toBe(2);
    expect(Math.min(...lifts)).toBe(0);
  });
});

describe("swellPixel", () => {
  it("throws a foam lip over a dark barrel just past the break, and leaves calm water empty", () => {
    const curling = [BREAK_DISTANCE - 2];
    expect(swellPixel(BREAK_DISTANCE - 1, 0, curling, 10, 10, 0)).toBe(P.foam);
    expect(swellPixel(BREAK_DISTANCE - 7, 0, curling, 10, 10, 0)).toBe(P.waterDeeper);
    expect(swellPixel(BREAK_DISTANCE + 40, 0, curling, 10, 10, 0)).toBeUndefined();
    expect(swellPixel(90, 0, [], 10, 10, 0)).toBeUndefined();
  });

  it("shows a shoulder with a lit face over a dark trough before it breaks", () => {
    expect(swellPixel(79, 0, [80], 10, 11, 0)).toBe(P.waterLight);
    expect(swellPixel(75, 0, [80], 10, 11, 0)).toBe(P.waterDeep);
  });

  it("covers the face in foam where the lip lands, then rolls in as whitewater", () => {
    expect(swellPixel(BREAK_DISTANCE - 18, 0, [BREAK_DISTANCE - 15], 10, 10, 0)).toMatch(new RegExp(`${P.foam}|${P.foamShade}`));
    const rolling = Array.from({ length: 12 }, (_, i) => swellPixel(24 + i, 0, [30], i, 7, 0));
    expect(rolling).toContain(P.foam);
  });

  it("only runs a few px up the sand once the whitewater reaches the beach", () => {
    // Its foam reached the sand about 0.9 s ago, so it is near the top of its run.
    const surging = [-4];
    const lacy = Array.from({ length: 40 }, (_, x) => swellPixel(-3, 0, surging, x, 4, 0));
    expect(lacy).toContain(P.foam);
    for (let x = 0; x < 40; x++) expect(swellPixel(-6, 0, surging, x, 4, 0)).toBeUndefined();
  });

  it("changes gradually along the wave, with no seams between shoulder, curl and whitewater", () => {
    const section = (front: number) => {
      const colors = Array.from({ length: 30 }, (_, i) => swellPixel(front - 15 + i, 0, [front], 3, 5 + i, 0));
      return {
        white: colors.filter((color) => color === P.foam || color === P.foamShade).length,
        dark: colors.filter((color) => color === P.waterDeeper).length,
      };
    };
    let previous = section(BREAK_DISTANCE + 20);
    for (let front = BREAK_DISTANCE + 19.75; front > 12; front -= 0.25) {
      const current = section(front);
      expect(Math.abs(current.white - previous.white), `foam at ${front}`).toBeLessThanOrEqual(2);
      expect(Math.abs(current.dark - previous.dark), `barrel at ${front}`).toBeLessThanOrEqual(2);
      previous = current;
    }
  });
});
