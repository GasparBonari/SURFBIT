import { describe, expect, it } from "vitest";
import type { CharacterItem, Dir } from "../art/characters";
import type { EmoteKind } from "../art/emotes";
import { TILE } from "../art/tiles";
import type { RoutineStop, TimeOfDay } from "../maps/types";
import { canStandAt, moveWithCollision, type BlockedGrid, type Point } from "./collision";
import { findPath, tileCenter, tileOf } from "./pathfinding";
import {
  GIVE_UP_MS, JOG_SPEED, PADDLE_SPEED, RIDE_SPEED, ROUTINE_SPEED, Routine, seatPoint, SURF_READY_MS, SURF_SETTLE_MS,
  type RoutineBody, type WaterMode,
} from "./routine";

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
  hidden = false;
  /** Where the character came back out of a doorway. */
  shownAt?: Point;
  animationRate = 1;
  item?: CharacterItem;
  guestAway = false;
  signs: NonNullable<RoutineStop["sign"]>[] = [];

  constructor(private readonly blocked: BlockedGrid, tile: { x: number; y: number }) {
    this.position = tileCenter(tile);
  }

  step(target: Point, distance: number, animationRate: number) {
    this.animationRate = animationRate;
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
    this.kneeling = undefined;
    this.roseAt = point;
    this.position = point;
  }

  place(point: Point) {
    this.position = point;
  }

  hide() {
    this.hidden = true;
  }

  show(point: Point) {
    this.hidden = false;
    this.shownAt = point;
    this.position = point;
  }

  emote(kind: EmoteKind) {
    this.emotes.push(kind);
  }

  kneeling?: Dir;
  working = 0;
  /** Whether a breaking wave is reaching the lineup. */
  wave = true;
  mode: WaterMode = "land";
  modes: WaterMode[] = [];
  /** Positions passed through, to check nobody jumps. */
  trail: Point[] = [];

  kneel(facing: Dir) {
    this.kneeling = facing;
    this.facing = facing;
  }

  work() {
    this.working++;
  }

  equip(item?: CharacterItem) {
    this.item = item;
  }

  guestHasLeft() {
    return this.guestAway;
  }

  flipSign(sign: NonNullable<RoutineStop["sign"]>) {
    this.signs.push(sign);
  }

  wade(mode: WaterMode) {
    this.mode = mode;
    this.modes.push(mode);
  }

  waveAt() {
    return this.wave;
  }

  glide(target: Point, distance: number) {
    const dx = target.x - this.position.x;
    const dy = target.y - this.position.y;
    const length = Math.hypot(dx, dy);
    this.trail.push(this.position);
    if (length <= distance) {
      this.position = target;
      return true;
    }
    this.position = { x: this.position.x + dx * distance / length, y: this.position.y + dy * distance / length };
    return false;
  }
}

function run(routine: Routine, body: FakeBody, blocked: BlockedGrid, ms: number, time: TimeOfDay = "day") {
  for (let elapsed = 0; elapsed < ms; elapsed += 16) routine.update(16, body, blocked, time);
}

/** Steps until `done` holds, failing after `ms`. */
function runUntil(routine: Routine, body: FakeBody, blocked: BlockedGrid, done: () => boolean, ms = 30_000) {
  for (let elapsed = 0; !done(); elapsed += 16) {
    if (elapsed > ms) throw new Error("Timed out");
    routine.update(16, body, blocked, "day");
  }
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

  it("starts at its first stop, holds its facing for the duration, then walks to the next", () => {
    const stops: RoutineStop[] = [
      { x: 5, y: 0, action: "stand", facing: "up", seconds: 1 },
      { x: 0, y: 3, action: "stand", facing: "left", seconds: 1 },
    ];
    const body = new FakeBody(open, { x: 0, y: 0 });
    const routine = new Routine(stops, () => 0.5);

    run(routine, body, open, 16);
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

    run(routine, body, open, 500);
    expect(routine.seated).toBe(true);
    expect(body.seatedAt).toEqual(seatPoint(stops[0]));

    run(routine, body, open, 1000);
    expect(routine.seated).toBe(false);
    expect(body.roseAt).toEqual(tileCenter({ x: 2, y: 3 }));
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

    body.obstacles = [tileCenter({ x: 2, y: 3 })];
    run(routine, body, open, 2000);
    expect(routine.seated).toBe(true);

    body.obstacles = [];
    run(routine, body, open, 100);
    expect(routine.seated).toBe(false);
  });

  it("gives up on a blocked stop and heads for the next one", () => {
    const corridor = grid(["#####", ".....", "#####"]);
    const stops: RoutineStop[] = [
      { x: 0, y: 1, action: "stand", facing: "left", seconds: 5 },
      { x: 4, y: 1, action: "stand", facing: "right", seconds: 1 },
    ];
    const body = new FakeBody(corridor, { x: 1, y: 1 });
    body.obstacles = [tileCenter({ x: 3, y: 1 })];
    const routine = new Routine(stops, () => 0.5);

    run(routine, body, corridor, 5_500);
    expect(routine.walking).toBe(true);
    run(routine, body, corridor, GIVE_UP_MS + 3000);
    expect(body.position).toEqual(tileCenter(stops[0]));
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
      routine.update(16, body, open, "day");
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
      routine.update(16, body, open, "day");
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
      { x: 0, y: 0, action: "stand", facing: "down", seconds: 0.01 },
      { x: 5, y: 3, action: "stand", facing: "left", seconds: 1 },
    ];
    const body = new FakeBody(open, { x: 0, y: 0 });
    const routine = new Routine(stops, () => 0.5);
    routine.update(16, body, open, "day");
    expect(routine.walking).toBe(true);
    routine.settle(body, open, "day");
    expect(body.position).toEqual(tileCenter(stops[1]));
    expect(body.facing).toBe("left");
  });
});

describe("Routine schedules", () => {
  const open = grid([
    "......",
    "......",
    "......",
    "......",
  ]);
  const door = { x: 5, y: 0 };
  const stops: RoutineStop[] = [
    { x: 0, y: 3, action: "stand", facing: "left", seconds: 4, times: ["dawn", "day", "dusk"] },
    { x: 1, y: 3, action: "look-around", facing: "down", seconds: 4, times: ["day"] },
    { ...door, action: "leave", seconds: 1, times: ["night"] },
  ];

  it("starts where the current schedule puts it, behind the door at night", () => {
    const day = new FakeBody(open, { x: 3, y: 1 });
    run(new Routine(stops), day, open, 16, "day");
    expect(day.position).toEqual(tileCenter(stops[0]));

    const night = new FakeBody(open, { x: 3, y: 1 });
    const routine = new Routine(stops);
    run(routine, night, open, 16, "night");
    expect(night.position).toEqual(tileCenter(door));
    expect(night.hidden).toBe(true);
    expect(routine.hidden).toBe(true);
    expect(routine.settled).toBe(false);
  });

  it("walks to the new schedule's stop instead of jumping there", () => {
    const body = new FakeBody(open, { x: 0, y: 3 });
    const routine = new Routine(stops);
    run(routine, body, open, 16, "day");

    let previous = body.position;
    for (let elapsed = 0; elapsed < 12_000; elapsed += 16) {
      routine.update(16, body, open, "night");
      const moved = Math.hypot(body.position.x - previous.x, body.position.y - previous.y);
      expect(moved).toBeLessThanOrEqual(ROUTINE_SPEED * 16 / 1000 + 0.01);
      previous = body.position;
      if (body.hidden) break;
    }
    expect(body.hidden).toBe(true);
    expect(body.position).toEqual(tileCenter(door));
  });

  it("stays inside all night, then steps out of the doorway and walks on", () => {
    const body = new FakeBody(open, { x: 0, y: 0 });
    const routine = new Routine(stops);
    run(routine, body, open, 30_000, "night");
    expect(body.hidden).toBe(true);
    expect(body.shownAt).toBeUndefined();

    run(routine, body, open, 16, "dawn");
    expect(body.shownAt).toEqual(tileCenter(door));
    expect(routine.walking).toBe(true);
    run(routine, body, open, 12_000, "dawn");
    expect(body.position).toEqual(tileCenter(stops[0]));
    expect(body.hidden).toBe(false);
  });

  it("waits for the doorway to clear before stepping out", () => {
    const body = new FakeBody(open, { x: 0, y: 0 });
    const routine = new Routine(stops);
    run(routine, body, open, 16, "night");
    body.obstacles = [tileCenter(door)];
    run(routine, body, open, 3_000, "day");
    expect(body.hidden).toBe(true);

    body.obstacles = [];
    run(routine, body, open, 16, "day");
    expect(body.hidden).toBe(false);
  });

  it("stays put at a stop that is the only one at this time of day", () => {
    const body = new FakeBody(open, { x: 0, y: 0 });
    const routine = new Routine(stops);
    run(routine, body, open, 16, "dusk");
    for (let elapsed = 0; elapsed < 10_000; elapsed += 16) {
      routine.update(16, body, open, "dusk");
      expect(routine.walking).toBe(false);
    }
    expect(body.position).toEqual(tileCenter(stops[0]));
  });

  it("jogs to a stop at double speed with a quicker stride", () => {
    const jog: RoutineStop[] = [
      { x: 0, y: 0, action: "stand", facing: "right", seconds: 0.01 },
      { x: 5, y: 0, action: "stand", facing: "right", seconds: 5, pace: "jog" },
    ];
    const body = new FakeBody(open, { x: 0, y: 0 });
    const routine = new Routine(jog);
    run(routine, body, open, 32);
    const from = body.position.x;
    run(routine, body, open, 1_008);
    expect(body.position.x - from).toBeCloseTo(JOG_SPEED * 63 * 16 / 1000, 0);
    expect(body.animationRate).toBeGreaterThan(1);
  });
});

describe("Town jobs", () => {
  const open = grid(["......", "......", "......"]);
  const counter: RoutineStop = { x: 1, y: 1, action: "stand", facing: "right", seconds: 0.1 };

  it("carries a bag during the walk out and freezes mid-stride under reduced motion", () => {
    const body = new FakeBody(open, counter);
    const door: RoutineStop = { x: 5, y: 1, action: "leave", seconds: 8, item: "bag" };
    const routine = new Routine([counter, door]);
    run(routine, body, open, 400);
    expect(routine.walking).toBe(true);
    expect(body.item).toBe("bag");
    const position = body.position;

    routine.settle(body, open, "night");
    expect(body.position).toEqual(position);
    expect(body.hidden).toBe(false);

    run(routine, body, open, 3_000);
    expect(body.hidden).toBe(true);
    expect(body.position).toEqual(tileCenter(door));
  });

  it("waits for the guest to leave before starting to wipe the table", () => {
    const body = new FakeBody(open, counter);
    const table: RoutineStop = {
      x: 2, y: 1, action: "work", facing: "right", item: "cloth", afterLeaves: "guest", seconds: 1,
    };
    const routine = new Routine([table, counter]);
    run(routine, body, open, 2_000);
    expect(body.position).toEqual(tileCenter(table));
    expect(body.item).toBeUndefined();
    expect(body.working).toBe(0);

    body.guestAway = true;
    run(routine, body, open, 500);
    expect(body.item).toBe("cloth");
    expect(body.working).toBeGreaterThan(0);

    run(routine, body, open, 600);
    expect(body.item).toBeUndefined();
    expect(routine.walking).toBe(true);
  });

  it("flips the sign once after reaching the closing job", () => {
    const body = new FakeBody(open, counter);
    const sign = { x: 3, y: 0, closed: true };
    const closing: RoutineStop = {
      x: 3, y: 1, action: "work", facing: "up", item: "placard", sign, seconds: 3, times: ["night"],
    };
    const routine = new Routine([{ ...counter, times: ["day"] }, closing]);
    run(routine, body, open, 16, "day");
    run(routine, body, open, 1_800, "night");
    expect(body.item).toBe("placard");
    expect(body.signs).toEqual([]);
    run(routine, body, open, 2_200, "night");
    expect(body.signs).toEqual([sign]);
  });
});

describe("Routine beach life", () => {
  // Rows 2 and 3 are water: solid to walkers, open to a surfer on a board.
  const beach = grid([
    "......",
    "......",
    "######",
    "######",
  ]);
  const surf: RoutineStop = {
    x: 2, y: 1, action: "surf", facing: "down", lineup: { x: 4, y: 3 }, ride: { x: 0, y: 3 }, seconds: 20,
  };
  const elsewhere: RoutineStop = { x: 5, y: 0, action: "stand", facing: "down", seconds: 5 };

  it("kneels to wax facing the board, keeps working, and stands before walking on", () => {
    const stops: RoutineStop[] = [{ x: 1, y: 0, action: "wax", facing: "right", seconds: 2 }, elsewhere];
    const body = new FakeBody(beach, { x: 1, y: 0 });
    const routine = new Routine(stops, () => 0.5);
    run(routine, body, beach, 1_000);
    expect(body.kneeling).toBe("right");
    expect(routine.kneels).toBe(true);
    expect(routine.settled).toBe(false);
    expect(body.working).toBeGreaterThan(30);

    run(routine, body, beach, 1_100);
    expect(body.kneeling).toBeUndefined();
    expect(body.roseAt).toEqual(tileCenter(stops[0]));
    expect(routine.walking).toBe(true);
  });

  it("paddles out to the lineup, waits, rides toward the ride tile and paddles back", () => {
    const body = new FakeBody(beach, { x: 2, y: 1 });
    const routine = new Routine([surf, elsewhere], () => 0);
    run(routine, body, beach, 16);
    expect(routine.surfPhase).toBe("ready");
    expect(routine.offshore).toBe(false);

    run(routine, body, beach, SURF_READY_MS);
    expect(routine.surfPhase).toBe("out");
    expect(body.mode).toBe("paddle");
    expect(routine.offshore).toBe(true);

    const out = Math.hypot(2 * TILE, 2 * TILE) / PADDLE_SPEED * 1000;
    run(routine, body, beach, out + 100);
    expect(body.position).toEqual(tileCenter(surf.lineup!));
    expect(routine.surfPhase).toBe("wait");
    expect(body.facing).toBe("left");

    run(routine, body, beach, SURF_SETTLE_MS + 100);
    expect(routine.surfPhase).toBe("ride");
    expect(body.mode).toBe("ride");
    runUntil(routine, body, beach, () => routine.surfPhase !== "ride", 4 * TILE / RIDE_SPEED * 1000 + 100);
    expect(body.position).toEqual(tileCenter(surf.ride!));
    expect(routine.surfPhase).toBe("back");
    expect(body.mode).toBe("paddle");
  });

  it("waits in the lineup until a breaking wave reaches it", () => {
    const body = new FakeBody(beach, { x: 2, y: 1 });
    body.wave = false;
    const routine = new Routine([surf, elsewhere], () => 0);
    runUntil(routine, body, beach, () => routine.surfPhase === "wait");
    run(routine, body, beach, 8_000);
    expect(routine.surfPhase).toBe("wait");
    body.wave = true;
    run(routine, body, beach, 16);
    expect(routine.surfPhase).toBe("ride");
  });

  it("finishes the ride in progress and paddles in when the time is up", () => {
    const body = new FakeBody(beach, { x: 2, y: 1 });
    body.wave = false;
    const routine = new Routine([{ ...surf, seconds: 8 }, elsewhere], () => 0);
    run(routine, body, beach, 7_900);
    expect(routine.surfPhase).toBe("wait");
    body.wave = true;
    run(routine, body, beach, 16);
    expect(routine.surfPhase).toBe("ride");

    run(routine, body, beach, 200);
    expect(routine.surfPhase).toBe("ride");
    runUntil(routine, body, beach, () => routine.surfPhase !== "ride");
    expect(body.position).toEqual(tileCenter(surf.ride!));
    expect(routine.surfPhase).toBe("in");
    runUntil(routine, body, beach, () => routine.surfPhase === undefined);
    expect(body.mode).toBe("land");
    expect(body.position).toEqual(tileCenter(surf));
    // Nothing jumps: each glide step stays short.
    for (const [index, point] of body.trail.entries()) {
      const next = body.trail[index + 1] ?? body.position;
      expect(Math.hypot(next.x - point.x, next.y - point.y)).toBeLessThan(2);
    }

    run(routine, body, beach, 100);
    expect(routine.walking).toBe(true);
  });

  it("paddles in when the schedule moves on, then walks to the next stop", () => {
    const body = new FakeBody(beach, { x: 2, y: 1 });
    const stops: RoutineStop[] = [{ ...surf, times: ["day"] }, { ...elsewhere, times: ["dusk"] }];
    const routine = new Routine(stops, () => 0);
    run(routine, body, beach, 4_000, "day");
    expect(routine.offshore).toBe(true);
    run(routine, body, beach, 16, "dusk");
    expect(routine.surfPhase).toBe("in");
    run(routine, body, beach, 6_000, "dusk");
    expect(routine.offshore).toBe(false);
    expect(body.mode).toBe("land");
    expect(routine.walking || body.position.x === tileCenter(elsewhere).x).toBe(true);
  });

  it("brings a surfer back to the sand under reduced motion", () => {
    const body = new FakeBody(beach, { x: 2, y: 1 });
    const routine = new Routine([surf, elsewhere], () => 0);
    run(routine, body, beach, 4_000);
    expect(routine.offshore).toBe(true);
    routine.settle(body, beach, "day");
    expect(routine.offshore).toBe(false);
    expect(body.mode).toBe("land");
    expect(body.position).toEqual(tileCenter(surf));
    expect(body.facing).toBe("down");
  });
});
