import type Phaser from "phaser";
import { FLAT_BOARD } from "../art/beachLife";
import { CHAR_H, CHAR_W, KNEEL_DROP, SEATED_DROP, type CharacterItem, type Dir } from "../art/characters";
import type { EmoteKind } from "../art/emotes";
import { TILE } from "../art/tiles";
import type { MapKey, MapObject, TimeOfDay } from "../maps/types";
import {
  npcBoardTextureKey, npcItemTextureKey, npcKneelingTextureKey, npcSeatedTextureKey, npcTextureKey, npcWaterTextureKey, requireTexture,
} from "../textures";
import { Character } from "./character";
import { canStandAt, charactersOverlap, moveWithCollision, type BlockedGrid, type Point } from "./collision";
import type { Reactor } from "./reactions";
import { Routine, type RoutineBody, type WaterMode } from "./routine";
import type { Sea } from "./sea";

type NpcDefinition = Extract<MapObject, { type: "npc" }>;

const WANDER_SPEED = 28;
const HOME_RADIUS = 3 * TILE;
const VECTORS = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] } as const;
const DIRECTIONS = Object.values(VECTORS);
const GLANCE_MS = 1_400;
const WAX_ANIMATION_RATE = 0.6;
const STRUM_ANIMATION_RATE = 0.75;
/** How far the head sits below a standing one on each water sheet. */
const WATER_DROP: Record<WaterMode, number> = { land: 0, paddle: 11, ride: -2 };
export class Npc extends Character implements Reactor {
  private readonly home: Point;
  private readonly standingSheet: string;
  private readonly seatedSheet?: string;
  private readonly kneelingSheet?: string;
  private readonly waterSheets?: Record<Exclude<WaterMode, "land">, string>;
  private readonly board?: Phaser.GameObjects.Image;
  private readonly routine?: Routine;
  private readonly itemSheets = new Map<CharacterItem, string>();
  private item?: CharacterItem;
  private drop = 0;
  private lifted = 0;
  private destination?: Point;
  private pauseMs = 0;
  private blocked: BlockedGrid = [];
  private obstacles: readonly Point[] = [];
  private glance?: { target: Point; remainingMs: number; restore: Dir };
  private yielding = false;

  constructor(
    scene: Phaser.Scene,
    map: MapKey,
    readonly definition: NpcDefinition,
    private readonly onEmote: (npc: Npc, kind: EmoteKind) => void = () => undefined,
    private readonly sea?: Sea,
    private readonly jobs?: Pick<RoutineBody, "guestHasLeft" | "flipSign">,
  ) {
    const { id, x, y, seat, routine } = definition;
    const home = { x: (x + 0.5) * TILE + (seat?.x ?? 0), y: (y + 0.5) * TILE + (seat?.y ?? 0) };
    const standingSheet = requireTexture(scene, npcTextureKey(map, id));
    super(scene, home.x, home.y, standingSheet, definition.facing ?? "down");
    this.home = home;
    this.standingSheet = standingSheet;
    if (routine) {
      this.routine = new Routine(routine);
      const actions = new Set(routine.map(({ action }) => action));
      for (const { item } of routine) {
        if (item) this.itemSheets.set(item, requireTexture(scene, npcItemTextureKey(map, id, item)));
      }
      if (actions.has("sit")) this.seatedSheet = requireTexture(scene, npcSeatedTextureKey(map, id));
      if (actions.has("wax")) {
        this.kneelingSheet = requireTexture(scene, npcKneelingTextureKey(map, id));
        this.board = scene.add.image(0, 0, requireTexture(scene, npcBoardTextureKey(map, id)))
          .setOrigin(0.5, 0.5).setDepth(1).setVisible(false);
      }
      if (actions.has("surf")) {
        this.waterSheets = {
          paddle: requireTexture(scene, npcWaterTextureKey(map, id, "paddle")),
          ride: requireTexture(scene, npcWaterTextureKey(map, id, "ride")),
        };
      }
    }
    if (seat) this.drop = SEATED_DROP;
    this.pause(false);
  }

  private get seated(): boolean {
    return Boolean(this.definition.seat) || Boolean(this.routine?.seated);
  }

  /** Seated, kneeling or out on the water: holding a pose that turning would break. */
  private get posed(): boolean {
    return this.seated || Boolean(this.routine?.kneels) || this.offshore;
  }

  get headY(): number {
    return this.sprite.y - CHAR_H + this.drop;
  }

  /** Paddling, waiting or riding out on the water, where nobody can talk to them. */
  get offshore(): boolean {
    return Boolean(this.routine?.offshore);
  }

  get walking(): boolean {
    return this.routine ? this.routine.walking : this.destination !== undefined;
  }

  /** Out in the map rather than behind a door. */
  get present(): boolean {
    return !this.routine?.hidden;
  }

  blocksPlayer(player: Point, reduced: boolean): boolean {
    if (!this.present) return false;
    // Let the player finish passing a frozen worker if motion resumes while they overlap.
    this.yielding = Boolean(reduced && this.routine?.hasJobs && this.walking)
      || (this.yielding && charactersOverlap(player, this.sprite));
    return !this.yielding;
  }

  /** Standing around rather than walking or seated. */
  get canGlance(): boolean {
    if (this.posed) return false;
    if (this.routine) return this.routine.settled;
    return this.destination === undefined;
  }

  glanceAt(target: Point) {
    if (!this.canGlance) return;
    this.glance = { target, remainingMs: GLANCE_MS, restore: this.glance?.restore ?? this.direction };
  }

  turnToward(player: Point) {
    this.glance = undefined;
    if (this.posed) return;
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
      this.bob();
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

  /** Rises and settles as swells pass under a surfer waiting or paddling. */
  private bob() {
    const floating = this.offshore && this.routine?.surfPhase !== "ride";
    const lift = floating && this.sea ? this.sea.lift(this.sprite) : 0;
    if (lift === this.lifted) return;
    this.lifted = lift;
    // Only the drawing moves; the routine keeps the true position.
    this.sprite.setOrigin(0.5, 1 + lift / CHAR_H);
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
    sit: ({ x, y }, facing, watch) => {
      this.facing = facing;
      this.place(x, y);
      if (watch) {
        // Only the part of the guard inside the raised cabin window is visible.
        this.setShadowVisible(false);
        this.sprite.setOrigin(0.5, (CHAR_H - 1) / CHAR_H).setCrop(0, 0, CHAR_W, 13).setDepth(y + TILE / 2 + 1);
        this.stand();
      } else {
        if (this.seatedSheet) this.useSheet(this.seatedSheet);
        this.drop = SEATED_DROP;
        this.sprite.setDepth(y + 1);
      }
    },
    rise: ({ x, y }) => {
      this.useSheet(this.standingSheet);
      this.sprite.setCrop().setOrigin(0.5, 1);
      this.setShadowVisible(true);
      this.drop = 0;
      this.board?.setVisible(false);
      this.place(x, y);
    },
    kneel: (facing) => {
      this.facing = facing;
      if (this.kneelingSheet) this.useSheet(this.kneelingSheet);
      this.drop = KNEEL_DROP;
      const [dx, dy] = VECTORS[facing];
      // The board lies beside the knees with its near end under the hands.
      this.board?.setFlipX(facing === "left").setVisible(true).setPosition(
        Math.round(this.sprite.x + dx * (FLAT_BOARD.w / 2 + 3)),
        Math.round(this.sprite.y - 2 + dy * 4),
      );
    },
    work: () => {
      if (this.routine?.kneels) this.animate(WAX_ANIMATION_RATE);
      else if (this.routine?.seated && this.definition.look.guitar) this.animate(STRUM_ANIMATION_RATE);
      else if (this.item) this.animate(0.5);
    },
    equip: (item) => {
      if (item === this.item) return;
      this.item = item;
      this.useSheet((item && this.itemSheets.get(item)) || this.standingSheet);
    },
    guestHasLeft: (id) => this.jobs?.guestHasLeft(id) ?? true,
    flipSign: (sign) => this.jobs?.flipSign(sign),
    wade: (mode) => {
      this.useSheet(mode === "land" || !this.waterSheets ? this.standingSheet : this.waterSheets[mode]);
      this.setShadowVisible(mode === "land");
      this.drop = WATER_DROP[mode];
    },
    glide: (target, distance, animationRate) => {
      const { x, y } = this.sprite;
      const dx = target.x - x;
      const dy = target.y - y;
      const length = Math.hypot(dx, dy);
      if (length <= distance) {
        this.place(target.x, target.y);
        this.stand();
        return true;
      }
      this.face(dx, dy);
      this.walk(x + dx * distance / length, y + dy * distance / length, animationRate);
      return false;
    },
    // Without a sea to watch, any moment will do.
    waveAt: (point) => this.sea?.breakingAt(point) ?? true,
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
