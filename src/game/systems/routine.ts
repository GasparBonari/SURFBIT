import type { Dir } from "../art/characters";
import type { EmoteKind } from "../art/emotes";
import type { RoutineStop } from "../maps/types";
import type { BlockedGrid, Point } from "./collision";
import { findPath, isOpen, neighbours, tileCenter, tileOf, type Tile } from "./pathfinding";

export const ROUTINE_SPEED = 28;
/** How long a blocked walker waits before moving on to its next stop. */
export const GIVE_UP_MS = 2_500;
/** A stop's emote follows arrival by a beat, then repeats while the NPC stays. */
const EMOTE_DELAY_MS = 500;
const EMOTE_REPEAT_MS = 9_000;
/** Pixels a browser shuffles along a display. */
const SHUFFLE = 6;
const SIDES: Record<Dir, readonly [Dir, Dir]> = {
  down: ["left", "right"], up: ["left", "right"], left: ["up", "down"], right: ["up", "down"],
};

/** What a routine needs from the character it drives. */
export interface RoutineBody {
  readonly position: Point;
  /** Moves up to `distance` px toward `target` with collision; false when nothing moved. */
  step(target: Point, distance: number): boolean;
  face(direction: Dir): void;
  /** Whether the character could stand, or sit when `seated`, at the point without overlapping anyone. */
  isFree(point: Point, seated: boolean): boolean;
  sit(seat: Point, facing: Dir): void;
  rise(point: Point): void;
  place(point: Point): void;
  emote(kind: EmoteKind): void;
}

/** Tiles a character may end its walk on for this stop. */
export function stopGoal(stop: RoutineStop, blocked: BlockedGrid): (tile: Tile) => boolean {
  if (stop.action !== "sit") return ({ x, y }) => x === stop.x && y === stop.y;
  const approaches = new Set(neighbours(stop).filter((tile) => isOpen(blocked, tile)).map(({ x, y }) => `${x},${y}`));
  return ({ x, y }) => approaches.has(`${x},${y}`);
}

export function seatPoint(stop: RoutineStop): Point {
  const center = tileCenter(stop);
  return { x: center.x + (stop.seat?.x ?? 0), y: center.y + (stop.seat?.y ?? 0) };
}

function near(a: Point, b: Point) {
  return Math.abs(a.x - b.x) < 0.05 && Math.abs(a.y - b.y) < 0.05;
}

export class Routine {
  private index = -1;
  private path: Point[] = [];
  private arrived = false;
  private waitMs = 0;
  private remainingMs = 0;
  private cueMs = 0;
  private cue = 0;
  private glance?: Dir;
  private emoteMs = 0;
  private seatedFrom?: Point;

  constructor(private readonly stops: readonly RoutineStop[], private readonly random: () => number = Math.random) {}

  get seated(): boolean {
    return this.seatedFrom !== undefined;
  }

  get walking(): boolean {
    return this.index >= 0 && !this.arrived;
  }

  /** Standing at a stop, where turning to look at someone doesn't break a pose. */
  get settled(): boolean {
    return this.arrived && !this.seated;
  }

  update(delta: number, body: RoutineBody, blocked: BlockedGrid) {
    if (this.index < 0) this.advance(body, blocked);
    if (!this.arrived) {
      this.walk(delta, body, blocked);
      return;
    }
    this.remainingMs -= delta;
    if (this.remainingMs <= 0) this.leave(body, blocked);
    else this.act(delta, body);
  }

  /** Reduced motion: finish the current walk in one jump so nobody stays parked mid-path. */
  settle(body: RoutineBody) {
    if (this.arrived || this.index < 0) return;
    const destination = this.path.at(-1) ?? body.position;
    if (!body.isFree(destination, false)) return;
    body.place(destination);
    this.path = [];
    this.arrive(body);
  }

  private advance(body: RoutineBody, blocked: BlockedGrid) {
    const from = tileOf(body.position);
    for (let attempt = 0; attempt < this.stops.length; attempt++) {
      this.index = (this.index + 1) % this.stops.length;
      const path = findPath(blocked, from, stopGoal(this.stops[this.index], blocked));
      if (!path) continue;
      this.path = path.map(tileCenter);
      this.arrived = false;
      this.waitMs = 0;
      return;
    }
    // Nowhere to go: rest here and try again later.
    this.path = [];
    this.arrived = true;
    this.remainingMs = GIVE_UP_MS;
  }

  private walk(delta: number, body: RoutineBody, blocked: BlockedGrid) {
    while (this.path.length && near(body.position, this.path[0])) {
      // Snap away float drift so standing spots stay on whole pixels.
      body.place(this.path[0]);
      this.path.shift();
    }
    const target = this.path[0];
    if (!target) {
      this.arrive(body);
      return;
    }
    if (body.step(target, ROUTINE_SPEED * delta / 1000)) {
      this.waitMs = 0;
      return;
    }
    this.waitMs += delta;
    if (this.waitMs >= GIVE_UP_MS) this.advance(body, blocked);
  }

  private arrive(body: RoutineBody) {
    const stop = this.stops[this.index];
    this.arrived = true;
    this.remainingMs = stop.seconds * 1000;
    this.cue = 0;
    this.cueMs = this.cueDelay(stop);
    this.glance = undefined;
    this.emoteMs = EMOTE_DELAY_MS;
    if (stop.action === "sit" && stop.facing) {
      const seat = seatPoint(stop);
      // Someone else took the seat: skip it.
      if (!body.isFree(seat, true)) {
        this.remainingMs = 0;
        return;
      }
      this.seatedFrom = { ...body.position };
      body.sit(seat, stop.facing);
    } else if (stop.facing) {
      body.face(stop.facing);
    }
  }

  private leave(body: RoutineBody, blocked: BlockedGrid) {
    if (this.seatedFrom) {
      // Wait for whoever is standing at the foot of the seat.
      if (!body.isFree(this.seatedFrom, false)) return;
      body.rise(this.seatedFrom);
      this.seatedFrom = undefined;
    }
    this.advance(body, blocked);
  }

  private act(delta: number, body: RoutineBody) {
    const stop = this.stops[this.index];
    if (stop.emote) {
      this.emoteMs -= delta;
      if (this.emoteMs <= 0) {
        body.emote(stop.emote);
        this.emoteMs = EMOTE_REPEAT_MS;
      }
    }
    if (stop.action === "sit") return;
    if (stop.action === "stand") {
      if (stop.facing) body.face(stop.facing);
      return;
    }

    this.cueMs -= delta;
    if (this.cueMs <= 0) {
      this.cue++;
      this.cueMs = this.cueDelay(stop);
      const sides = SIDES[stop.facing ?? "down"];
      this.glance = this.cue % 2 ? sides[Math.floor(this.random() * 2)] : undefined;
    }
    if (stop.action === "look-around") {
      body.face(this.glance ?? stop.facing ?? "down");
      return;
    }

    // Browse: drift a few pixels along the display and back, facing it between moves.
    const facing = stop.facing ?? "up";
    const offset = [0, SHUFFLE, 0, -SHUFFLE][this.cue % 4];
    const center = tileCenter(stop);
    const sideways = facing === "up" || facing === "down";
    const target = { x: center.x + (sideways ? offset : 0), y: center.y + (sideways ? 0 : offset) };
    if (!near(body.position, target) && body.step(target, ROUTINE_SPEED * delta / 2000)) return;
    body.face(facing);
  }

  private cueDelay({ action }: RoutineStop) {
    return action === "browse" ? 1_800 + this.random() * 1_800 : 1_200 + this.random() * 1_200;
  }
}
