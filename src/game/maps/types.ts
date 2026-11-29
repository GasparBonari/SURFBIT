import type { Dir, Look } from "../art/characters";
import type { EmoteKind } from "../art/emotes";
import type { PROPS, Tint } from "../art/props";

export type MapKey = "town" | "boards" | "wear" | "gear" | "goods" | "workshop" | "beach-club";

export const DISPLAY_PROPS = [
  "boardDisplay", "boardRack", "finTable", "clothesRack", "hoodieRack", "swimRack", "mannequin",
  "shortsMannequin", "teeTable", "shelf", "pegboard", "wetsuitHanger", "leashHooks", "bagRack", "padTable",
  "capShelf", "shadesStand", "bottleFridge", "packHooks", "towelLadder", "stickerRack",
  "blankRack", "sandingTable", "classBoard",
  "beanShelf", "lessonBoard", "memberBoard",
] as const satisfies readonly (keyof typeof PROPS)[];

export interface MapDef {
  key: MapKey;
  name: string;
  kind: "outdoor" | "interior";
  ambience: "beach" | "shop";
  ground: string[];
  objects: MapObject[];
  conversations?: ConversationTurn[][];
  spawns: Record<string, Spawn>;
}

/** A turn either says a line in the chatter bubble or shows an emote, never both. */
export interface ConversationTurn {
  speaker: string;
  text?: string;
  emote?: EmoteKind;
}

export type RoutineAction = "stand" | "browse" | "look-around" | "sit";

export interface RoutineStop {
  /** The tile to stand on, or the furniture tile for `sit`. */
  x: number;
  y: number;
  action: RoutineAction;
  /** Required except for `look-around`, where it is the direction the glances return to. */
  facing?: Dir;
  /** `sit` only: pixel offset from the furniture tile center to the seated feet. */
  seat?: { x: number; y: number };
  seconds: number;
  /** Shown shortly after arriving, then every few seconds while there. */
  emote?: EmoteKind;
}

export interface Spawn {
  x: number;
  y: number;
  facing: Dir;
}

export interface BuildingStyle {
  roof: "thatch" | "terracotta" | "indigo" | "slate";
  wall: string;
  front?: "surfboards" | "flagship" | "gear" | "shaping" | "apparel" | "cafe" | "cottage";
  shutters?: string;
  awnings?: { window: string; door: string };
}

export type Interaction =
  | { kind: "enter"; target: MapKey; spawn: string }
  | { kind: "exit"; target: MapKey; spawn: string }
  | { kind: "product"; productId: string }
  | { kind: "configure-board"; label: string }
  | { kind: "surf"; label: string }
  | { kind: "read"; title: string; text: string[] }
  | { kind: "talk"; name: string; lines: string[] };

export type MapObject =
  | {
      type: "building";
      id: string;
      x: number;
      y: number;
      w: number;
      h: number;
      style: BuildingStyle;
      label: string;
      upcomingStoreName?: string;
      door: { x: number; y: number };
      interact?: Interaction;
    }
  | {
      type: "prop";
      prop: keyof typeof PROPS;
      x: number;
      y: number;
      tint?: Tint;
      interact?: Interaction;
    }
  | {
      type: "display";
      prop: (typeof DISPLAY_PROPS)[number];
      x: number;
      y: number;
      productId: string;
      tint: Tint;
    }
  | {
      type: "npc";
      id: string;
      x: number;
      y: number;
      look: Look;
      behavior: "idle" | "wander" | "routine";
      facing?: Dir;
      /** Required for `routine`: stops visited in order, looping. */
      routine?: RoutineStop[];
      /** Pixel offset from the tile center to the seated sprite's feet. */
      seat?: { x: number; y: number };
      name: string;
      lines?: string[];
    };
