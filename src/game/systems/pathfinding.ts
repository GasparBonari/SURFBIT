import { TILE } from "../art/tiles";
import type { BlockedGrid, Point } from "./collision";

export interface Tile {
  x: number;
  y: number;
}

const STEPS = [[0, 1], [-1, 0], [1, 0], [0, -1]] as const;

/** The tile under a character's feet, including a seated character on furniture. */
export function tileOf({ x, y }: Point): Tile {
  return { x: Math.floor(x / TILE), y: Math.floor((y - 1) / TILE) };
}

export function tileCenter({ x, y }: Tile): Point {
  return { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
}

export function neighbours({ x, y }: Tile): Tile[] {
  return STEPS.map(([dx, dy]) => ({ x: x + dx, y: y + dy }));
}

export function isOpen(blocked: BlockedGrid, { x, y }: Tile): boolean {
  return blocked[y]?.[x] === false;
}

/**
 * Shortest four-way tile path from `from` (included) to the nearest goal tile.
 * The start may be blocked so a character can leave a seat.
 */
export function findPath(blocked: BlockedGrid, from: Tile, isGoal: (tile: Tile) => boolean): Tile[] | undefined {
  const width = blocked[0]?.length ?? 0;
  const key = ({ x, y }: Tile) => y * width + x;
  const previous = new Map<number, Tile | null>([[key(from), null]]);
  const queue = [from];

  for (let head = 0; head < queue.length; head++) {
    const tile = queue[head];
    if (isGoal(tile)) {
      const path: Tile[] = [];
      for (let step: Tile | null | undefined = tile; step; step = previous.get(key(step))) path.push(step);
      return path.reverse();
    }
    for (const next of neighbours(tile)) {
      if (!isOpen(blocked, next) || previous.has(key(next))) continue;
      previous.set(key(next), tile);
      queue.push(next);
    }
  }
  return undefined;
}
