import type Phaser from "phaser";
import { CHAR_H, SEATED_DROP } from "../art/characters";
import { TILE } from "../art/tiles";
import type { MapKey, MapObject } from "../maps/types";
import { npcTextureKey, requireTexture } from "../textures";
import { Character } from "./character";
import { moveWithCollision, type BlockedGrid, type Point } from "./collision";

type NpcDefinition = Extract<MapObject, { type: "npc" }>;

const WANDER_SPEED = 28;
const HOME_RADIUS = 3 * TILE;
const VECTORS = { down: [0, 1], left: [-1, 0], right: [1, 0], up: [0, -1] } as const;
const DIRECTIONS = Object.values(VECTORS);

export class Npc extends Character {
  private readonly home: Point;
  private destination?: Point;
  private pauseMs = 0;

  constructor(scene: Phaser.Scene, map: MapKey, readonly definition: NpcDefinition) {
    const { id, x, y, seat } = definition;
    const home = { x: (x + 0.5) * TILE + (seat?.x ?? 0), y: (y + 0.5) * TILE + (seat?.y ?? 0) };
    super(scene, home.x, home.y, requireTexture(scene, npcTextureKey(map, id)), definition.facing ?? "down");
    this.home = home;
    this.pause(false);
  }

  get headY(): number {
    return this.sprite.y - CHAR_H + (this.definition.seat ? SEATED_DROP : 0);
  }

  turnToward(player: Point) {
    if (this.definition.seat) return;
    this.face(player.x - this.sprite.x, player.y - this.sprite.y);
    this.pause(false);
  }

  update(delta: number, blocked: BlockedGrid, obstacles: readonly Point[], paused: boolean, reduced: boolean) {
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
