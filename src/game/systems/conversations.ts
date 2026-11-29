import type Phaser from "phaser";
import type { DialogLine } from "@/state/ui";
import { drawText, textWidth } from "../art/font";
import { P } from "../art/palette";
import { TILE } from "../art/tiles";
import type { ConversationTurn } from "../maps/types";
import type { Point } from "./collision";
import type { Npc } from "./Npc";

const RANGE = 5 * TILE;
const TURN_MS = 3_200;
const REST_MS = 9_000;
const ROW_LENGTH = 24;
const MAX_ROWS = 3;
const BUBBLE_WIDTH = 104;
const BUBBLE_HEIGHT = 32;
const MAX_BUBBLE_ZOOM = 3;
const BUBBLE_KEY = "npc-chatter";
/** Hats and hair start a pixel below the top of the character frame. */
const HEAD_GAP = 1;
/** Room for the interaction marker when the speaker is the player's target. */
const MARKER_CLEARANCE = 11;

interface Conversation {
  speakers: Npc[];
  turns: { npc: Npc; text: string }[];
}

function bubbleRows(text: string): string[] {
  const words = text.replaceAll("’", "'").match(/\S{1,24}/g) ?? [];
  const rows: string[] = [];
  let row = "";
  for (const word of words) {
    if (row && row.length + word.length + 1 > ROW_LENGTH) {
      rows.push(row);
      if (rows.length === MAX_ROWS) {
        rows[MAX_ROWS - 1] = row.slice(0, ROW_LENGTH - 3).trimEnd() + "...";
        return rows;
      }
      row = "";
    }
    row = row ? `${row} ${word}` : word;
  }
  return [...rows, row];
}

export class Conversations {
  private readonly groups: Conversation[];
  private readonly dialogs = new Map<Npc, DialogLine[]>();
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly bubble: Phaser.GameObjects.Image;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private active?: Conversation;
  private elapsed = 0;
  private displayed?: { turn: Conversation["turns"][number]; tailOffset: number };

  constructor(scene: Phaser.Scene, definitions: ConversationTurn[][], npcs: Npc[]) {
    const byId = new Map(npcs.map((npc) => [npc.definition.id, npc]));
    this.groups = definitions.map((definition) => {
      const turns = definition.map(({ speaker, text }) => {
        const npc = byId.get(speaker);
        if (!npc) throw new Error(`Unknown conversation speaker "${speaker}"`);
        return { npc, text };
      });
      const speakers = [...new Set(turns.map(({ npc }) => npc))];
      const dialog = turns.map(({ npc, text }) => ({ speaker: npc.definition.name, text }));
      for (const npc of speakers) this.dialogs.set(npc, dialog);
      return { speakers, turns };
    });
    const texture = scene.textures.createCanvas(BUBBLE_KEY, BUBBLE_WIDTH, BUBBLE_HEIGHT);
    if (!texture) throw new Error("Could not create the NPC chatter texture");
    this.texture = texture;
    this.camera = scene.cameras.main;
    this.bubble = scene.add.image(0, 0, BUBBLE_KEY).setOrigin(0.5, 1).setDepth(100_005).setVisible(false);
  }

  dialogFor(npc: Npc): readonly DialogLine[] | undefined {
    return this.dialogs.get(npc);
  }

  update(delta: number, player: Point, paused: boolean, target?: Npc) {
    const group = paused ? undefined : this.groups.find(({ speakers }) => speakers.some(({ sprite }) =>
      (sprite.x - player.x) ** 2 + (sprite.y - player.y) ** 2 <= RANGE ** 2,
    ));
    if (this.active !== group) {
      this.active = group;
      this.elapsed = 0;
    }
    if (!group) {
      this.bubble.setVisible(false);
      return;
    }

    const turn = group.turns[Math.floor(this.elapsed / TURN_MS)];
    this.elapsed = (this.elapsed + delta) % (group.turns.length * TURN_MS + REST_MS);
    if (!turn) {
      this.bubble.setVisible(false);
      return;
    }
    const { x } = turn.npc.sprite;
    const view = this.camera.worldView;
    if (x < view.left || x > view.right) {
      this.bubble.setVisible(false);
      return;
    }
    // Cancel camera zoom above 3× so the bubble stays readable without covering the scene.
    const scale = Math.min(1, MAX_BUBBLE_ZOOM / this.camera.zoom);
    const margin = Math.min((BUBBLE_WIDTH / 2 + 2) * scale, view.width / 2);
    const center = Math.round(Math.max(view.left + margin, Math.min(x, view.right - margin)));
    const tailOffset = Math.round((x - center) / scale);
    if (turn !== this.displayed?.turn || tailOffset !== this.displayed.tailOffset) {
      this.drawBubble(turn.text, tailOffset);
      this.displayed = { turn, tailOffset };
    }
    const lift = turn.npc === target ? MARKER_CLEARANCE : -HEAD_GAP;
    this.bubble.setScale(scale).setPosition(center, Math.round(turn.npc.headY - lift)).setVisible(true);
  }

  destroy() {
    this.bubble.destroy();
    this.texture.destroy();
  }

  private drawBubble(text: string, tailOffset: number) {
    const rows = bubbleRows(text);
    const width = Math.max(...rows.map((row) => textWidth(row))) + 8;
    const left = Math.floor((BUBBLE_WIDTH - width) / 2);
    const bottom = BUBBLE_HEIGHT - 4;
    const height = rows.length * 7 + 4;
    const top = bottom - height;
    const tail = Math.max(left + 4, Math.min(BUBBLE_WIDTH / 2 + tailOffset, left + width - 4));
    const ctx = this.texture.getContext();

    ctx.clearRect(0, 0, BUBBLE_WIDTH, BUBBLE_HEIGHT);
    ctx.fillStyle = P.navyDark;
    ctx.fillRect(left, top, width, height);
    ctx.fillRect(tail - 3, bottom, 6, 2);
    ctx.fillRect(tail - 1, bottom + 2, 2, 2);
    ctx.fillStyle = P.cream;
    ctx.fillRect(left + 1, top + 1, width - 2, height - 2);
    ctx.fillRect(tail - 2, bottom - 1, 4, 2);
    rows.forEach((row, index) => drawText(ctx, row, left + 4, top + 3 + index * 7, P.navyDark));
    this.texture.refresh();
  }
}
