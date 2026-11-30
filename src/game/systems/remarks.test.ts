import { describe, expect, it } from "vitest";
import { TILE } from "../art/tiles";
import { closestWithin, REMARK_RANGE, surfRemark } from "./remarks";

describe("surfRemark", () => {
  it("names the score and celebrates a new best first", () => {
    expect(surfRemark({ score: 840, end: "caught", newBest: true })).toBe("New best, 840 points! I saw it from the sand.");
    expect(surfRemark({ score: 840, end: "complete", newBest: false })).toContain("all the way. 840 points");
    expect(surfRemark({ score: 120, end: "rock", newBest: false })).toContain("that rock");
    expect(surfRemark({ score: 300, end: "quit", newBest: false })).toContain("early with 300 points");
  });

  it("cheers up a pointless ride without a number", () => {
    expect(surfRemark({ score: 0, end: "quit", newBest: false })).not.toMatch(/\d/);
    expect(surfRemark({ score: 0, end: "caught", newBest: false })).not.toMatch(/\d/);
  });

  it("only uses characters the pixel font can draw", () => {
    for (const end of ["caught", "rock", "complete", "quit"] as const) {
      for (const score of [0, 1234]) {
        expect(surfRemark({ score, end, newBest: score > 0 && end === "rock" })).toMatch(/^[A-Za-z0-9!'.,?& -]+$/);
      }
    }
  });
});

describe("closestWithin", () => {
  const at = (x: number, y: number) => ({ sprite: { x: x * TILE, y: y * TILE } });

  it("picks the nearest candidate in range", () => {
    const near = at(2, 0);
    expect(closestWithin([at(4, 0), near, at(0, 5)], { x: 0, y: 0 }, REMARK_RANGE)).toBe(near);
  });

  it("finds nobody when everyone is out of range", () => {
    expect(closestWithin([at(7, 0)], { x: 0, y: 0 }, REMARK_RANGE)).toBeUndefined();
  });
});
