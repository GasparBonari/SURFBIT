import { WEAR_SHOPKEEPER_LOOK } from "../art/characters";
import { P } from "../art/palette";
import type { MapDef, TimeOfDay } from "./types";

const jute = { color: P.sandDark, accent: P.sandLight };
/** Shoppers come in during the day and head out through the mat at night. */
const OPEN_HOURS: TimeOfDay[] = ["day", "dusk"];
const STOCK_HOURS: TimeOfDay[] = ["dawn", "day"];
const SHOP_DOOR = { x: 9, y: 13 };

const def: MapDef = {
  key: "wear",
  name: "SURFBIT Wear",
  kind: "interior",
  ambience: "shop",
  ground: [
    "MGGGGGGGGGGGGGGGGGGM",
    "MGGGGGGGGGGGGGGGGGGM",
    "MGGGGGGGGGGGGGGGGGGM",
    "M__________________M",
    "M__________________M",
    "M__________________M",
    "M__________________M",
    "M__________________M",
    "M__________________M",
    "M__________________M",
    "M__________________M",
    "M__________________M",
    "M__________________M",
    "MRRRRRRRRDDRRRRRRRRM",
    "XXXXXXXXX__XXXXXXXXX",
  ],
  objects: [
    { type: "prop", prop: "wearSign", x: 7, y: 1 },
    { type: "prop", prop: "sunsetPoster", x: 4, y: 2 },
    { type: "prop", prop: "fittingSign", x: 14, y: 1 },
    { type: "prop", prop: "vines", x: 2, y: 1 },
    { type: "prop", prop: "vines", x: 6, y: 1 },
    { type: "prop", prop: "vines", x: 13, y: 1 },
    { type: "prop", prop: "pendant", x: 2, y: 1 },
    { type: "prop", prop: "pendant", x: 6, y: 1 },
    { type: "prop", prop: "pendant", x: 13, y: 1 },
    { type: "prop", prop: "sideWindow", x: 0, y: 4 },
    { type: "prop", prop: "wallBoardRack", x: 2, y: 4, tint: { color: P.productTeal, accent: P.cream } },
    { type: "prop", prop: "plant", x: 4, y: 4 },
    { type: "prop", prop: "capShelf", x: 5, y: 4 },
    { type: "prop", prop: "counter", x: 8, y: 5 },
    {
      type: "npc", id: "shopkeeper", x: 9, y: 4, look: WEAR_SHOPKEEPER_LOOK, behavior: "idle", name: "Mika",
      lines: ["Welcome to Wear! The tees are on your left, and the swimwear’s by the fitting rooms.", "It gets breezy on the deck at dusk. I always take a hoodie."],
    },
    {
      type: "npc", id: "lina", x: 7, y: 5, behavior: "routine", name: "Lina",
      routine: [
        { x: 7, y: 11, action: "work", item: "stock", facing: "left", seconds: 7, times: STOCK_HOURS },
        { x: 7, y: 5, action: "stand", facing: "down", seconds: 14 },
      ],
      look: { skin: P.skin4, hair: P.ink, hairStyle: "ponytail", shirt: P.coral, shorts: P.navy, apron: P.signTealDark },
    },
    { type: "prop", prop: "plant", x: 11, y: 5 },
    { type: "prop", prop: "wallMirror", x: 13, y: 3 },
    { type: "prop", prop: "fittingRoom", x: 14, y: 4 },
    { type: "prop", prop: "fittingRoom", x: 16, y: 4 },
    { type: "prop", prop: "standingMirror", x: 18, y: 5 },
    { type: "prop", prop: "poster", x: 19, y: 3 },
    { type: "display", prop: "swimRack", x: 17, y: 6, productId: "tide-one-piece", tint: { color: P.productTeal, accent: P.cream } },
    { type: "prop", prop: "roundRug", x: 1, y: 9 },
    { type: "prop", prop: "roundRug", x: 17, y: 9 },
    { type: "display", prop: "shortsMannequin", x: 2, y: 9, productId: "reef-boardshorts", tint: { color: P.coral, accent: P.cream } },
    { type: "display", prop: "mannequin", x: 17, y: 9, productId: "offshore-hoodie", tint: { color: P.deepBlue, accent: P.sun } },
    { type: "prop", prop: "plant", x: 1, y: 9 },
    { type: "prop", prop: "plant", x: 18, y: 9 },
    { type: "prop", prop: "narrowRug", x: 4, y: 9, tint: jute },
    { type: "prop", prop: "waveRug", x: 8, y: 8, tint: { color: P.sandLight, accent: P.signTeal } },
    { type: "prop", prop: "rug", x: 13, y: 9, tint: jute },
    { type: "display", prop: "clothesRack", x: 4, y: 8, productId: "logo-tee", tint: { color: P.cream, accent: P.coral } },
    { type: "display", prop: "hoodieRack", x: 13, y: 8, productId: "offshore-hoodie", tint: { color: P.deepBlue, accent: P.sun } },
    {
      type: "npc", id: "ada", x: 12, y: 8, behavior: "wander", facing: "right", name: "Ada",
      look: { skin: P.skin3, hair: P.ink, hairStyle: "bun", shirt: P.cream, shorts: P.roofIndigoDeep },
    },
    {
      type: "npc", id: "jo", x: 16, y: 8, behavior: "routine", name: "Jo",
      routine: [
        { x: 17, y: 7, action: "browse", facing: "up", seconds: 7, times: OPEN_HOURS },
        { x: 13, y: 4, action: "stand", facing: "up", seconds: 4, emote: "note", times: OPEN_HOURS },
        { x: 13, y: 12, action: "browse", facing: "up", seconds: 7, times: OPEN_HOURS },
        { x: 4, y: 12, action: "browse", facing: "up", seconds: 7, times: OPEN_HOURS },
        { ...SHOP_DOOR, action: "leave", item: "bag", seconds: 30, times: ["night", "dawn"] },
      ],
      look: { skin: P.skin1, hair: P.woodDark, hairStyle: "short", shirt: P.coral, shorts: P.tealDark },
    },
    { type: "display", prop: "teeTable", x: 4, y: 11, productId: "logo-tee", tint: { color: P.cream, accent: P.coral } },
    { type: "prop", prop: "capTable", x: 13, y: 11 },
    { type: "prop", prop: "pottedPalm", x: 2, y: 13 },
    { type: "prop", prop: "pottedPalm", x: 17, y: 13 },
    { type: "prop", prop: "logPost", x: 8, y: 13 },
    { type: "prop", prop: "logPost", x: 11, y: 13 },
    { type: "prop", prop: "waveMat", x: 9, y: 13, interact: { kind: "exit", target: "town", spawn: "from-wear" } },
  ],
  spawns: { door: { x: 9, y: 12, facing: "up" } },
};

export default def;
