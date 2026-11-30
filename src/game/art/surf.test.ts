import { describe, expect, it } from "vitest";
import { P } from "./palette";
import { BARREL_W, surfWavePixel } from "./surf";

const CURL = 200;
const column = (x: number, step = 0) => Array.from({ length: 96 }, (_, y) => surfWavePixel(x, y, CURL, step));

describe("surfWavePixel", () => {
  it("lights the open face under the lip and darkens it toward the trough", () => {
    const face = column(CURL + 160);
    expect(face[5]).toBe(P.foam);
    expect(face[12]).toBe(P.waterLight);
    expect(face[80]).toMatch(new RegExp(`${P.waterDeep}|${P.waterDeeper}|${P.water}`));
    expect(face[95]).toBeUndefined();
  });

  it("opens a dark barrel under the lip over the pocket", () => {
    const pocket = column(CURL + Math.round(BARREL_W * 0.4));
    expect(pocket.filter((color) => color === P.waterDeeper || color === P.navyDark).length).toBeGreaterThan(10);
    // The falling lip draws a curtain of foam below the tube.
    expect(pocket.slice(20).some((color) => color === P.foam)).toBe(true);
  });

  it("fills the whitewater behind the curl with foam that settles lower further back", () => {
    const fresh = column(CURL - 10);
    const settled = column(CURL - 280);
    const white = (colors: (string | undefined)[]) => colors.filter((color) => color === P.foam || color === P.foamShade).length;
    expect(white(fresh)).toBeGreaterThan(70);
    expect(fresh.findIndex(Boolean)).toBeLessThan(settled.findIndex(Boolean));
  });

  it("darkens the barrel gradually rather than in one block", () => {
    const dark = (x: number) => column(x).filter((color) => color === P.waterDeeper || color === P.navyDark).length;
    for (let x = CURL + 12; x < CURL + BARREL_W + 4; x++) {
      expect(Math.abs(dark(x + 1) - dark(x)), `at ${x - CURL} px ahead`).toBeLessThanOrEqual(6);
    }
  });
});
