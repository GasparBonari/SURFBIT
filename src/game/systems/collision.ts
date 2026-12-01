import { TILE } from "../art/tiles";

export type BlockedGrid = readonly (readonly boolean[])[];

export interface Point {
  x: number;
  y: number;
}

const HITBOX_HALF_WIDTH = 5;
const HITBOX_HEIGHT = 6;

export function charactersOverlap(a: Point, b: Point): boolean {
  return Math.abs(a.x - b.x) < HITBOX_HALF_WIDTH * 2 && Math.abs(a.y - b.y) < HITBOX_HEIGHT;
}

export function canStandAt(blocked: BlockedGrid, obstacles: readonly Point[], x: number, y: number): boolean {
  // The 10 × 6 box ends at the feet. Touching a tile edge is allowed.
  const left = Math.floor((x - HITBOX_HALF_WIDTH) / TILE);
  const right = Math.ceil((x + HITBOX_HALF_WIDTH) / TILE) - 1;
  const top = Math.floor((y - HITBOX_HEIGHT) / TILE);
  const bottom = Math.ceil(y / TILE) - 1;

  return blocked[top]?.[left] === false && blocked[top]?.[right] === false
    && blocked[bottom]?.[left] === false && blocked[bottom]?.[right] === false
    && !obstacles.some((point) => charactersOverlap(point, { x, y }));
}

export function moveWithCollision(
  blocked: BlockedGrid, { x, y }: Point, dx: number, dy: number, obstacles: readonly Point[] = [],
  stopAt?: (x: number, y: number) => boolean,
): Point {
  // Keep long frames from skipping over tiles or the narrower character hitboxes.
  const maxStep = obstacles.length ? HITBOX_HEIGHT : TILE / 2;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / maxStep));
  const stepX = dx / steps;
  const stepY = dy / steps;

  for (let step = 0; step < steps; step++) {
    if (stepX && canStandAt(blocked, obstacles, x + stepX, y)) x += stepX;
    if (stepY && canStandAt(blocked, obstacles, x, y + stepY)) y += stepY;
    if (stopAt?.(x, y)) break;
  }

  return { x, y };
}
