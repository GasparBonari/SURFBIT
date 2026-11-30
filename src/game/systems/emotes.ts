import type Phaser from "phaser";
import { EMOTES, type EmoteKind } from "../art/emotes";
import type { Npc } from "./Npc";

export const EMOTE_MS = 1_600;
/** Above outdoor lighting (up to 100 003), sharing the marker's layer; an emote never shows where the marker is. */
const DEPTH = 100_004;
/** Hats and hair start a pixel below the top of the character frame. */
const HEAD_GAP = 1;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export interface EmoteFrame {
  reduced: boolean;
  paused: boolean;
  /** The NPC under the interaction marker. */
  target?: Npc;
  /** Screen elements an emote must never cover. */
  avoid: readonly (Rect | undefined)[];
}

export class Emotes {
  private readonly shown = new Map<Npc, { image: Phaser.GameObjects.Image; remainingMs: number }>();

  constructor(private readonly scene: Phaser.Scene) {}

  show(npc: Npc, kind: EmoteKind, ms = EMOTE_MS) {
    const frame = EMOTES.indexOf(kind);
    const current = this.shown.get(npc);
    const image = current?.image.setFrame(frame)
      ?? this.scene.add.image(0, 0, "emote", frame).setOrigin(0.5, 1).setDepth(DEPTH).setVisible(false);
    this.shown.set(npc, { image, remainingMs: ms });
  }

  update(delta: number, { reduced, paused, target, avoid }: EmoteFrame) {
    for (const [npc, entry] of this.shown) {
      if (!paused) entry.remainingMs -= delta;
      if (reduced || entry.remainingMs <= 0 || !npc.present) {
        entry.image.destroy();
        this.shown.delete(npc);
        continue;
      }
      const { image } = entry;
      image.setPosition(Math.round(npc.sprite.x), Math.round(npc.headY - HEAD_GAP));
      const bounds: Rect = {
        x: image.x - image.width / 2, y: image.y - image.height, width: image.width, height: image.height,
      };
      const covered = npc === target || avoid.some((rect) => rect && overlaps(bounds, rect));
      image.setVisible(!covered);
    }
  }

  destroy() {
    for (const { image } of this.shown.values()) image.destroy();
    this.shown.clear();
  }
}
