import type { CharacterItem, Dir, Look } from "../art/characters";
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

/** Times of day follow the town lighting cycle; fixed Day or Night lighting holds one of them. */
export const TIMES_OF_DAY = ["dawn", "day", "dusk", "night"] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

export interface MapDef {
  key: MapKey;
  name: string;
  kind: "outdoor" | "interior";
  ambience: "beach" | "shop";
  ground: string[];
  objects: MapObject[];
  conversations?: Conversation[];
  spawns: Record<string, Spawn>;
}

export interface Conversation {
  /** When the exchange plays; every time of day when omitted. */
  times?: TimeOfDay[];
  turns: ConversationTurn[];
}

/** A turn either says a line in the chatter bubble or shows an emote, never both. */
export interface ConversationTurn {
  speaker: string;
  text?: string;
  emote?: EmoteKind;
}

export type RoutineAction = "stand" | "browse" | "look-around" | "sit" | "leave" | "wax" | "surf" | "work" | "watch";

export interface RoutineStop {
  /**
   * The tile to stand on, the furniture tile for `sit`, a doorway tile for
   * `leave`, or the sand at the water's edge where a `surf` session starts and ends.
   */
  x: number;
  y: number;
  action: RoutineAction;
  /**
   * Required except for `look-around` (where glances return to it) and `leave`.
   * `wax` faces the board it lays down on the next tile; `surf` faces the water.
   */
  facing?: Dir;
  /** `sit` or `watch`: pixel offset from the furniture or tower tile center. */
  seat?: { x: number; y: number };
  /** `surf` only: the water tile beyond the break where the surfer waits for a wave. */
  lineup?: { x: number; y: number };
  /** `surf` only: the water tile where a ride from the lineup ends. */
  ride?: { x: number; y: number };
  seconds: number;
  /** When the stop is in the loop; every time of day when omitted. */
  times?: TimeOfDay[];
  /** `jog` doubles the speed of the walk to this stop. */
  pace?: "walk" | "jog";
  /** Shown shortly after arriving, then every few seconds while there. */
  emote?: EmoteKind;
  /** A work tool, or an item to carry on the walk to a standing or doorway stop. */
  item?: CharacterItem;
  /** A work stop can wait for this guest to go through a doorway. */
  afterLeaves?: string;
  /** The door placard this work stop turns, and the face to leave showing. */
  sign?: { x: number; y: number; closed: boolean };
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
