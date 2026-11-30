import type Phaser from "phaser";
import type { DialogLine } from "@/state/ui";
import { drawText, textWidth } from "../art/font";
import { P } from "../art/palette";
import { TILE } from "../art/tiles";
import type { EmoteKind } from "../art/emotes";
import type { Conversation as ConversationDef, TimeOfDay } from "../maps/types";
import type { Point } from "./collision";
import type { Emotes, Rect } from "./emotes";
import type { Npc } from "./Npc";
import { runsAt } from "./routine";

const RANGE = 5 * TILE;
const TURN_MS = 3_200;
const EMOTE_TURN_MS = 1_600;
const REST_MS = 9_000;
/** A remark stays up long enough to read, and the speaker repeats it if asked soon after. */
const REMARK_MS = 4_500;
const REMARK_MEMORY_MS = 30_000;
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

interface Turn {
  npc: Npc;
  text?: string;
  emote?: EmoteKind;
  start: number;
  end: number;
}

interface Conversation {
  times?: readonly TimeOfDay[];
  speakers: Npc[];
  turns: Turn[];
  dialog: DialogLine[];
  length: number;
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
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly bubble: Phaser.GameObjects.Image;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private active?: Conversation;
  private elapsed = 0;
  private displayed?: { line: object; tailOffset: number };
  private drawn?: { left: number; top: number; width: number };
  private emoted?: Turn;
  private remarked?: { npc: Npc; text: string; shownMs: number; heardMs: number };

  constructor(scene: Phaser.Scene, definitions: ConversationDef[], npcs: Npc[], private readonly emotes?: Emotes) {
    const byId = new Map(npcs.map((npc) => [npc.definition.id, npc]));
    this.groups = definitions.map(({ times, turns: definition }) => {
      let start = 0;
      const turns = definition.map(({ speaker, text, emote }): Turn => {
        const npc = byId.get(speaker);
        if (!npc) throw new Error(`Unknown conversation speaker "${speaker}"`);
        const end = start + (text ? TURN_MS : EMOTE_TURN_MS);
        const turn = { npc, text, emote, start, end };
        start = end;
        return turn;
      });
      const speakers = [...new Set(turns.map(({ npc }) => npc))];
      // Emote turns only play overhead; the dialog keeps the spoken lines.
      const dialog = turns.flatMap(({ npc, text }) => text ? [{ speaker: npc.definition.name, text }] : []);
      return { times, speakers, turns, dialog, length: start };
    });
    const texture = scene.textures.createCanvas(BUBBLE_KEY, BUBBLE_WIDTH, BUBBLE_HEIGHT);
    if (!texture) throw new Error("Could not create the NPC chatter texture");
    this.texture = texture;
    this.camera = scene.cameras.main;
    this.bubble = scene.add.image(0, 0, BUBBLE_KEY).setOrigin(0.5, 1).setDepth(100_005).setVisible(false);
  }

  joins(npc: Npc): boolean {
    return this.groups.some(({ speakers }) => speakers.includes(npc));
  }

  /**
   * The exchange the NPC has at this time of day. Otherwise their own lines
   * (undefined here), or any exchange of theirs when they have no lines.
   */
  dialogFor(npc: Npc, time: TimeOfDay): readonly DialogLine[] | undefined {
    const groups = this.groups.filter(({ speakers }) => speakers.includes(npc));
    const current = groups.find(({ times }) => runsAt(times, time));
    if (current) return current.dialog;
    return npc.definition.lines?.length ? undefined : groups[0]?.dialog;
  }

  /** A one-off line in the chatter bubble, ahead of any exchange. */
  remark(npc: Npc, text: string) {
    this.remarked = { npc, text, shownMs: REMARK_MS, heardMs: REMARK_MEMORY_MS };
  }

  /** The NPC's latest remark, while it's fresh enough to ask them about. */
  remarkBy(npc: Npc): string | undefined {
    return this.remarked?.npc === npc ? this.remarked.text : undefined;
  }

  /** World bounds of the visible bubble, tail included. */
  get bubbleBounds(): Rect | undefined {
    if (!this.bubble.visible || !this.drawn) return undefined;
    const { x, y, scaleX: scale } = this.bubble;
    const { left, top, width } = this.drawn;
    return {
      x: x + (left - BUBBLE_WIDTH / 2) * scale,
      y: y + (top - BUBBLE_HEIGHT) * scale,
      width: width * scale,
      height: (BUBBLE_HEIGHT - top) * scale,
    };
  }

  /**
   * `paused` holds everything while travel or an overlay is in the way.
   * Reduced motion stops the ambient exchanges but still shows a remark.
   */
  update(
    delta: number,
    player: Point,
    { paused, reduced }: { paused: boolean; reduced: boolean },
    time: TimeOfDay,
    target?: Npc,
  ) {
    const remark = this.remarked;
    if (remark && !paused) {
      remark.shownMs -= delta;
      remark.heardMs -= delta;
      if (remark.heardMs <= 0) this.remarked = undefined;
    }
    if (remark && remark.shownMs > 0 && remark.npc.present) {
      this.active = undefined;
      this.say(remark.npc, remark.text, remark, target);
      return;
    }

    // An exchange plays at its times once every speaker is out and has arrived.
    const group = paused || reduced ? undefined : this.groups.find(({ times, speakers }) => runsAt(times, time)
      && speakers.every((npc) => npc.present && !npc.walking)
      && speakers.some(({ sprite }) => (sprite.x - player.x) ** 2 + (sprite.y - player.y) ** 2 <= RANGE ** 2));
    if (this.active !== group) {
      this.active = group;
      this.elapsed = 0;
      this.emoted = undefined;
    }
    if (!group) {
      this.bubble.setVisible(false);
      return;
    }

    const at = this.elapsed;
    const turn = group.turns.find(({ start, end }) => at >= start && at < end);
    this.elapsed = (this.elapsed + delta) % (group.length + REST_MS);
    if (turn?.emote && turn !== this.emoted) this.emotes?.show(turn.npc, turn.emote, turn.end - at);
    this.emoted = turn;
    if (!turn?.text) {
      this.bubble.setVisible(false);
      return;
    }
    this.say(turn.npc, turn.text, turn, target);
  }

  /** Shows `text` over the speaker, redrawing only when the line or its tail changes. */
  private say(npc: Npc, text: string, line: object, target?: Npc) {
    const { x } = npc.sprite;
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
    if (line !== this.displayed?.line || tailOffset !== this.displayed.tailOffset) {
      this.drawn = this.drawBubble(text, tailOffset);
      this.displayed = { line, tailOffset };
    }
    const lift = npc === target ? MARKER_CLEARANCE : -HEAD_GAP;
    this.bubble.setScale(scale).setPosition(center, Math.round(npc.headY - lift)).setVisible(true);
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
    return { left, top, width };
  }
}
