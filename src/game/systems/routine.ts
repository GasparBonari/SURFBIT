import type { CharacterItem, Dir } from "../art/characters";
import type { EmoteKind } from "../art/emotes";
import type { RoutineStop, TimeOfDay } from "../maps/types";
import type { BlockedGrid, Point } from "./collision";
import { findPath, isOpen, neighbours, tileCenter, tileOf, type Tile } from "./pathfinding";
import { PEEL_SPEED } from "./swells";

export const ROUTINE_SPEED = 28;
export const JOG_SPEED = 56;
const SKATE_SPEED = 64;
export const PADDLE_SPEED = 18;
/** Riders keep pace with the break as it peels down the coast. */
export const RIDE_SPEED = PEEL_SPEED;
/** A surfer looks at the water for a moment before paddling out. */
export const SURF_READY_MS = 1_200;
/** Settling on the board before a wave can be taken. */
export const SURF_SETTLE_MS = 1_500;
const PADDLE_ANIMATION_RATE = 0.6;
const JOG_ANIMATION_RATE = 1.75;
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

export type SurfPhase = "ready" | "out" | "wait" | "ride" | "back" | "in";
export type WaterMode = "land" | "paddle" | "ride";

/** What a routine needs from the character it drives. */
export interface RoutineBody {
  readonly position: Point;
  /** Moves up to `distance` px toward `target` with collision; false when nothing moved. */
  step(target: Point, distance: number, animationRate: number): boolean;
  face(direction: Dir): void;
  /** Whether the character could stand, or sit when `seated`, at the point without overlapping anyone. */
  isFree(point: Point, seated: boolean): boolean;
  sit(seat: Point, facing: Dir, watch: boolean): void;
  rise(point: Point): void;
  place(point: Point): void;
  /** Goes through the doorway it stands on, out of sight and out of the way. */
  hide(): void;
  /** Comes back out through the doorway at the point. */
  show(point: Point): void;
  emote(kind: EmoteKind): void;
  /** Kneels facing a board laid on the next tile. `rise` stands back up. */
  kneel(facing: Dir): void;
  /** Animates the hands at a work stop, while waxing, or while playing an instrument. */
  work(): void;
  equip(item?: CharacterItem): void;
  guestHasLeft(id: string): boolean;
  flipSign(sign: NonNullable<RoutineStop["sign"]>): void;
  /** Swaps between walking on land, paddling or sitting on a board, and riding a wave. */
  wade(mode: WaterMode): void;
  /** Moves straight toward `target` over water, up to `distance` px; true once there. */
  glide(target: Point, distance: number, animationRate: number): boolean;
  /** Whether a breaking wave reaches the point now. */
  waveAt(point: Point): boolean;
}

/** Whether something scheduled for `times` runs at `time`. */
export function runsAt(times: readonly TimeOfDay[] | undefined, time: TimeOfDay): boolean {
  return !times || times.includes(time);
}

/** Tiles a character may end its walk on for this stop. */
export function stopGoal(stop: RoutineStop, blocked: BlockedGrid): (tile: Tile) => boolean {
  if (stop.action !== "sit" && stop.action !== "watch") return ({ x, y }) => x === stop.x && y === stop.y;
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
  readonly hasJobs: boolean;
  private index = -1;
  private time: TimeOfDay = "day";
  private inside = false;
  private path: Point[] = [];
  private arrived = false;
  private waitMs = 0;
  private remainingMs = 0;
  private cueMs = 0;
  private cue = 0;
  private glance?: Dir;
  private emoteMs = 0;
  private seatedFrom?: Point;
  private kneeling = false;
  private surf?: { phase: SurfPhase; ms: number };

  constructor(private readonly stops: readonly RoutineStop[], private readonly random: () => number = Math.random) {
    this.hasJobs = stops.some(({ action, item }) => action === "work" || action === "watch" || item);
  }

  get seated(): boolean {
    return this.seatedFrom !== undefined;
  }

  get started(): boolean {
    return this.index >= 0;
  }

  get walking(): boolean {
    return this.index >= 0 && !this.arrived;
  }

  /** Behind a door after a `leave` stop. */
  get hidden(): boolean {
    return this.inside;
  }

  get kneels(): boolean {
    return this.kneeling;
  }

  /** Where a surf session is, or undefined on land. */
  get surfPhase(): SurfPhase | undefined {
    return this.surf?.phase;
  }

  /** Off the sand: paddling, waiting or riding. */
  get offshore(): boolean {
    return this.surf !== undefined && this.surf.phase !== "ready";
  }

  /** Standing at a stop, where turning to look at someone doesn't break a pose. */
  get settled(): boolean {
    return this.arrived && !this.seated && !this.inside && !this.kneeling && !this.surf
      && this.stops[this.index].action !== "work";
  }

  /**
   * Places the character at the first stop for this time of day, so a map
   * opens with everyone already where their schedule puts them. Falls back to
   * walking there from home when that spot is taken.
   */
  start(body: RoutineBody, blocked: BlockedGrid, time: TimeOfDay) {
    this.time = time;
    const index = this.stops.findIndex(({ times }) => runsAt(times, time));
    const stop = this.stops[index];
    if (stop) {
      const goal = stopGoal(stop, blocked);
      const spot = [stop, ...neighbours(stop)].find((tile) => goal(tile)
        && (stop.action === "leave" || body.isFree(tileCenter(tile), false)));
      if (spot) {
        body.place(tileCenter(spot));
        this.index = index;
        this.path = [];
        this.arrive(body);
        if (stop.sign) {
          body.flipSign(stop.sign);
          this.cue = 1;
        }
        return;
      }
    }
    this.advance(body, blocked);
  }

  update(delta: number, body: RoutineBody, blocked: BlockedGrid, time: TimeOfDay) {
    if (this.index < 0) this.start(body, blocked, time);
    else if (time !== this.time) this.reschedule(body, blocked, time);
    if (!this.arrived) {
      this.walk(delta, body, blocked);
      return;
    }
    const guest = this.stops[this.index].afterLeaves;
    if (this.remainingMs > 0 && guest && !body.guestHasLeft(guest)) return;
    this.remainingMs -= delta;
    if (this.surf) this.surfSession(delta, body);
    else if (this.remainingMs <= 0) this.leave(body, blocked);
    else this.act(delta, body);
  }

  /**
   * Reduced motion freezes jobs where they are. Other walkers finish their
   * current path in one jump. Schedule changes wait until motion resumes.
   */
  settle(body: RoutineBody, blocked: BlockedGrid, time: TimeOfDay) {
    if (this.index < 0) this.start(body, blocked, time);
    if (this.surf) {
      // Back on the sand at the water's edge; the session starts over once motion resumes.
      const stop = this.stops[this.index];
      if (this.surf.phase !== "ready") body.wade("land");
      body.place(tileCenter(stop));
      if (stop.facing) body.face(stop.facing);
      this.surf = undefined;
      return;
    }
    if (this.hasJobs || this.arrived) return;
    const destination = this.path.at(-1) ?? body.position;
    if (!body.isFree(destination, false)) return;
    body.place(destination);
    this.path = [];
    this.arrive(body);
  }

  /** Leaves a stop that isn't on the new schedule right away, by walking. */
  private reschedule(body: RoutineBody, blocked: BlockedGrid, time: TimeOfDay) {
    this.time = time;
    if (runsAt(this.stops[this.index].times, time)) return;
    if (this.arrived) this.remainingMs = 0;
    else this.advance(body, blocked);
  }

  private advance(body: RoutineBody, blocked: BlockedGrid) {
    const from = tileOf(body.position);
    for (let attempt = 0; attempt < this.stops.length; attempt++) {
      this.index = (this.index + 1) % this.stops.length;
      const stop = this.stops[this.index];
      if (!runsAt(stop.times, this.time)) continue;
      const path = findPath(blocked, from, stopGoal(stop, blocked));
      if (!path) continue;
      this.path = path.map(tileCenter);
      this.arrived = false;
      this.waitMs = 0;
      body.equip(stop.action === "work" ? undefined : stop.item);
      // Already there, as when a stop is the only one at this time of day: stay put.
      if (this.snap(body)) this.arrive(body);
      return;
    }
    // Nowhere to go: rest here and try again later.
    this.path = [];
    this.arrived = true;
    this.remainingMs = GIVE_UP_MS;
    body.equip();
  }

  /** Drops path points already reached; true once the path is done. */
  private snap(body: RoutineBody): boolean {
    while (this.path.length && near(body.position, this.path[0])) {
      // Snap away float drift so standing spots stay on whole pixels.
      body.place(this.path[0]);
      this.path.shift();
    }
    return this.path.length === 0;
  }

  private walk(delta: number, body: RoutineBody, blocked: BlockedGrid) {
    if (this.snap(body)) {
      this.arrive(body);
      return;
    }
    const target = this.path[0];
    const stop = this.stops[this.index];
    const skate = stop.item === "skateboard";
    const jog = stop.pace === "jog";
    const speed = skate ? SKATE_SPEED : jog ? JOG_SPEED : ROUTINE_SPEED;
    if (body.step(target, speed * delta / 1000, skate ? 0.65 : jog ? JOG_ANIMATION_RATE : 1)) {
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
    body.equip(stop.afterLeaves ? undefined : stop.item);
    if (stop.action === "leave") {
      this.inside = true;
      body.hide();
    } else if (stop.action === "wax" && stop.facing) {
      this.kneeling = true;
      body.kneel(stop.facing);
    } else if (stop.action === "surf" && stop.facing) {
      body.face(stop.facing);
      this.surf = { phase: "ready", ms: SURF_READY_MS };
    } else if ((stop.action === "sit" || stop.action === "watch") && stop.facing) {
      const seat = seatPoint(stop);
      // Someone else took the seat: skip it.
      if (!body.isFree(seat, true)) {
        this.remainingMs = 0;
        return;
      }
      this.seatedFrom = { ...body.position };
      body.sit(seat, stop.facing, stop.action === "watch");
    } else if (stop.facing) {
      body.face(stop.facing);
    }
  }

  private leave(body: RoutineBody, blocked: BlockedGrid) {
    const stop = this.stops[this.index];
    if (stop.action === "watch" && this.seated && this.nextStop() === this.index) {
      this.remainingMs = stop.seconds * 1000;
      return;
    }
    if (this.kneeling) {
      body.rise(body.position);
      this.kneeling = false;
    }
    if (this.seatedFrom) {
      // Wait for whoever is standing at the foot of the seat.
      if (!body.isFree(this.seatedFrom, false)) return;
      body.rise(this.seatedFrom);
      this.seatedFrom = undefined;
    }
    if (this.inside) {
      if (this.nextStop() === this.index) {
        this.remainingMs = stop.seconds * 1000;
        return;
      }
      // Wait for the doorway to clear before stepping out.
      const doorway = tileCenter(stop);
      if (!body.isFree(doorway, false)) return;
      body.show(doorway);
      this.inside = false;
    }
    this.advance(body, blocked);
  }

  /** The next stop on the current schedule, which may be this one again. */
  private nextStop(): number {
    for (let step = 1; step <= this.stops.length; step++) {
      const index = (this.index + step) % this.stops.length;
      if (runsAt(this.stops[index].times, this.time)) return index;
    }
    return this.index;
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
    if (stop.action === "work") {
      body.equip(stop.item);
      body.work();
      if (stop.sign && this.cue === 0 && this.remainingMs <= stop.seconds * 500) {
        body.flipSign(stop.sign);
        this.cue++;
      }
      return;
    }
    if (stop.action === "watch") {
      this.cueMs -= delta;
      if (this.cueMs <= 0) {
        this.cue++;
        this.cueMs = this.cueDelay(stop);
        const facing = stop.facing ?? "down";
        const scan: Dir[] = [facing, "left", facing, "right"];
        body.face(scan[this.cue % scan.length]);
      }
      return;
    }
    if (stop.action === "sit" || stop.action === "wax") {
      body.work();
      return;
    }
    if (stop.action === "leave") return;
    if (stop.action === "surf") {
      // Settled back on the sand after reduced motion: go out again.
      this.surf = { phase: "ready", ms: SURF_READY_MS };
      return;
    }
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
    if (!near(body.position, target) && body.step(target, ROUTINE_SPEED * delta / 2000, 1)) return;
    body.face(facing);
  }

  /**
   * Paddle out to the lineup, wait for a breaking wave, ride it toward the
   * ride tile, paddle back and repeat. Once the stop's time is up, or the schedule moves on,
   * the surfer finishes the ride in progress and paddles in to the sand.
   */
  private surfSession(delta: number, body: RoutineBody) {
    const surf = this.surf;
    if (!surf) return;
    const stop = this.stops[this.index];
    const { lineup, ride } = stop;
    if (!lineup || !ride) {
      this.surf = undefined;
      return;
    }
    const done = this.remainingMs <= 0;
    const paddle = (target: Point) => body.glide(target, PADDLE_SPEED * delta / 1000, PADDLE_ANIMATION_RATE);
    switch (surf.phase) {
      case "ready":
        surf.ms -= delta;
        if (done) {
          this.surf = undefined;
        } else if (surf.ms <= 0) {
          body.wade("paddle");
          surf.phase = "out";
        }
        return;
      case "out":
      case "back":
        if (done) surf.phase = "in";
        else if (paddle(tileCenter(lineup))) this.waitForWave(body, stop);
        return;
      case "wait":
        surf.ms -= delta;
        if (done) {
          surf.phase = "in";
        } else if (surf.ms <= 0 && body.waveAt(tileCenter(lineup))) {
          body.wade("ride");
          surf.phase = "ride";
        }
        return;
      case "ride":
        if (!body.glide(tileCenter(ride), RIDE_SPEED * delta / 1000, 1)) return;
        body.wade("paddle");
        surf.phase = done ? "in" : "back";
        return;
      case "in":
        if (!paddle(tileCenter(stop))) return;
        body.wade("land");
        if (stop.facing) body.face(stop.facing);
        this.surf = undefined;
    }
  }

  private waitForWave(body: RoutineBody, stop: RoutineStop) {
    if (!this.surf || !stop.lineup || !stop.ride) return;
    this.surf.phase = "wait";
    this.surf.ms = SURF_SETTLE_MS;
    // Sit facing along the wave, ready to turn and go.
    body.face(stop.ride.x < stop.lineup.x ? "left" : "right");
  }

  private cueDelay({ action }: RoutineStop) {
    return action === "browse" ? 1_800 + this.random() * 1_800 : 1_200 + this.random() * 1_200;
  }
}
