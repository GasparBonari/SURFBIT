import type Phaser from "phaser";
import { CHAR_H, SEATED_DROP, type Dir } from "../art/characters";
import type { EmoteKind } from "../art/emotes";
import { TILE } from "../art/tiles";
import type { MapKey, MapObject, TimeOfDay } from "../maps/types";
import { npcSeatedTextureKey, npcTextureKey, requireTexture } from "../textures";
import { Character } from "./character";
import { canStandAt, moveWithCollision, type BlockedGrid, type Point } from "./collision";
import type { Reactor } from "./reactions";
import { Routine, type RoutineBody } from "./routine";

type NpcDefinition = Extract<MapObject, { type: "npc" }>;

const WANDER_SPEED = 28;
const HOME_RADIUS = 3 * TILE;
const VECTORS = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] } as const;
const DIRECTIONS = Object.values(VECTORS);
const GLANCE_MS = 1_400;

export class Npc extends Character implements Reactor {
  private readonly home: Point;
  private readonly standingSheet: string;
  private readonly seatedSheet?: string;
  private readonly routine?: Routine;
  private destination?: Point;
  private pauseMs = 0;
  private blocked: BlockedGrid = [];
  private obstacles: readonly Point[] = [];
  private glance?: { target: Point; remainingMs: number; restore: Dir };

  constructor(
    scene: Phaser.Scene,
    map: MapKey,
    readonly definition: NpcDefinition,
    private readonly onEmote: (npc: Npc, kind: EmoteKind) => void = () => undefined,
  ) {
    const { id, x, y, seat, routine } = definition;
    const home = { x: (x + 0.5) * TILE + (seat?.x ?? 0), y: (y + 0.5) * TILE + (seat?.y ?? 0) };
    const standingSheet = requireTexture(scene, npcTextureKey(map, id));
    super(scene, home.x, home.y, standingSheet, definition.facing ?? "down");
    this.home = home;
    this.standingSheet = standingSheet;
    if (routine) {
      this.routine = new Routine(routine);
      if (routine.some(({ action }) => action === "sit")) {
        this.seatedSheet = requireTexture(scene, npcSeatedTextureKey(map, id));
      }
    }
    this.pause(false);
  }

  private get seated(): boolean {
    return Boolean(this.definition.seat) || Boolean(this.routine?.seated);
  }

  get headY(): number {
    return this.sprite.y - CHAR_H + (this.seated ? SEATED_DROP : 0);
  }

  get walking(): boolean {
    return this.routine ? this.routine.walking : this.destination !== undefined;
  }

  /** Out in the map rather than behind a door. */
  get present(): boolean {
    return !this.routine?.hidden;
  }

  /** Standing around rather than walking or seated. */
  get canGlance(): boolean {
    if (this.seated) return false;
    if (this.routine) return this.routine.settled;
    return this.destination === undefined;
  }

  glanceAt(target: Point) {
    if (!this.canGlance) return;
    this.glance = { target, remainingMs: GLANCE_MS, restore: this.glance?.restore ?? this.direction };
  }

  turnToward(player: Point) {
    this.glance = undefined;
    if (this.seated) return;
    this.face(player.x - this.sprite.x, player.y - this.sprite.y);
    this.pause(false);
  }

  update(
    delta: number,
    blocked: BlockedGrid,
    obstacles: readonly Point[],
    { paused, reduced, time }: { paused: boolean; reduced: boolean; time: TimeOfDay },
  ) {
    if (this.routine) {
      this.blocked = blocked;
      this.obstacles = obstacles;
      // The map opens with everyone where the schedule puts them, even behind an overlay.
      if (!this.routine.started) this.routine.start(this.body, blocked, time);
    }
    if (this.glance && !paused) {
      const { target, restore } = this.glance;
      this.glance.remainingMs -= delta;
      if (!reduced && this.glance.remainingMs > 0) {
        this.face(target.x - this.sprite.x, target.y - this.sprite.y);
        this.stand();
        return;
      }
      this.glance = undefined;
      this.facing = restore;
      this.stand();
    }
    if (this.routine) {
      if (paused) this.stand();
      else if (reduced) {
        this.routine.settle(this.body, blocked, time);
        this.stand();
      } else this.routine.update(delta, this.body, blocked, time);
      return;
    }
    if (this.definition.behavior === "idle") {
      const { facing } = this.definition;
      if (!paused && facing && this.direction !== facing) {
        this.facing = facing;
        this.stand();
      }
      return;
    }
    if (paused || reduced) {
      this.stand();
      return;
    }

    const { x, y } = this.sprite;
    if (!this.destination) {
      this.pauseMs -= delta;
      if (this.pauseMs > 0) return;

      const [dx, dy] = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
      const length = TILE * (1 + Math.random());
      const goal = { x: x + dx * length, y: y + dy * length };
      if (Math.hypot(goal.x - this.home.x, goal.y - this.home.y) > HOME_RADIUS) {
        this.pause();
        return;
      }
      this.destination = goal;
      this.face(dx, dy);
    }

    const dx = this.destination.x - x;
    const dy = this.destination.y - y;
    const distance = Math.hypot(dx, dy);
    const scale = Math.min(1, WANDER_SPEED * delta / 1000 / distance);
    const next = moveWithCollision(blocked, this.sprite, dx * scale, dy * scale, obstacles);
    if (next.x === x && next.y === y) {
      this.pause();
      return;
    }

    this.walk(next.x, next.y);
    if (next.x === this.destination.x && next.y === this.destination.y) this.pause();
  }

  private readonly body: RoutineBody = {
    position: this.sprite,
    step: (target, distance, animationRate) => {
      const { x, y } = this.sprite;
      const dx = target.x - x;
      const dy = target.y - y;
      const scale = Math.min(1, distance / Math.hypot(dx, dy));
      const next = moveWithCollision(this.blocked, this.sprite, dx * scale, dy * scale, this.obstacles);
      this.face(dx, dy);
      if (next.x === x && next.y === y) {
        this.stand();
        return false;
      }
      this.walk(next.x, next.y, animationRate);
      return true;
    },
    face: (direction: Dir) => {
      this.facing = direction;
      this.stand();
    },
    isFree: ({ x, y }, seated) => seated
      ? !this.obstacles.some((point) => Math.abs(point.x - x) < TILE / 2 && Math.abs(point.y - y) < TILE / 2)
      : canStandAt(this.blocked, this.obstacles, x, y),
    sit: ({ x, y }, facing) => {
      this.facing = facing;
      if (this.seatedSheet) this.useSheet(this.seatedSheet);
      this.place(x, y);
      // Seat feet share the furniture's depth; sit in front of the backrest.
      this.sprite.setDepth(y + 1);
    },
    rise: ({ x, y }) => {
      this.useSheet(this.standingSheet);
      this.place(x, y);
    },
    place: ({ x, y }) => this.place(x, y),
    hide: () => {
      this.stand();
      this.setVisible(false);
    },
    show: ({ x, y }) => {
      this.place(x, y);
      this.setVisible(true);
    },
    emote: (kind) => this.onEmote(this, kind),
  };

  private pause(lookAtDisplay = true) {
    const facing = this.definition.facing;
    if (lookAtDisplay && facing) {
      const [dx, dy] = VECTORS[facing];
      this.face(this.home.x + dx * TILE - this.sprite.x, this.home.y + dy * TILE - this.sprite.y);
    }
    this.destination = undefined;
    this.pauseMs = 900 + Math.random() * 1300;
    this.stand();
  }
}
