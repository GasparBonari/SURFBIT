import type { SurfResult } from "@/state/surf";
import { TILE } from "../art/tiles";
import type { Point } from "./collision";

/** How close someone has to be to have watched the ride. */
export const REMARK_RANGE = 6 * TILE;

/** What a townsperson says about the ride the player just came back from. */
export function surfRemark({ score, end, newBest }: SurfResult): string {
  if (score === 0) return end === "quit" ? "Paddled out and back? The next wave is yours." : "Rough one! Shake it off and go again.";
  if (newBest) return `New best, ${score} points! I saw it from the sand.`;
  switch (end) {
    case "complete":
      return `You rode that one all the way. ${score} points!`;
    case "caught":
      return `The whitewater got you, but ${score} points is solid.`;
    case "rock":
      return `Ouch, that rock! Still ${score} points.`;
    case "quit":
      return `Came in early with ${score} points. Nice session.`;
  }
}

/** The closest of `candidates` within `range` px of `point`. */
export function closestWithin<T extends { readonly sprite: Point }>(
  candidates: readonly T[], point: Point, range: number,
): T | undefined {
  let closest: T | undefined;
  let best = range ** 2;
  for (const candidate of candidates) {
    const distance = (candidate.sprite.x - point.x) ** 2 + (candidate.sprite.y - point.y) ** 2;
    if (distance > best) continue;
    closest = candidate;
    best = distance;
  }
  return closest;
}
