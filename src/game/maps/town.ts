import { SURFER_LOOK } from "../art/characters";
import { P } from "../art/palette";
import type { MapDef, MapObject, TimeOfDay } from "./types";

type Prop = Extract<MapObject, { type: "prop" }>;

function placeProps(prop: Prop["prop"], tiles: [x: number, y: number][]): Prop[] {
  return tiles.map(([x, y]) => ({ type: "prop", prop, x, y }));
}

const stripedAwnings = { window: P.flagBlue, door: P.terracotta };
const DAYLIGHT: TimeOfDay[] = ["dawn", "day", "dusk"];
const WEST_COTTAGE = { x: 4, y: 5 };
const EAST_COTTAGE = { x: 20, y: 5 };
const GEAR_DOOR = { x: 43, y: 11 };
const CLUB_DOOR = { x: 47, y: 23 };
const BOARDS_PLACARD = { x: 13, y: 11 };
const BOARDS_JOBS = { x: 13, y: 12 };
const BOARDS_OPEN: TimeOfDay[] = ["dawn", "day"];
const BOARDS_CLOSING: TimeOfDay[] = ["dusk", "night"];
const TOWER = { x: 55, y: 32 };
/** The beach bonfire and the driftwood logs around it, lit after sunset. */
const FIRE = { x: 21, y: 35 };
const FIRE_LOGS = { west: { x: 19, y: 35 }, east: { x: 23, y: 35 }, north: { x: 21, y: 33 } };

const def: MapDef = {
  key: "town",
  name: "SURFBIT Beach Town",
  kind: "outdoor",
  ambience: "beach",
  ground: [
    '""::::::""""""""":::::::""""""""""""""""""""""""":::::::::::',
    '""::::::""""""""":::::::""""""""""""""""""""""""":::::::::::',
    '""::::::""""""""":::::::::::::::::::""""""""""""::::::::::::',
    '""::::::""""""""":::::::::::::::::::""""""""""""::::::::::::',
    '"":::::::::::::::::::::::::::::::::::::::::::"""::::::::::::',
    '""::::::::::::::::::::::::::::::::::""":::::::::::::::::::::',
    '""::s:::::::::::::::s:::::::::::::::""":::::::::::::::::::::',
    '""""""::::::::::""""::::::::::::::::""":::::::::::::::::::::',
    '""""""::::::::::""""::::::::::::::::""":::::::::::::::::::::',
    '""""""::::::::::""""::::::::::::::::""":::::::::::::::::::""',
    '""::::::::::::::""""::::::::::::::::""":::::::::::::::::::""',
    '""::::::::::::::::::::::::::::::::::::::::::::::::::::::::""',
    '""::::::::::::::::::::::::::::::::::::::::::::::::::::::::""',
    '"""""::::::::::::::####################:::::::::::::::::::""',
    '"""""::::::::::::::###############PPPP#:::::::::::::::""""""',
    '"""""::::::::::::::###############PPPP#:::::::::::::::""""""',
    '"""""::::::::::::::####################:::::::::::::::""""""',
    '""""":::::::::::::PPPP#################:::::::::::::::::::""',
    '""""":::::::::::::PPPP################PPP:::::::::::::::::""',
    '"""""::::::::::::::###################PPP:::::::::::::::::""',
    '""""PPP::::::::::::###################PPP:::::::::::::::::""',
    '""""PPP::::::::::::##############PPPP#PPP:::::::::::::::::""',
    '"""""::::::::::::::##############PPPP##:::::::::::::::""""""',
    '"""""::::::::::::::####################:::::::::::::::""""""',
    '"""""::::::::::::::####################::ddddddddddddPPP""""',
    '""PPPPPPP::::::PPPPPP::##########PPPPPPP:ddddddddddddPPP""""',
    '""PPPPPPP::::::PPPPPP:PPPPP######PPPPPPP:dddddddddddd:""""""',
    'SSSSSSSSSSSsssSSSSSSSSSSSSSsssssSSSSSSSSSddddddddddddSSSSSSS',
    'SSSSSSSSSSSsssSSSSSSSSSSSSSsssssSSSSSSSSSSSSSSsssSSSSSSSSSSS',
    '............................................................',
    '............................................................',
    '............................................................',
    '............................................................',
    '...........................................................~',
    '........................................................~~~~',
    '.....................................................~~~~~~~',
    '.................................................~~~~~~~~~~~',
    '..............................................~~~~~~~~~~~~~~',
    '..........................................~~~~~~~~~~~~~~~~~~',
    '......................................~~~~~~~~~~~~~~~~~~~~~~',
    '.................................~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '............................~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '.......................~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '...................~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  ],
  objects: [
    {
      type: "building", id: "cottage-west", label: "",
      x: 1, y: 0, w: 7, h: 6, door: { x: 4, y: 5 },
      style: { roof: "terracotta", wall: P.cream, front: "cottage", shutters: P.teal },
    },
    {
      type: "building", id: "cottage-east", label: "",
      x: 17, y: 0, w: 7, h: 6, door: { x: 20, y: 5 },
      style: { roof: "terracotta", wall: P.cream, front: "cottage", shutters: P.coral },
    },
    {
      type: "building", id: "boards", label: "Boards",
      x: 8, y: 5, w: 9, h: 7, door: { x: 12, y: 11 },
      style: { roof: "thatch", wall: P.wood, front: "surfboards" },
      interact: { kind: "enter", target: "boards", spawn: "door" },
    },
    {
      type: "building", id: "goods", label: "SURFBIT",
      x: 24, y: 4, w: 12, h: 8, door: { x: 32, y: 11 },
      style: { roof: "terracotta", wall: P.cream, front: "flagship", awnings: stripedAwnings },
      interact: { kind: "enter", target: "goods", spawn: "door" },
    },
    {
      type: "building", id: "gear", label: "Gear",
      x: 39, y: 5, w: 9, h: 7, door: GEAR_DOOR,
      style: { roof: "thatch", wall: P.wood, front: "gear" },
      interact: { kind: "enter", target: "gear", spawn: "door" },
    },
    {
      type: "building", id: "workshop", label: "Workshop",
      x: 49, y: 2, w: 10, h: 7, door: { x: 54, y: 8 },
      style: { roof: "slate", wall: P.wood, front: "shaping" },
      interact: { kind: "enter", target: "workshop", spawn: "door" },
    },
    {
      type: "building", id: "wear", label: "Wear",
      x: 6, y: 16, w: 9, h: 7, door: { x: 10, y: 22 },
      style: { roof: "indigo", wall: P.wood, front: "apparel", awnings: stripedAwnings },
      interact: { kind: "enter", target: "wear", spawn: "door" },
    },
    {
      type: "building", id: "beach-club", label: "Beach Club",
      x: 41, y: 17, w: 12, h: 7, door: CLUB_DOOR,
      style: { roof: "indigo", wall: P.wood, front: "cafe" },
      interact: { kind: "enter", target: "beach-club", spawn: "door" },
    },
    { type: "prop", prop: "doorPlacard", ...BOARDS_PLACARD },
    { type: "prop", prop: "plazaLogo", x: 25, y: 18 },
    {
      type: "prop", prop: "signpost", x: 32, y: 29,
      interact: {
        kind: "read", title: "Beach Town",
        text: ["Surf ←   Shop →   Beach ↓", "Take the stone stairs between town and the beach."],
      },
    },
    {
      type: "prop", prop: "noticeBoard", x: 16, y: 21,
      interact: {
        kind: "read", title: "Town notice board",
        text: [
          "All six shops are open. Find beach essentials at Goods and see how boards are made at the Workshop.",
          "Head across the deck to the Beach Club for coffee, surf lessons and board rentals.",
        ],
      },
    },
    { type: "prop", prop: "surfRack", x: 6, y: 11 },
    { type: "prop", prop: "surfRack", x: 48, y: 12 },
    { type: "prop", prop: "tower", ...TOWER },
    { type: "prop", prop: "beachFlag", x: 54, y: 26 },
    { type: "prop", prop: "chalkboard", x: 49, y: 26 },
    { type: "prop", prop: "stringLights", x: 42, y: 24 },
    { type: "prop", prop: "stringLights", x: 45, y: 24 },
    { type: "prop", prop: "stringLights", x: 48, y: 24 },
    { type: "prop", prop: "boardsInSand", x: 24, y: 31, interact: { kind: "surf", label: "the waves" } },
    { type: "prop", prop: "volleyballNet", x: 2, y: 38 },
    { type: "prop", prop: "firePit", ...FIRE },
    ...placeProps("driftLog", Object.values(FIRE_LOGS).map(({ x, y }) => [x, y])),
    {
      type: "npc", id: "neri", ...BOARDS_JOBS, behavior: "routine", name: "Neri",
      routine: [
        { ...BOARDS_JOBS, action: "work", item: "placard", sign: { ...BOARDS_PLACARD, closed: false }, facing: "up", seconds: 3, times: BOARDS_OPEN },
        { ...BOARDS_JOBS, action: "work", item: "broom", facing: "down", seconds: 12, times: BOARDS_OPEN },
        { x: 14, y: 12, action: "stand", facing: "down", seconds: 25, times: BOARDS_OPEN },
        { ...BOARDS_JOBS, action: "work", item: "placard", sign: { ...BOARDS_PLACARD, closed: true }, facing: "up", seconds: 3, times: BOARDS_CLOSING },
        { x: 14, y: 12, action: "stand", facing: "down", seconds: 25, times: BOARDS_CLOSING },
      ],
      look: { skin: P.skin3, hair: P.ink, hairStyle: "bun", shirt: P.teal, shorts: P.cream, apron: P.signTealDark },
      lines: ["I’m sweeping the sand away before it gets under the board racks again."],
    },
    {
      type: "npc", id: "mo", x: 54, y: 32, behavior: "routine", name: "Mo",
      routine: [
        { ...TOWER, action: "watch", seat: { x: 5, y: 0 }, facing: "down", seconds: 60, times: DAYLIGHT },
        { ...CLUB_DOOR, action: "leave", seconds: 30, times: ["night"] },
      ],
      look: {
        skin: P.skin2, hair: P.woodDeep, hairStyle: "short", shirt: P.coral, shorts: P.navy,
        hat: { style: "cap", color: P.coral, brim: P.cream },
      },
    },
    {
      type: "npc", id: "ren", x: 21, y: 13, behavior: "routine", name: "Ren",
      routine: [
        { x: 21, y: 13, action: "stand", facing: "right", item: "skateboard", seconds: 2, times: DAYLIGHT },
        { x: 34, y: 13, action: "stand", facing: "left", item: "skateboard", seconds: 2, times: DAYLIGHT },
        { ...EAST_COTTAGE, action: "leave", seconds: 30, times: ["night"] },
      ],
      look: { skin: P.skin2, hair: P.ink, hairStyle: "curly", shirt: P.lilac, shorts: P.navy, shoes: P.cream },
    },
    {
      type: "npc", id: "tali", x: 25, y: 17, behavior: "routine", name: "Tali",
      routine: [
        { x: 25, y: 17, action: "stand", facing: "right", seconds: 30, times: ["day"] },
        { x: 30, y: 39, action: "stand", facing: "down", seconds: 30, times: ["dusk"] },
        { ...WEST_COTTAGE, action: "leave", seconds: 30, times: ["night"] },
        { x: 3, y: 32, action: "stand", facing: "right", seconds: 2, times: ["dawn"], pace: "jog" },
        { x: 44, y: 34, action: "look-around", facing: "down", seconds: 3, times: ["dawn"], pace: "jog" },
      ],
      look: { skin: P.skin3, hair: P.woodDeep, hairStyle: "long", shirt: P.hibiscus, shorts: P.navy, hat: { style: "straw", color: P.thatchLight, brim: P.woodDark } },
    },
    {
      type: "npc", id: "rui", x: 27, y: 17, behavior: "routine", name: "Rui",
      routine: [
        { x: 27, y: 17, action: "stand", facing: "left", seconds: 30, times: ["day"] },
        { x: 31, y: 39, action: "stand", facing: "down", seconds: 30, times: ["dusk"] },
        { ...FIRE_LOGS.east, action: "sit", facing: "left", seat: { x: -2, y: 8 }, seconds: 150, times: ["night"] },
        { ...EAST_COTTAGE, action: "leave", seconds: 30, times: ["dawn"] },
      ],
      look: { skin: P.skin2, hair: P.ink, hairStyle: "short", shirt: P.sun, shorts: P.tealDark, hat: { style: "backwardCap", color: P.deepBlue, brim: P.navy } },
    },
    {
      type: "npc", id: "bea", x: 8, y: 31, behavior: "routine", name: "Bea",
      routine: [
        { x: 27, y: 41, action: "look-around", facing: "right", seconds: 9, emote: "heart", times: ["day", "dusk"] },
        { x: 15, y: 29, action: "sit", facing: "down", seat: { x: 4, y: 8 }, seconds: 12, times: ["day"] },
        { x: 28, y: 12, action: "browse", facing: "up", seconds: 8, times: ["day"] },
        { x: 8, y: 31, action: "stand", facing: "down", seconds: 6, times: ["day"] },
        { ...WEST_COTTAGE, action: "leave", seconds: 30, times: ["night", "dawn"] },
      ],
      look: { skin: P.skin1, hair: P.woodDark, hairStyle: "curly", shirt: P.productTeal, shorts: P.coralDark, hat: { style: "bucket", color: P.cream, brim: P.sandDark } },
      lines: ["Set your towel above the wet sand. The tide comes in quickly here."],
    },
    {
      type: "npc", id: "imani", x: 43, y: 30, behavior: "routine", name: "Imani",
      routine: [
        { x: 43, y: 30, action: "look-around", facing: "down", seconds: 20, times: DAYLIGHT },
        { x: 49, y: 27, action: "stand", facing: "up", seconds: 6, times: ["day"] },
        { x: 47, y: 23, action: "leave", seconds: 30, times: ["night"] },
      ],
      look: { skin: P.skin4, hair: P.ink, hairStyle: "bun", shirt: P.lilac, shorts: P.navyDark },
      lines: [
        "I grab a coffee at the Beach Club before I come down here to watch for sets.",
        "If you want to see how a board gets its shape, follow the street up to the Workshop.",
      ],
    },
    {
      type: "npc", id: "leo", x: 34, y: 33, behavior: "routine", name: "Steve",
      routine: [
        { x: 23, y: 32, action: "stand", facing: "right", seconds: 7, times: ["dawn", "day"] },
        {
          x: 37, y: 39, action: "surf", facing: "down", lineup: { x: 43, y: 42 }, ride: { x: 37, y: 43 },
          seconds: 75, times: ["dawn", "day"],
        },
        { x: 10, y: 12, action: "stand", facing: "up", seconds: 6, times: ["day"] },
        { x: 34, y: 33, action: "look-around", facing: "down", seconds: 6, times: ["day"] },
        { x: 40, y: 38, action: "look-around", facing: "right", seconds: 10, emote: "exclaim", times: ["dusk"] },
        { ...EAST_COTTAGE, action: "leave", seconds: 30, times: ["night"] },
      ],
      look: SURFER_LOOK,
      lines: [
        "Just waxed this one at Boards. The fish shapes go fast on small days.",
        "Grab one of the boards stuck in the sand and paddle out. Stay just ahead of the whitewater.",
      ],
    },
    {
      type: "npc", id: "sol", x: 45, y: 13, behavior: "routine", name: "Sol",
      routine: [
        { x: 45, y: 12, action: "stand", facing: "up", seconds: 6, times: ["day"] },
        { ...GEAR_DOOR, action: "leave", seconds: 8, times: ["day"] },
        { x: 46, y: 13, action: "stand", facing: "down", item: "bag", seconds: 5, times: ["day"] },
        { x: 48, y: 13, action: "browse", facing: "up", seconds: 8, times: ["dawn", "day"] },
        { x: 34, y: 23, action: "sit", facing: "down", seat: { x: 4, y: 8 }, seconds: 12, emote: "note", times: ["day"] },
        { x: 45, y: 36, action: "look-around", facing: "down", seconds: 10, times: ["dawn", "dusk"] },
        { ...FIRE_LOGS.north, action: "sit", facing: "down", seat: { x: 0, y: 8 }, seconds: 150, times: ["night"] },
      ],
      look: { skin: P.skin1, hair: P.sunDark, hairStyle: "ponytail", shirt: P.flagBlue, shorts: P.cream, hat: { style: "cap", color: P.cream, brim: P.navy } },
      lines: ["Gear has fresh wax and leashes. I always forget a leash."],
    },
    {
      type: "npc", id: "nico", x: 13, y: 24, behavior: "routine", name: "Nico",
      routine: [
        { x: 8, y: 23, action: "stand", facing: "up", seconds: 6, times: DAYLIGHT },
        { x: 16, y: 22, action: "stand", facing: "up", seconds: 5, emote: "ellipsis", times: DAYLIGHT },
        { x: 24, y: 24, action: "sit", facing: "down", seat: { x: 0, y: 8 }, seconds: 12, times: DAYLIGHT },
        { x: 19, y: 20, action: "look-around", facing: "down", seconds: 5, times: DAYLIGHT },
        { ...WEST_COTTAGE, action: "leave", seconds: 30, times: ["night"] },
      ],
      look: { skin: P.skin3, hair: P.woodDark, hairStyle: "short", shirt: P.sky, shorts: P.woodDark, backpack: P.teal },
      lines: ["Wear just got new tees in. The fitting rooms are at the back."],
    },
    {
      type: "npc", id: "kai", x: 27, y: 32, behavior: "routine", name: "Kai",
      routine: [
        { x: 27, y: 32, action: "wax", facing: "left", seconds: 24, times: ["dawn", "day"] },
        {
          x: 48, y: 36, action: "surf", facing: "down", lineup: { x: 53, y: 39 }, ride: { x: 46, y: 41 },
          seconds: 60, times: ["dawn", "day"],
        },
        { x: 36, y: 36, action: "look-around", facing: "down", seconds: 8, times: DAYLIGHT },
        { x: 41, y: 12, action: "browse", facing: "up", seconds: 8, times: ["day"] },
        { ...WEST_COTTAGE, action: "leave", seconds: 30, times: ["night"] },
      ],
      look: { skin: P.skin3, hair: P.woodDeep, hairStyle: "long", shirt: P.teal, shorts: P.navyDark, barefoot: true, board: P.coral },
      lines: [
        "Base coat first, then the top coat in little circles. Fresh wax keeps your feet on the board.",
        "Gear sells the wax. Get the warm-water kind for this beach.",
      ],
    },
    {
      type: "npc", id: "noa", x: 4, y: 31, behavior: "routine", name: "Noa",
      routine: [
        { x: 2, y: 29, action: "sit", facing: "down", seat: { x: 4, y: 8 }, seconds: 30, emote: "note", times: ["day"] },
        { x: 5, y: 34, action: "look-around", facing: "down", seconds: 8, times: ["day"] },
        { x: 20, y: 36, action: "look-around", facing: "up", seconds: 20, times: ["dusk"] },
        { ...FIRE_LOGS.west, action: "sit", facing: "right", seat: { x: 2, y: 8 }, seconds: 150, emote: "note", times: ["night"] },
        { ...WEST_COTTAGE, action: "leave", seconds: 30, times: ["dawn"] },
      ],
      look: { skin: P.skin4, hair: P.ink, hairStyle: "curly", shirt: P.coralDark, shorts: P.cream, guitar: P.sun },
      lines: [
        "Once the sun goes down I light the fire on the beach. Bring a friend and pull up a log.",
        "Requests are free. Tips go toward new strings.",
      ],
    },
    ...placeProps("volleyballPost", [[2, 38], [5, 38]]),
    ...placeProps("fence", [[1, 6], [5, 6], [17, 6], [21, 6]]),
    ...placeProps("cafeTable", [[43, 26], [50, 26]]),
    {
      type: "npc", id: "luz", x: 43, y: 26, seat: { x: -2, y: 8 }, behavior: "idle", facing: "right", name: "Luz",
      look: { skin: P.skin3, hair: P.ink, hairStyle: "bun", shirt: P.coral, shorts: P.tealDark },
    },
    {
      type: "npc", id: "ivo", x: 44, y: 26, seat: { x: 3, y: 8 }, behavior: "idle", facing: "left", name: "Ivo",
      look: { skin: P.skin2, hair: P.woodDeep, hairStyle: "short", shirt: P.sky, shorts: P.navy },
    },
    ...placeProps("lamp", [[5, 20], [20, 13], [35, 12], [38, 17], [15, 24], [38, 24], [53, 18]]),
    ...placeProps("bench", [[4, 24], [15, 29], [23, 24], [34, 23], [2, 29]]),
    ...placeProps("trashBin", [[15, 21], [8, 30], [37, 23]]),
    ...placeProps("umbrellaCoral", [[8, 35], [38, 33]]),
    ...placeProps("umbrellaBlue", [[16, 38]]),
    ...placeProps("lounger", [[8, 36], [9, 36], [16, 39], [17, 39], [38, 34], [39, 34]]),
    ...placeProps("towelCoral", [[7, 36], [37, 34]]),
    ...placeProps("towelTeal", [[15, 39], [13, 35]]),
    ...placeProps("rockCluster", [[0, 43], [53, 34]]),
    ...placeProps("rockClusterLow", [[26, 40]]),
    ...placeProps("palm", [
      [9, 3], [15, 3], [29, 2], [38, 4], [45, 3], [59, 7],
      [2, 9], [17, 8], [37, 9], [2, 16], [5, 17], [17, 16],
      [40, 15], [56, 17], [1, 24], [22, 26], [36, 26], [57, 25], [7, 42],
    ]),
    ...placeProps("palmSmall", [
      [11, 3], [26, 2], [36, 3], [47, 3], [57, 1],
      [3, 8], [18, 10], [38, 10], [3, 15], [16, 17], [37, 15],
      [41, 14], [55, 15], [4, 25], [21, 25], [38, 26], [58, 24], [9, 43],
    ]),
    ...placeProps("bush", [
      [0, 3], [10, 2], [16, 2], [25, 2], [32, 1], [40, 2], [46, 4], [58, 9],
      [1, 8], [16, 12], [36, 6], [48, 8], [56, 11], [59, 14],
      [1, 13], [4, 14], [18, 17], [39, 18], [55, 16], [57, 15],
      [2, 21], [33, 21], [54, 24], [56, 24], [58, 25],
      [3, 26], [8, 25], [15, 25], [19, 26], [24, 26], [33, 25], [39, 26],
      [1, 33], [35, 30],
    ]),
    ...placeProps("shrubFan", [
      [13, 2], [28, 1], [43, 2], [4, 9], [20, 8], [38, 8], [53, 10],
      [5, 21], [19, 17], [35, 14], [40, 18], [36, 21], [55, 24],
      [6, 26], [17, 26], [23, 25], [26, 26], [35, 25], [22, 30], [52, 31],
    ]),
    ...placeProps("shrubBroadleaf", [
      [34, 2], [20, 17], [36, 15], [40, 20], [34, 21], [53, 25],
      [2, 25], [5, 25], [18, 25], [22, 25], [35, 26], [37, 25],
    ]),
    ...placeProps("hibiscusBush", [
      [1, 10], [12, 3], [15, 4], [16, 9], [19, 9], [23, 10], [36, 10], [40, 4], [45, 4], [49, 9],
      [2, 17], [21, 18], [34, 14], [37, 14], [36, 22], [39, 20], [53, 22], [56, 18],
      [4, 21], [19, 18], [38, 19],
      [7, 25], [16, 25], [20, 25], [25, 26], [34, 25], [38, 25], [53, 24], [56, 26], [10, 42],
    ]),
    ...placeProps("flowers", [
      [10, 3], [14, 3], [18, 7], [27, 2], [37, 7], [46, 3], [54, 10], [58, 13],
      [3, 9], [2, 14], [4, 20], [19, 18], [20, 18], [35, 15], [39, 19], [57, 16],
      [16, 22], [34, 22], [35, 21], [5, 26], [7, 26], [16, 26], [20, 26], [23, 26], [25, 26],
      [34, 26], [37, 26], [53, 25], [55, 25], [58, 26], [23, 30],
    ]),
  ],
  conversations: [
    {
      times: ["day"],
      turns: [
        { speaker: "tali", text: "Boards first? It's just northwest of the plaza." },
        { speaker: "rui", text: "I'll meet you on the sand by the south stairs." },
        { speaker: "tali", text: "I'll grab a towel at Goods. Look for the red roof." },
        { speaker: "rui", text: "Save me a spot while I check the tide." },
        { speaker: "tali", emote: "wave" },
      ],
    },
    {
      times: ["dusk"],
      turns: [
        { speaker: "rui", text: "Made it down before the sun dropped." },
        { speaker: "tali", text: "Look at the color on the water." },
        { speaker: "rui", text: "Steve says it'll be glassy at first light." },
        { speaker: "tali", text: "Then I'm running the beach at dawn." },
        { speaker: "rui", emote: "heart" },
      ],
    },
    {
      times: DAYLIGHT,
      turns: [
        { speaker: "ivo", emote: "coffee" },
        { speaker: "luz", text: "Coffee tastes better after a surf." },
        { speaker: "ivo", text: "Especially with that view." },
        { speaker: "luz", text: "Dawn patrol again tomorrow?" },
        { speaker: "ivo", text: "Same table afterwards?" },
        { speaker: "luz", emote: "heart" },
      ],
    },
    {
      times: ["night"],
      turns: [
        { speaker: "ivo", emote: "note" },
        { speaker: "luz", text: "The deck is so calm once the lights are on." },
        { speaker: "ivo", text: "You can hear every wave from here." },
        { speaker: "luz", text: "Dawn patrol is early, though." },
        { speaker: "ivo", text: "One more song, then home." },
        { speaker: "luz", emote: "ellipsis" },
      ],
    },
    {
      times: ["night"],
      turns: [
        { speaker: "noa", emote: "note" },
        { speaker: "rui", text: "Play the one about the long left." },
        { speaker: "sol", text: "Again? That's the third time tonight." },
        { speaker: "rui", text: "It's a good wave." },
        { speaker: "noa", text: "Last one, then I'm saving my fingers." },
        { speaker: "sol", emote: "heart" },
      ],
    },
  ],
  spawns: {
    default: { x: 28, y: 20, facing: "down" },
    "from-boards": { x: 12, y: 12, facing: "down" },
    "from-wear": { x: 10, y: 23, facing: "down" },
    "from-gear": { x: 43, y: 12, facing: "down" },
    "from-goods": { x: 32, y: 12, facing: "down" },
    "from-workshop": { x: 54, y: 9, facing: "down" },
    "from-beach-club": { x: 47, y: 24, facing: "down" },
  },
};

export default def;
