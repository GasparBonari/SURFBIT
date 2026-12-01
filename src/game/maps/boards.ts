import { BOARDS_SHOPKEEPER_LOOK } from "../art/characters";
import { P } from "../art/palette";
import type { MapDef, TimeOfDay } from "./types";

const jute = { color: P.sandDark, accent: P.sandLight };
const brand = { color: P.signTeal, accent: P.cream };
/** Shoppers come in during the day and head out through the mat at night. */
const OPEN_HOURS: TimeOfDay[] = ["day", "dusk"];
const SHOP_DOOR = { x: 9, y: 13 };

const def: MapDef = {
  key: "boards",
  name: "SURFBIT Boards",
  kind: "interior",
  ambience: "shop",
  ground: [
    "MMMMMMMMMMMMMMMMMMMM",
    "MMMMMMMMMMMMMMMMMMMM",
    "MMMMMMMMMMMMMMMMMMMM",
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
    "....................",
  ],
  objects: [
    { type: "prop", prop: "boardsSign", x: 7, y: 1 },
    { type: "prop", prop: "blindsWindow", x: 2, y: 2 },
    { type: "prop", prop: "surfPoster", x: 15, y: 2, tint: { color: P.coral, accent: P.sun } },
    { type: "prop", prop: "poster", x: 17, y: 1, tint: { color: P.deepBlue, accent: P.cream } },
    { type: "prop", prop: "poster", x: 18, y: 2, tint: { color: P.signTeal, accent: P.parchment } },
    { type: "prop", prop: "vines", x: 1, y: 1 },
    { type: "prop", prop: "vines", x: 17, y: 1 },
    { type: "prop", prop: "pendant", x: 5, y: 1 },
    { type: "prop", prop: "pendant", x: 13, y: 1 },
    { type: "prop", prop: "pendant", x: 18, y: 1 },
    { type: "prop", prop: "clothesRack", x: 1, y: 4 },
    { type: "prop", prop: "foldedShelf", x: 3, y: 4, tint: { color: P.deepBlue, accent: P.cream } },
    { type: "display", prop: "boardDisplay", x: 6, y: 4, productId: "drift-mid-length", tint: { color: P.productTeal, accent: P.parchment } },
    { type: "display", prop: "boardDisplay", x: 7, y: 4, productId: "lazy-days-longboard", tint: { color: P.sun, accent: P.finBrown } },
    { type: "display", prop: "boardDisplay", x: 8, y: 4, productId: "foamie-softboard", tint: { color: P.foamLime, accent: P.deepBlue } },
    { type: "prop", prop: "foldedShelf", x: 9, y: 4, tint: { color: P.cream, accent: P.signTeal } },
    { type: "prop", prop: "counter", x: 12, y: 5 },
    {
      type: "npc", id: "shopkeeper", x: 13, y: 4, look: BOARDS_SHOPKEEPER_LOOK, behavior: "idle", name: "Kai",
      lines: ["Hey, welcome to Boards. What kind of waves are you chasing?", "For the little waves by the point, I’d take a longboard. You can check one out by the back wall."],
    },
    { type: "prop", prop: "shelf", x: 15, y: 4 },
    { type: "prop", prop: "pottedPalm", x: 5, y: 5 },
    { type: "prop", prop: "plant", x: 16, y: 5 },
    { type: "prop", prop: "roundRug", x: 2, y: 6 },
    { type: "prop", prop: "wickerChair", x: 2, y: 5 },
    { type: "prop", prop: "pouf", x: 3, y: 6 },
    { type: "prop", prop: "wallBoardRack", x: 1, y: 8, tint: brand },
    { type: "prop", prop: "wallBoardRack", x: 17, y: 5, tint: { color: P.fishBlue, accent: P.navy } },
    { type: "prop", prop: "wallBoardRack", x: 17, y: 7, tint: { color: P.parchment, accent: P.signTeal } },
    { type: "prop", prop: "shelf", x: 17, y: 9, tint: { color: P.deepBlue, accent: P.cream } },
    { type: "prop", prop: "rug", x: 4, y: 9, tint: jute },
    { type: "prop", prop: "rug", x: 13, y: 9, tint: jute },
    { type: "display", prop: "boardRack", x: 4, y: 8, productId: "sunset-shortboard", tint: { color: P.coral, accent: P.cream } },
    { type: "display", prop: "boardRack", x: 13, y: 8, productId: "pixel-fish", tint: { color: P.fishBlue, accent: P.coral } },
    {
      type: "npc", id: "mina", x: 3, y: 8, behavior: "wander", facing: "right", name: "Mina",
      look: { skin: P.skin2, hair: P.woodDeep, hairStyle: "curly", shirt: P.lilac, shorts: P.navy },
    },
    {
      type: "npc", id: "teo", x: 7, y: 8, behavior: "routine", name: "Teo",
      routine: [
        { x: 7, y: 5, action: "browse", facing: "up", seconds: 8, emote: "heart", times: OPEN_HOURS },
        { x: 15, y: 12, action: "browse", facing: "up", seconds: 6, times: OPEN_HOURS },
        { x: 4, y: 9, action: "browse", facing: "up", seconds: 7, times: OPEN_HOURS },
        { ...SHOP_DOOR, action: "leave", item: "bag", seconds: 30, times: ["night", "dawn"] },
      ],
      look: { skin: P.skin4, hair: P.ink, hairStyle: "short", shirt: P.sky, shorts: P.tealDark },
    },
    { type: "prop", prop: "waveMat", x: 9, y: 10, tint: brand },
    { type: "prop", prop: "pottedPalm", x: 1, y: 11 },
    { type: "prop", prop: "pottedPalm", x: 18, y: 12 },
    { type: "prop", prop: "towelBench", x: 2, y: 12 },
    { type: "prop", prop: "coffeeTable", x: 4, y: 12 },
    { type: "display", prop: "finTable", x: 15, y: 11, productId: "keel-twin-fins", tint: { color: P.sun, accent: P.finBrown } },
    { type: "prop", prop: "crate", x: 17, y: 12 },
    { type: "prop", prop: "ropePosts", x: 6, y: 13 },
    { type: "prop", prop: "ropePosts", x: 12, y: 13 },
    { type: "prop", prop: "hibiscusPot", x: 8, y: 13 },
    { type: "prop", prop: "hibiscusPot", x: 11, y: 13 },
    { type: "prop", prop: "waveMat", x: 9, y: 13, tint: { color: P.woodDark, accent: P.sandLight }, interact: { kind: "exit", target: "town", spawn: "from-boards" } },
  ],
  spawns: { door: { x: 9, y: 12, facing: "up" } },
};

export default def;
