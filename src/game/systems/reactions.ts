import type { EmoteKind } from "../art/emotes";
import { TILE } from "../art/tiles";
import type { Point } from "./collision";

export const GLANCE_RANGE = 2 * TILE;
export const GLANCE_COOLDOWN_MS = 6_000;
export const WAVE_RANGE = 1.75 * TILE;
export const WAVE_COOLDOWN_MS = 30_000;
const WAVE_CHANCE = 0.5;

/** What proximity reactions need from an NPC. */
export interface Reactor {
  readonly sprite: Point;
  /** False while behind a door; nobody reacts to or with them. */
  readonly present: boolean;
  readonly walking: boolean;
  readonly canGlance: boolean;
  glanceAt(target: Point): void;
}

function within({ x, y }: Point, other: Point, range: number) {
  return (x - other.x) ** 2 + (y - other.y) ** 2 <= range ** 2;
}

/**
 * Glances when the player walks up to someone standing around, and the odd
 * wave between two NPCs when one walks past the other. Both trigger on
 * coming into range, not on staying there.
 */
export class Reactions<T extends Reactor> {
  private readonly nearPlayer: boolean[];
  private readonly glanceCooldown: number[];
  private readonly nearPair: boolean[];
  private readonly pairCooldown: number[];
  private started = false;

  constructor(
    private readonly npcs: readonly T[],
    private readonly emote: (npc: T, kind: EmoteKind) => void,
    private readonly random: () => number = Math.random,
  ) {
    const count = npcs.length;
    this.nearPlayer = new Array<boolean>(count).fill(false);
    this.glanceCooldown = new Array<number>(count).fill(0);
    this.nearPair = new Array<boolean>(count * count).fill(false);
    this.pairCooldown = new Array<number>(count * count).fill(0);
  }

  update(delta: number, player: Point) {
    const { npcs } = this;
    // Whoever is already close when the scene starts doesn't react to it.
    const react = this.started;
    this.started = true;

    for (const [index, npc] of npcs.entries()) {
      this.glanceCooldown[index] -= delta;
      const close = npc.present && within(npc.sprite, player, GLANCE_RANGE);
      if (react && close && !this.nearPlayer[index] && this.glanceCooldown[index] <= 0 && npc.canGlance) {
        npc.glanceAt(player);
        this.glanceCooldown[index] = GLANCE_COOLDOWN_MS;
      }
      this.nearPlayer[index] = close;
    }

    for (let a = 0; a < npcs.length; a++) {
      for (let b = a + 1; b < npcs.length; b++) {
        const pair = a * npcs.length + b;
        this.pairCooldown[pair] -= delta;
        const close = npcs[a].present && npcs[b].present && within(npcs[a].sprite, npcs[b].sprite, WAVE_RANGE);
        const passing = npcs[a].walking || npcs[b].walking;
        if (react && close && !this.nearPair[pair] && passing && this.pairCooldown[pair] <= 0) {
          this.pairCooldown[pair] = WAVE_COOLDOWN_MS;
          if (this.random() < WAVE_CHANCE) {
            this.emote(npcs[a], "wave");
            this.emote(npcs[b], "wave");
          }
        }
        this.nearPair[pair] = close;
      }
    }
  }
}
