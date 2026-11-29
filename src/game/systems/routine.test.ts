import { describe, expect, it } from "vitest";
import type { Dir } from "../art/characters";
import type { EmoteKind } from "../art/emotes";
import { TILE } from "../art/tiles";
import type { RoutineStop } from "../maps/types";
import { canStandAt, moveWithCollision, type BlockedGrid, type Point } from "./collision";
import { findPath, tileCenter, tileOf } from "./pathfinding";
import { GIVE_UP_MS, Routine, seatPoint, type RoutineBody } from "./routine";

function grid(rows: string[]): BlockedGrid {
  return rows.map((row) => Array.from(row, (cell) => cell === "#"));
}

class FakeBody implements RoutineBody {
  position: Point;
  facing: Dir = "down";
  seatedAt?: Point;
  roseAt?: Point;
  emotes: EmoteKind[] = [];
  obstacles: Point[] = [];

  constructor(private readonly blocked: BlockedGrid, tile: { x: number; y: number }) {
    this.position = tileCenter(tile);
  }

  step(target: Point, distance: number) {
    const dx = target.x - this.position.x;
    const dy = target.y - this.position.y;
    const scale = Math.min(1, distance / Math.hypot(dx, dy));
    const next = moveWithCollision(this.blocked, this.position, dx * scale, dy * scale, this.obstacles);
    const moved = next.x !== this.position.x || next.y !== this.position.y;
    this.position = next;
    return moved;
  }

  face(direction: Dir) {
    this.facing = direction;
  }

  isFree(point: Point, seated: boolean) {
    return seated ? true : canStandAt(this.blocked, this.obstacles, point.x, point.y);
  }

  sit(seat: Point, facing: Dir) {
    this.seatedAt = seat;
    this.position = seat;
    this.facing = facing;
  }

  rise(point: Point) {
    this.seatedAt = undefined;
    this.roseAt = point;
    this.position = point;
  }

  place(point: Point) {
    this.position = point;
  }

  emote(kind: EmoteKind) {
    this.emotes.push(kind);
  }
}

function run(routine: Routine, body: FakeBody, blocked: BlockedGrid, ms: number) {
  for (let elapsed = 0; elapsed < ms; elapsed += 16) routine.update(16, body, blocked);
}

describe("findPath", () => {
  it("walks around solids to the nearest goal", () => {
    const blocked = grid([
      ".....",
      ".###.",
      ".....",
    ]);
    const path = findPath(blocked, { x: 2, y: 0 }, ({ x, y }) => x === 2 && y === 2);
    expect(path).toHaveLength(7);
    expect(path?.[0]).toEqual({ x: 2, y: 0 });
    expect(path?.at(-1)).toEqual({ x: 2, y: 2 });
  });

  it("returns undefined when the goal is walled off", () => {
    expect(findPath(grid([".#.", ".#."]), { x: 0, y: 0 }, ({ x }) => x === 2)).toBeUndefined();
  });

  it("maps seated feet back onto the furniture tile", () => {
    expect(tileOf({ x: 24, y: 2 * TILE })).toEqual({ x: 1, y: 1 });
  });
});

describe("Routine", () => {
  const open = grid([
    "......",
    "......",
    "..#...",
    "......",
  ]);

  it("walks to each stop, holds its facing for the duration, then loops", () => {
    const stops: RoutineStop[] = [
      { x: 5, y: 0, action: "stand", facing: "up", seconds: 1 },
      { x: 0, y: 3, action: "stand", facing: "left", seconds: 1 },
    ];
    const body = new FakeBody(open, { x: 0, y: 0 });
    const routine = new Routine(stops, () => 0.5);

    run(routine, body, open, 5 * TILE / 28 * 1000 + 200);
    expect(body.position).toEqual(tileCenter(stops[0]));
    expect(body.facing).toBe("up");

    run(routine, body, open, 1000 + 8 * TILE / 28 * 1000 + 400);
    expect(body.position).toEqual(tileCenter(stops[1]));
    expect(body.facing).toBe("left");
  });

  it("sits from a free side of the furniture and rises back to it", () => {
    const stops: RoutineStop[] = [
      { x: 2, y: 2, action: "sit", facing: "down", seat: { x: 4, y: 8 }, seconds: 1 },
      { x: 5, y: 3, action: "stand", facing: "down", seconds: 5 },
    ];
    const body = new FakeBody(open, { x: 2, y: 0 });
    const routine = new Routine(stops, () => 0.5);

    run(routine, body, open, 1500);
    expect(routine.seated).toBe(true);
    expect(body.seatedAt).toEqual(seatPoint(stops[0]));

    run(routine, body, open, 1000);
    expect(routine.seated).toBe(false);
    expect(body.roseAt).toEqual(tileCenter({ x: 2, y: 1 }));
  });

  it("stays seated while someone stands where it would rise", () => {
    const stops: RoutineStop[] = [
      { x: 2, y: 2, action: "sit", facing: "down", seat: { x: 0, y: 8 }, seconds: 0.5 },
      { x: 0, y: 0, action: "stand", facing: "down", seconds: 5 },
    ];
    const body = new FakeBody(open, { x: 2, y: 1 });
    const routine = new Routine(stops, () => 0.5);
    run(routine, body, open, 100);
    expect(routine.seated).toBe(true);

    body.obstacles = [tileCenter({ x: 2, y: 1 })];
    run(routine, body, open, 2000);
    expect(routine.seated).toBe(true);

    body.obstacles = [];
    run(routine, body, open, 100);
    expect(routine.seated).toBe(false);
  });

  it("gives up on a blocked stop and heads for the next one", () => {
    const corridor = grid(["#####", ".....", "#####"]);
    const stops: RoutineStop[] = [
      { x: 4, y: 1, action: "stand", facing: "right", seconds: 1 },
      { x: 0, y: 1, action: "stand", facing: "left", seconds: 1 },
    ];
    const body = new FakeBody(corridor, { x: 1, y: 1 });
    body.obstacles = [tileCenter({ x: 3, y: 1 })];
    const routine = new Routine(stops, () => 0.5);

    run(routine, body, corridor, GIVE_UP_MS + 2500);
    expect(body.position).toEqual(tileCenter(stops[1]));
    expect(body.facing).toBe("left");
  });

  it("browses by drifting along the display and facing it between moves", () => {
    const stops: RoutineStop[] = [
      { x: 1, y: 0, action: "browse", facing: "up", seconds: 20 },
      { x: 5, y: 3, action: "stand", facing: "down", seconds: 1 },
    ];
    const body = new FakeBody(open, { x: 1, y: 0 });
    const routine = new Routine(stops, () => 0);
    const xs = new Set<number>();
    for (let elapsed = 0; elapsed < 10_000; elapsed += 16) {
      routine.update(16, body, open);
      xs.add(Math.round(body.position.x));
      expect(Math.abs(body.position.y - tileCenter(stops[0]).y)).toBeLessThan(0.01);
    }
    expect(Math.min(...xs)).toBe(tileCenter(stops[0]).x - 6);
    expect(Math.max(...xs)).toBe(tileCenter(stops[0]).x + 6);
    expect(body.facing).toBe("up");
  });

  it("glances to the sides and back when looking around", () => {
    const stops: RoutineStop[] = [
      { x: 1, y: 1, action: "look-around", facing: "right", seconds: 20 },
      { x: 5, y: 3, action: "stand", facing: "down", seconds: 1 },
    ];
    const body = new FakeBody(open, { x: 1, y: 1 });
    const routine = new Routine(stops, () => 0.9);
    const seen = new Set<Dir>();
    run(routine, body, open, 10_000);
    for (let elapsed = 0; elapsed < 6_000; elapsed += 16) {
      routine.update(16, body, open);
      seen.add(body.facing);
    }
    expect(seen).toEqual(new Set(["right", "down"]));
  });

  it("shows a stop's emote after arriving and repeats it while staying", () => {
    const stops: RoutineStop[] = [
      { x: 1, y: 0, action: "sit", facing: "down", seat: { x: 0, y: 8 }, seconds: 12, emote: "coffee" },
      { x: 5, y: 3, action: "stand", facing: "down", seconds: 1 },
    ];
    const tables = grid(["......", ".#....", "......", "......"]);
    const body = new FakeBody(tables, { x: 1, y: 0 });
    const routine = new Routine([{ ...stops[0], y: 1 }, stops[1]], () => 0.5);
    run(routine, body, tables, 300);
    expect(routine.seated).toBe(true);
    expect(body.emotes).toEqual([]);
    run(routine, body, tables, 400);
    expect(body.emotes).toEqual(["coffee"]);
    run(routine, body, tables, 9_000);
    expect(body.emotes).toEqual(["coffee", "coffee"]);
    expect(routine.walking).toBe(false);
    expect(routine.settled).toBe(false);
  });

  it("settles a walk in one jump for reduced motion", () => {
    const stops: RoutineStop[] = [
      { x: 5, y: 3, action: "stand", facing: "left", seconds: 1 },
      { x: 0, y: 0, action: "stand", facing: "down", seconds: 1 },
    ];
    const body = new FakeBody(open, { x: 0, y: 0 });
    const routine = new Routine(stops, () => 0.5);
    routine.update(16, body, open);
    routine.settle(body);
    expect(body.position).toEqual(tileCenter(stops[0]));
    expect(body.facing).toBe("left");
  });
});
