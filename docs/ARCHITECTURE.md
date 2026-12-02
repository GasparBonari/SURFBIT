# SURFBIT — Architecture

How the code is organised, how data flows, and the decisions behind it.
Read this before touching `src/game`, `src/state` or `src/commerce`.

## System overview

```
┌──────────────────────────── Browser ─────────────────────────────┐
│                                                                  │
│   Phaser world (src/game)          React UI (src/components)     │
│   ───────────────────────          ─────────────────────────     │
│   maps, player, NPCs,     ──────▶  HUD, prompt pill, product     │
│   collisions, camera,     Zustand  modal, cart drawer, dialog,   │
│   animations, audio       stores   directory, settings, joystick │
│            ▲              (src/state)            │               │
│            └──────── gameEvents / virtualStick ◀─┘               │
│                       (src/game/bridge.ts)                       │
└───────────────────────────────┬──────────────────────────────────┘
                                │ server components / route handlers
┌───────────────────────────────▼──────────────────────────────────┐
│  Next.js server: src/commerce (CommerceProvider)                 │
│  Provider: mock (demo catalog + checkout, see D16).              │
└──────────────────────────────────────────────────────────────────┘
```

Two systems, one seam each:

| Seam | Direction | Mechanism |
|---|---|---|
| Game → UI | world tells React what's happening | Phaser calls `useUI.getState().setPrompt(...)`, `.openProduct(handle)`, `.openDialog(...)`, `.setLocation(...)` |
| UI → Game | React tells the world to do something | `gameEvents.emit("interact")`, `gameEvents.emit("travel", {...})`, `virtualStick.x/y` |
| Game reads UI | pause input while overlays are open | `isOverlayOpen(useUI.getState())`, `useUI.getState().lastClosedAt` |
| App → Commerce | products, checkout | `commerce` from `src/commerce/index.ts` (server only) |

## Folder layout

Status: ✅ exists · 🔲 to be built (see [ROADMAP.md](ROADMAP.md))

```
src/
├── instrumentation.ts          ✅ reports Next.js server request errors
├── instrumentation-client.ts   ✅ listens for browser errors and unhandled rejections
├── app/                         Next.js App Router
│   ├── layout.tsx            ✅ fonts, metadata, global CSS, store hydration, audio and cart drawer
│   ├── PageAnalytics.tsx     ✅ initial and client-side page views
│   ├── StoreAudio.tsx        ✅ client entry for the shared audio lifecycle
│   ├── globals.css           ✅ design tokens + .sb-btn / .sb-panel
│   ├── page.tsx              ✅ world page, catalog hydration, and HUD
│   ├── page.module.css       ✅ fullscreen canvas and fallback layout
│   ├── World.tsx             ✅ App Router client entry for the world
│   ├── shop/                ✅ catalog grouped by store, filter chips and CSS module
│   ├── products/[handle]/    ✅ prerendered product pages, purchase form and Product JSON-LD
│   ├── robots.ts            ✅ crawler rules and sitemap link
│   ├── sitemap.ts           ✅ town, shop and provider-backed product URLs
│   ├── siteUrl.ts           ✅ shared site origin and product paths
│   ├── checkout/             ✅ checkout review + demo confirmation (with CSS module)
│   ├── api/checkout/route.ts ✅ validates POST lines → commerce.createCheckout
│   └── api/telemetry/route.ts ✅ validates browser telemetry and writes structured logs
├── commerce/                    server-side commerce seam
│   ├── types.ts              ✅ Product, Variant, Money, CommerceProvider, STORES
│   ├── format.ts             ✅ formatMoney, priceRange, findVariant, defaultSelection
│   ├── format.test.ts        ✅ money formatting and variant selection tests
│   ├── index.ts              ✅ `commerce` (server-only) — selects provider
│   ├── mock/catalog.ts       ✅ 30 demo products across six shops
│   ├── mock/provider.ts      ✅ validates combined stock + reprices lines, demo checkout
│   ├── mock/provider.test.ts ✅ checkout repricing and combined stock tests
├── state/                       Zustand stores (client)
│   ├── cart.ts               ✅ global cart, persisted (localStorage, skipHydration)
│   ├── cart.test.ts          ✅ cart line merging, stock limits and removal tests
│   ├── settings.ts           ✅ audio, reduced motion, player appearance and town lighting, persisted
│   ├── settings.test.ts      ✅ hydration of legacy settings, saved appearances and town lighting
│   ├── playerAppearance.ts   ✅ appearance options and persisted choice validation
│   ├── surf.ts               ✅ surf session phase, score, result and the persisted best score
│   ├── surf.test.ts          ✅ best score hydration and ride results
│   ├── ui.ts                 ✅ prompt, product modal, dialog, panels, location, and travel readiness
│   └── catalog.ts            ✅ client copy of products, keyed by handle
├── telemetry/                   first-party instrumentation
│   ├── client.ts             ✅ best-effort same-origin event and error reporting
│   └── events.ts             ✅ event types, route labels and error categories
├── game/                        Phaser world — never imported by server code
│   ├── bridge.ts             ✅ world controls and audio events + virtualStick (Phaser-free)
│   ├── art/                     procedural pixel art
│   │   ├── palette.ts        ✅ the palette (mirror of CSS tokens)
│   │   ├── canvas.ts         ✅ makeCanvas, rect, px, ellipse, box, rng, shade
│   │   ├── font.ts           ✅ 3×5 pixel font for in-world signs
│   │   ├── tiles.ts          ✅ tileset generator, TILE_NAMES, LEGEND
│   │   ├── characters.ts     ✅ character spritesheets, including working and carrying items, autoOutline, shadow
│   │   ├── props.ts          ✅ PROPS registry, shared props and interaction marker
│   │   ├── townProps.ts      ✅ town foliage, fixtures, beach props, gull and footprints
│   │   ├── shore.ts          ✅ smooth coastline overlay (wet sand, swash, ripples)
│   │   ├── swells.ts         ✅ swell, breaking lip, whitewater and run-up pixels
│   │   ├── interiorProps.ts  ✅ shop signs, lighting, plants and fixtures
│   │   ├── shopDisplays.ts   ✅ shop racks, shelves, mannequins and display tables
│   │   ├── workshopProps.ts  ✅ Workshop stations, shaping lights, foam dust and displays
│   │   ├── beachClubProps.ts ✅ Beach Club window, lighting, café furnishings and stations
│   │   ├── beachLife.ts      ✅ fire pit, driftwood logs, flames and the waxing board
│   │   ├── surf.ts           ✅ surf session sheets: wave, whitewater, curl, board, hazards, spray, splash
│   │   ├── motifs.ts         ✅ shared surfboard, shirt and wave-mark drawing
│   │   ├── buildingRoofs.ts  ✅ roof silhouettes, thatch and tile patterns
│   │   └── buildings.ts      ✅ shop façades, cottage fronts and signage
│   ├── textures.ts           ✅ per-map atlas loading and registration under stable texture keys
│   ├── textures.test.ts      ✅ shipped atlas coverage and sheet sizes for the configured maps
│   ├── config.ts             ✅ Phaser game config
│   ├── maps/                 ✅ MapDef types, builders, tests, reference town and lazy interiors
│   │                         ✅ Boards, Wear, Gear, Goods, Workshop and Beach Club interiors + catalog and station reachability tests
│   ├── scenes/               ✅ BootScene, MapScene ground, objects and player camera
│   │                         ✅ SurfScene and keys.ts for scene hand-offs
│   ├── systems/              ✅ Player, collision and its unit tests, object placement, ambient animation, interaction
│   │                         ✅ NPC movement, shared character sprites, and conversations.ts for ambient chatter
│   │                         ✅ routine.ts NPC routines and pathfinding.ts tile paths, with tests
│   │                         ✅ emotes.ts emote balloons and reactions.ts glances and passing waves, with tests
│   │                         ✅ daylight.ts and tests for the town lighting cycle
│   │                         ✅ surfRide.ts rules and tests, surfView.ts rendering for the surf session
│   │                         ✅ remarks.ts and tests for what townsfolk say after a ride
│   │                         ✅ swells.ts swell sets and breaks (Phaser-free, with tests) and sea.ts, which draws them
│   ├── audio.ts              ✅ Web Audio ambience, shop music and UI cues
│   └── WorldClient.tsx       ✅ React component that mounts Phaser
└── components/                  React UI
    ├── BrandLogo.tsx          ✅ shared SVG logo for the HUD and storefront
    ├── InteractPrompt.tsx     ✅ prompt pill and touch action button (with CSS module)
    ├── Joystick.tsx           ✅ coarse-pointer movement via virtualStick (with CSS module)
    ├── DialogBox.tsx          ✅ NPC and sign dialog (with CSS module)
    ├── CatalogHydrator.tsx    ✅ loads server products into the client catalog
    ├── ProductModal.tsx       ✅ in-world product details and modal controls (with CSS module)
    ├── ProductArt.tsx         ✅ photos and fallback illustrations (with CSS module)
    ├── ProductPurchase.tsx    ✅ variant selection, quantity, and add-to-cart (with CSS module)
    ├── SurfboardConfigurator.tsx ✅ Workshop design dialog (with CSS module)
    ├── SurfSession.tsx        ✅ surf intro, ride score bar and result dialogs (with CSS module)
    ├── SurfboardPreview.tsx  ✅ live pixel deck and rail preview
    ├── surfboardDesign.ts    ✅ shape, dimension, color and artwork options
    ├── StoreHydrator.tsx      ✅ restores cart and settings after the first client render
    ├── CartDrawer.tsx         ✅ shared cart button, line editing, subtotal, and checkout link (with CSS module)
    ├── Hud.tsx                ✅ world location, cart count, directory, settings, mute, and fullscreen (with CSS module)
    ├── WorldLoadingScreen.tsx ✅ initial beach postcard, loading status, and boot recovery (with CSS module)
    ├── StoreDirectory.tsx     ✅ town shops, travel shortcuts, and storefront links (with CSS module)
    ├── SiteHeader.tsx         ✅ storefront navigation (with CSS module)
    └── SettingsPanel.tsx      ✅ audio, reduced-motion, player appearance and town lighting controls (with CSS module)
```

✅ `vitest.config.mts` at the repo root configures the Node test environment.

✅ `public/brand/` contains the vector wave mark (also the favicon) and wordmark.

✅ `public/assets/loading/sunset.png` is the palette-indexed Beach Town loading
illustration. It loads independently of Phaser and the world atlases.

✅ `public/assets/world/` contains the tileset and one packed atlas per map. The
exporter in `scripts/` reads the generators and map definitions. Run
`npm run art:export` after changing art, building designs, NPC looks or prop
tints.

✅ `scripts/tiled-to-mapdef.ts` converts Tiled maps, with a Node launcher and
Vitest coverage in `scripts/`.

✅ `docs/art-references/` contains the town, Boards, and Wear concept images.
[Visual references](ART_DIRECTION.md#visual-references)

## Key rules of the architecture

1. **Phaser is client-only.** Load it with `await import("phaser")` inside a
   `useEffect` (or `next/dynamic` with `ssr: false` from a Client Component).
   Never import anything from `src/game/**` (except `bridge.ts`) in a Server
   Component or in `src/components/**` at module top level.
2. **React never imports Phaser.** UI talks to the game only via
   `src/game/bridge.ts` and Zustand stores.
3. **The world never knows product data.** Map objects reference a product by
   **handle** (`productId: "pixel-fish"`). Titles, prices, stock, images are
   resolved by React from `useCatalog`. Visual tint for a display (board color)
   lives in the map config, not in the catalog.
4. **Commerce is server-only.** `src/commerce/index.ts` imports `server-only`.
   The client receives products as props from a Server Component and hydrates
   `useCatalog`. Checkout goes through a route handler that **re-prices on the
   server**; client prices are display-only snapshots.
5. **Config over code.** New shops, displays, NPCs and signs are added by
   editing map definitions, not by changing systems.

The home page uses `app/World.tsx` as its client entry. Its `WorldClient`
component renders the loading screen in the initial HTML and leaves a frame
for it to paint before importing Phaser and the game configuration inside an
effect. BootScene loads the shared tileset and town atlas. After the first
`worldReady` and Phaser render, the canvas and HUD become interactive. The
loading screen stays dismissed during shop travel and surf sessions. Each
shop's map and atlas load on its first visit, and the game keeps the registered
sheets for return visits.

## Data flow: buying a board

1. `app/page.tsx` (Server Component) awaits `commerce.listProducts()` and
   renders `<CatalogHydrator products={...} />` + `<WorldClient />` + HUD.
2. Player walks into Boards → `MapScene` restarts with map `boards`.
3. Player faces a `display` object with `productId: "pixel-fish"`; the
   interaction system calls `useUI.getState().setPrompt({ verb: "Inspect", label: "pixel-fish" })`.
   `InteractPrompt` resolves the handle to "Pixel Fish" via `useCatalog`.
4. Player presses **E** → `useUI.getState().openProduct("pixel-fish")`.
   Game input pauses while `isOverlayOpen` is true.
5. `<ProductModal>` renders the product, user picks a variant →
   `useCart.getState().add(product, variant, qty)` (persisted).
6. Checkout: `<CheckoutPage>` POSTs `{ lines: [{variantId, quantity}] }` to
   `/api/checkout` → `commerce.createCheckout(lines)` → redirect URL
   (`/checkout/success`). The demo
   confirmation shows the order number and catalog-priced total. It clears the
   hydrated cart once when the return URL and submitted items match.

## Map format (`src/game/maps`)

Maps are TypeScript modules exporting a `MapDef`. Ground is ASCII (one char
per 16×16 tile, legend in `src/game/art/tiles.ts → LEGEND`); everything else
is a typed object list.

```ts
// src/game/maps/types.ts
import type { Dir, Look } from "../art/characters";
import type { PROPS, Tint } from "../art/props";

export type MapKey = "town" | "boards" | "wear" | "gear" | "goods" | "workshop" | "beach-club";

export interface MapDef {
  key: MapKey;
  name: string;                       // shown in HUD, e.g. "SURFBIT Boards"
  kind: "outdoor" | "interior";
  ambience: "beach" | "shop";
  ground: string[];                   // ASCII rows, all the same length
  objects: MapObject[];
  conversations?: Conversation[];
  spawns: Record<string, Spawn>;      // "default", "from-boards", "door", …
}

export const TIMES_OF_DAY = ["dawn", "day", "dusk", "night"] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];

// times defaults to every time of day
export interface Conversation { times?: TimeOfDay[]; turns: ConversationTurn[] }

// speaker is an NPC ID; a turn has either text or an emote (see art/emotes.ts)
export interface ConversationTurn { speaker: string; text?: string; emote?: EmoteKind }

export interface Spawn { x: number; y: number; facing: Dir }

export interface BuildingStyle {
  roof: "thatch" | "terracotta" | "indigo" | "slate";
  wall: string;
  front?: "surfboards" | "flagship" | "gear" | "shaping" | "apparel" | "cafe" | "cottage";
  shutters?: string;                 // cottage shutter color from the palette
  awnings?: { window: string; door: string };
}

export type Interaction =
  | { kind: "enter"; target: MapKey; spawn: string }   // doors into buildings
  | { kind: "exit"; target: MapKey; spawn: string }    // interior exit mat
  | { kind: "product"; productId: string }             // product handle
  | { kind: "configure-board"; label: string }         // board design station
  | { kind: "surf"; label: string }                    // surf session start
  | { kind: "read"; title: string; text: string[] }    // signs, posters
  | { kind: "talk"; name: string; lines: string[] };   // NPCs

export type MapObject =
  | { type: "building"; id: string; x: number; y: number; w: number; h: number;
      style: BuildingStyle; label: string; door: { x: number; y: number };
      upcomingStoreName?: string; // optional coming-soon entry in the directory
      interact?: Interaction /* omitted for boarded shops and decorative buildings */ }
  | { type: "prop"; prop: keyof typeof PROPS; x: number; y: number;
      tint?: Tint; interact?: Interaction }
  | { type: "display"; prop: (typeof DISPLAY_PROPS)[number];
      x: number; y: number; productId: string; tint: Tint }
  | { type: "npc"; id: string; x: number; y: number; look: Look;
      behavior: "idle" | "wander" | "routine"; facing?: Dir; seat?: { x: number; y: number };
      routine?: RoutineStop[]; name: string; lines?: string[] };

export interface RoutineStop {
  x: number; y: number;                         // stand tile, furniture tile for "sit", tower tile for "watch", doorway for "leave",
                                                // sand at the water's edge for "surf"
  action: "stand" | "browse" | "look-around" | "sit" | "leave" | "wax" | "surf" | "work" | "watch";
  facing?: Dir;                                 // required except for "look-around" and "leave"
  seat?: { x: number; y: number };              // "sit" or "watch", as for seated NPCs
  lineup?: { x: number; y: number };            // "surf" only: water tile where the surfer waits for a wave
  ride?: { x: number; y: number };              // "surf" only: water tile where a ride ends
  seconds: number;
  times?: TimeOfDay[];                          // when the stop is in the loop; all times by default
  pace?: "walk" | "jog";                        // jog doubles the speed of the walk here
  emote?: EmoteKind;                            // shown 0.5 s after arriving, then every 9 s
  item?: CharacterItem;                        // work tool, or a carry item for "stand" and "leave"
  afterLeaves?: string;                         // "work" waits for this NPC to go through a doorway
  sign?: { x: number; y: number; closed: boolean }; // adjacent door placard and the side to show
}
```

The registry includes the town with the deferred game code. Each shop
ships in a separate chunk that loads on entry.
`DISPLAY_PROPS` in the map types is the allowlist shared with the Tiled importer.

```ts
import town from "./town";

export const MAPS: Record<MapKey, () => Promise<MapDef>> = {
  town: () => Promise.resolve(town),
  boards: () => import("./boards").then((module) => module.default),
  wear: () => import("./wear").then((module) => module.default),
  gear: () => import("./gear").then((module) => module.default),
  goods: () => import("./goods").then((module) => module.default),
  workshop: () => import("./workshop").then((module) => module.default),
  "beach-club": () => import("./beachClub").then((module) => module.default),
};
```

`validateMap` checks the rectangular ground grid, tile characters, object
footprints, doors, NPC homes, routines, conversation speakers and spawns. Each
exchange needs at least two speakers from that map, and each NPC can join one
exchange at each time of day, and a routine speaker needs a stop that isn't
`leave` at each of the exchange's times. A routine needs two or more stops, each in bounds, with a positive
duration and a facing (except `look-around` and `leave`), and at least one
stop for every time of day. A `times` list can't be empty. Standing stops must be open tiles
that are not spawns or other NPCs' homes. Sit stops need solid furniture and
a seat offset like seated NPCs. Leave stops must be a building door or a tile
of an `enter` or `exit` prop. Wax stops face left, right or down onto an open
tile for the board. Surf stops, and only surf stops, name a `lineup` and a
`ride` tile; straight paddles between the sand, the lineup and the ride must
cross only water (`~`). Every stop must be reachable from home.
`buildGround` and `buildBlocked` expect valid map data. Autotiling uses adjacent
tiles within the map and picks terrain variants deterministically by cell
coordinates.

Town streets (`:`) and plaza (`#`) use cobblestone variants. Raised planters
(`P`) and retaining walls (`S`) are solid. Stairs (`s`) and the deck (`d`)
are walkable. Stairs directly south of the deck use timber treads. Along the
diagonal shore, north and west foam edges join through inside and outside
corner tiles; corners are drawn diagonally so one-tile steps read as a slope.
Wet sand follows the same shoreline on its south and east edges, with a
diagonal corner tile beside each step.

When every row's water is one run reaching the east edge (the town), the
coast is drawn by the **shore overlay** instead (`art/shore.ts`, shown by
`Ambient`): a smooth line through the bottom-left corner of each row's first
water tile, with a wet-sand band, swash foam, shallows and two broken surf
lines rolling in. It animates in step with the water tiles. Sand under it
stays dry in `buildGround`; collision is still the tile grid.

Neighbour-aware tiles: a planter picks one of 16 rim tiles from which sides
face non-planter ground (`planterTile(mask)`, 1 = north, 2 = east, 4 = south,
8 = west). A retaining wall gets a squared end pillar where it meets anything
other than wall or the map edge. Interior walls (`M`, `G`, `W`) get a skirting
board where the floor (`_`, `o`, `D`) is directly below. A run of doormat tiles
(`D`) draws one mat with a single wave mark across its two halves.

Shop floorboards (`_`) and the Workshop's concrete floor (`o`) use deterministic variants. Interior wood walls
(`M`), sage walls (`G`), cream plaster walls (`W`) and railings (`R`) are solid.
Each two-tile opening (`DD`) is walkable and carries a wave-mat prop with the
exit action.
Use `M`, `G` or `W` for walls and `_` or `o` for floors when adapting a draft map that
used the retired placeholder tiles `V`, `K` or `+`.

### Importing from Tiled

Create a finite orthogonal map with 16 × 16 px tiles. Add
`public/assets/world/tiles.png` as the only tileset, with zero margin and
spacing. Paint a tile layer named `ground` using the terrain tiles listed in
`LEGEND`. Blank cells become solid `X` void. The game generates terrain edges,
autotiles and animation frames from the imported symbols. Choose **CSV** tile
layer format to export numeric tile IDs in the JSON. [Tiled JSON format](https://doc.mapeditor.org/en/stable/reference/json-map-format/)

Add string map properties `key` (a registered `MapKey`), `name` (HUD label),
`kind` (`outdoor` or `interior`) and `ambience` (`beach` or `shop`). Put
objects on top-level object layers with zero offset. Snap points and rectangles
to grid intersections. A point at pixel `(x, y)` anchors the tile `(x/16, y/16)`.
Set each object's class and name, then add a `data` string property containing
the fields below as JSON. Palette fields accept keys from `P` (such as `navy`)
or their exact color values.

| Class | Shape and anchor | Tiled name | `data` fields |
|---|---|---|---|
| `spawn` | Point at the spawn tile | Spawn key such as `default` or `door` | `facing` |
| `building` | Rectangle covering the footprint | Building ID | `style`, `label`, `door` (absolute tile coordinates), optional `upcomingStoreName` and `interact` |
| `prop` | Point at the bottom-left footprint tile | Prop key | Optional `tint` and `interact` |
| `display` | Point at the bottom-left footprint tile | Display prop key | `productId` (catalog handle), `tint` |
| `npc` | Point at the home tile | NPC ID | `look`, `behavior`, `name` (dialog name), optional `facing`, `seat`, `routine` (required for `behavior: "routine"`), and solo `lines` |

For shared dialogue, add a string map property `conversations` containing
JSON, for example `[{"times":["day"],"turns":[{"speaker":"tali","text":"Boards first?"},{"speaker":"rui","text":"See you there."}]}]`.
Routine stops in an NPC's `data` take the same fields as the map types, including
`times`, surf coordinates and job items.

For example, set the `data` property on a `spawn` point named `door` to
`{"facing":"up"}`. Include the spawn keys used by the map's entry points.
Export as JSON (`.tmj` or `.json`) and generate a TypeScript module to review
before placing it in `src/game/maps/`.

```bash
npm run --silent map:import -- path/to/boards.tmj > /tmp/boards.ts
```

The importer runs `validateMap` before emitting the module. After replacing
a registered map, run `npm run art:export` to pack its building textures, NPC
looks and prop tints, then run `npm run check`.

### Coordinates and depth (must be consistent everywhere)

- **Units:** map data is in **tiles** (16 px). Systems work in **pixels**.
- **Prop placement:** `(x, y)` is the **bottom-left tile of the footprint**
  (`PropSpec.foot`, default `ceil(w/16) × 1`). The sprite uses origin
  `(0.5, 1)` placed at the footprint's bottom-center:
  `px = (x + foot.w / 2) * 16`, `py = (y + 1) * 16`.
- **Building placement:** `(x, y)` is the top-left tile of the `w × h` rect.
  `door` uses absolute map coordinates inside that rect. Town doors are on
  the bottom row of the building footprint. The façade follows the configured
  door column. Roof, wall and door details are drawn into one texture
  (`building:<map>:<id>`) so the whole building sorts at its base.
- **Collision:** solid props block every tile of their footprint. Buildings
  block their full `w × h` rect except the door tile. Tiles marked
  `solid: true` in `LEGEND` (water, walls, void) block.
- **Depth (y-sorting):** buildings, dynamic things and standing props use
  `depth = bottom pixel y`. `flat` props (rugs, towels, flowers) use
  `depth = 1`. `wall` props use `depth = 2`. Shore overlay `0.5`, swells `0.6`, footprints `3`,
  gulls `100000`, outdoor lighting `100001`–`100003`, in-world markers and
  NPC emotes `100004`, chatter bubble `100005`.
- **Interaction point:** center of the first tile row below the footprint,
  aligned with its horizontal center. Building signs use their configured
  door tile center. NPC interaction points follow their sprite, half a tile
  south of the feet so customers can talk across counters.
- **Walk-through threshold:** building travel uses the configured door tile.
  Enter and exit props use their footprint. Arrival spawns sit outside these
  areas so the player can move away from the doorway after arriving.

## Player & collision

- Character frames are 16×32 px with the planted foot's outline on the
  bottom row in every pose. Use a bottom-center sprite origin `(0.5, 1)`.
  The 10×6 px hitbox and 14×5 px shadow are anchored to that same point.
- Collision: Move X then Y, test the four hitbox corners
  against the blocked-tile grid and check for overlap with other characters.
  Cancel the axis that collides. Split long moves into substeps to keep
  characters from skipping solids or one another. No Arcade physics.
- Speed 80 px/s walking, ×1.6 with Shift. Diagonal input is normalised.
  On coarse pointers the joystick writes an analogue vector with a radial
  0.15 dead zone to `virtualStick`. It releases movement when the gesture ends,
  an overlay opens, or travel starts.
- Facing = dominant axis of the input vector; animations are 4-directional.
- Player appearance is stored with local settings. Settings draws the still
  preview from the shared character generator. MapScene applies the saved look
  on entry and subscribes to appearance changes until shutdown. Player redraws
  the canvas-backed `player` texture in place so animation frames keep their keys.
- Camera: `startFollow(player, true)`, bounded to the map with `roundPixels: true`.
  Town zoom is `max(2, floor(viewportHeight / 240))`. Interiors use the
  smallest integer zoom of at least 2× that covers both viewport dimensions.
  Both recalculate zoom when the viewport resizes.
- NPCs start at their home tile centers. Wanderers take short walks within
  three tiles of home and pause between legs. Reduced motion or an open
  overlay pauses wandering. NPCs turn toward the player when spoken to, and
  idle NPCs with a configured facing return to it once the dialog closes.
  A wanderer with a configured facing looks one tile ahead of home when it
  pauses. Use this to put shoppers around a display or guests around a table.
- A seated NPC uses `behavior: "idle"`, a fixed `facing`, and a `seat` offset
  in pixels from the center of a furniture tile. Offsets are integers between
  −8 and 8 on each axis. The art exporter draws bent legs and lowers the
  torso in the same frame. The furniture footprint still blocks movement.
- A routine NPC (`behavior: "routine"`) loops through its `routine` stops.
  Its home tile is where validation checks that every stop can be reached. It walks a four-way tile path around solids
  (`systems/pathfinding.ts`) at wander speed. If the player or another NPC
  blocks it for 2.5 s, it heads for its next stop instead. At a stop it holds
  its facing (`stand`), shuffles 6 px along the display and back (`browse`),
  glances to either side and back (`look-around`), or steps from a free side
  of the furniture onto the seat (`sit`). A sitter waits until that side is clear
  before getting up. Routine NPCs that sit also get a seated sheet,
  `npc:<map>:<id>:seated`, and draw one depth unit in front of the furniture.
  An open overlay pauses the routine. Under reduced motion, a walker jumps to
  the end of its current path and then stays still. `systems/routine.ts` holds
  this logic and works without Phaser.
- Day and night schedules: a stop with `times` is only in the loop at those
  times of day (`timeOfDay` in `systems/daylight.ts`). When the time changes,
  an NPC at or walking to a stop that is no longer scheduled gets up if seated
  and walks to its next scheduled stop. Nobody switches by jumping. A `leave` stop walks
  onto a doorway and hides the NPC there: it stops being an obstacle, a Talk
  target, a conversation speaker or a reaction. It stays inside while that stop is the only one
  scheduled, then steps out of the same doorway once it is clear. A stop that
  is the only one at the current time is held without walking. `pace: "jog"`
  walks to that stop at 56 px/s with a faster stride.
- `wax` kneels on the stop tile with the kneeling sheet (`npc:<map>:<id>:kneeling`)
  and lays the look's board flat beside the knees (`npc:<map>:<id>:board`,
  depth 1). The hands rub the board until the stop ends, then the NPC stands
  and picks it up. A seated NPC whose look has a `guitar` strums the same way.
- Town jobs use routine stops. A `work` stop uses the broom, stock, placard
  or cloth sheet (`npc:<map>:<id>:<item>`) on arrival. The work tile stays
  clear of doorways, displays and signs. A placard is decorative and flips
  partway through the stop. On map entry, its frame matches an initial
  placard stop for the current schedule. A wipe stop can wait for a named
  guest to leave. A `watch` stop uses the seat approach to put the guard in
  the tower window. Tray, bag and skateboard sheets appear on the walk to
  a `stand` or `leave` stop. The skater uses normal collision at 64 px/s.
  Reduced motion freezes these routines in place. A job NPC frozen mid-route
  leaves the route passable for the player.
- `surf` walks to the sand at the water's edge, faces the water for 1.2 s,
  then paddles straight out to the `lineup` at 18 px/s on the paddle sheet,
  sits on the board, and bobs as swells pass under it. After at least 1.5 s,
  once a breaking wave reaches the lineup (see Swells below), it stands on
  the ride sheet and rides to the `ride` tile at the peel speed, so it stays
  on the breaking lip, then paddles back. Water sheets hide the shadow. When the stop's time is up or the
  schedule moves on, the surfer finishes the ride in progress and paddles in
  to the sand before walking on. Offshore surfers can't be talked to and
  don't glance. Reduced motion brings a surfer back to the sand at once.
- When a map opens, each routine NPC starts at its first stop for the current
  time of day (seated on a free side of furniture, or already inside for
  `leave`), so returning from a shop at night doesn't replay everyone walking
  home. If that spot is taken, the NPC walks there from home. Under reduced motion, NPCs keep
  their spots when the time changes and follow the new schedule once motion
  resumes or the map reloads.

## Outdoor lighting

MapScene tracks eight minutes of active world time per cycle, starting at
daylight when the world mounts and advancing across scene restarts. Only
outdoor maps render the lighting system. The system layers two palette tints
over the camera, then draws each building's atlas lighting layer and a cached
pixel glow at each prop's `lightSources` sprite coordinates. The art exporter
draws each façade's lighting with the same layout as its daylight sprite.
Interaction markers and speech bubbles render above the lighting layers.
A prop light of kind `fire` adds a wide warm halo and the `fireFlames` strip
(130 ms per frame, still under reduced motion). Both fade in with the other
glows, so the beach fire pit is cold by day and burns after sunset.
The settings store saves Cycle, Day or Night. Cycle uses steady daylight
when reduced motion is active, and fixed Day and Night apply immediately.

`timeOfDay` names the schedule NPCs follow from the same clock: `day` until
the sunset fade starts (0–165 s), `dusk` through the fade to night (165–245 s),
`night` (245–385 s), and `dawn` through the fade back to daylight (385–480 s).
Fixed Day and Night pick `day` and `night`, and Cycle under reduced motion
picks `day`. Shop interiors use the same time of day as the town.

## Swells

`systems/swells.ts` models the sea with no Phaser. Sets of two or three
swells, 6.5 s apart, start every 32 s beyond the map and move shoreward at
8 px/s. Each swell leans against the coast (0.22 px further out per px down
it), so it reaches the 56 px break line first at the top of the coast and the
break peels down it at 36 px/s. Each wave is drawn from one cross-section
whose parts all ease with how far past the break it is (`art/swells.ts`), so
the shoulder, curl and whitewater join up instead of switching at set points.
On the shoulder the crest feathers as it steepens over a face toward the beach,
lit at the top and darkening into the trough, up to 9 px tall near the curl.
Around the break a dark barrel opens at the top of the face while the foam lip
spreads down over it and thickens behind the crest. Further on the barrel
closes, the foam thins and leaves lace behind, and the face shrinks as the
whitewater nears the beach. When the foam reaches the sand it slides 3 px up
the wet sand as a thin, lacy line while the rest fades.
Positions come from the sea clock, so sets keep their timing across shop
visits. Far out, distances use the nearest point of the coastline, which stays
smooth; within a tile and a half of the beach they ease into the shore
overlay's measure, so the whitewater meets the swash where it is drawn.

`systems/sea.ts` paints the swells into a canvas texture over the shore
overlay every 100 ms, covering only pixels within 160 px of the shore. Sea
time starts from the world clock and runs at a quarter speed under reduced
motion. NPCs ask it whether a wave about to break has its face at their
lineup, and how far a swell lifts them. Riding along the break line at the
peel speed keeps them on the face just ahead of the curl. Validation keeps surf lineups and ride tiles within 6 px of
the break line, with the ride further down the coast, so riders always go the
way the break peels.

## World interactions

The interaction system looks for the closest interaction point within 14 px of
a probe 10 px ahead of the player's feet. It publishes the prompt to
`useUI` and shows a marker at the target. Reduced motion keeps the marker
stationary.

E, Space, Enter and the touch button activate Inspect, Talk, Read and Design. Activation
emits `WORLD_INTERACTION` on the Phaser scene with the selected map
`Interaction` as its payload and the live NPC when present. `MapScene` handles
the action and opens the corresponding overlay. Overlays use the shared
UI store and return focus to the canvas when closed. Open overlays pause world
interactions. Button activation resumes 250 ms after an overlay closes.

The Workshop chalkboard uses `{ kind: "configure-board", label: "a surfboard" }`.
The React configurator holds the draft for the lifetime of the world page.
The preview draws the deck and an enlarged rail profile from the selected
dimensions and artwork. Custom designs are previews outside the catalog.

Town NPC conversations live in the map's `conversations` list. When the player
is nearby, Phaser shows one pixel speech bubble above the current speaker
and advances the exchange on the world clock. Reduced motion, open overlays
and travel hide the chatter. Talk on either participant opens the full
exchange from the beginning, with the speaker included on each dialog line.
An NPC with solo `lines` can still open its own dialog when it has no exchange.
A turn with an `emote` instead of `text` shows that emote above the speaker
for 1.6 s with no bubble, and the dialog skips it. Each exchange needs at
least one line of text. An exchange with `times` only plays at those times of
day, and only once every speaker is out and not walking. Talk opens the
speaker's exchange for the current time. If they have none, Talk uses their own
`lines`, or their first exchange if they have no lines.

`Conversations.remark` puts a one-off line in the same bubble, ahead of any
exchange, for 4.5 s. It shows under reduced motion too, and open overlays
pause its timer. For 30 s, Talk on that NPC opens the remark before their
usual dialog.

### Emotes and reactions

`Emotes` draws one balloon per NPC from the shared `emote` strip in the town
atlas (note, ellipsis, exclaim, heart, coffee, wave). Emotes come from routine
stops, emote turns and passing waves. Each lasts 1.6 s. Emotes are drawn at
world scale, so they get the camera's integer zoom (at least 2×) like the sprites. An emote is hidden while its NPC has
the interaction marker or while it would overlap the chatter bubble or marker.
Open overlays freeze emote timers, and reduced motion removes emotes.

`Reactions` works without Phaser and triggers when someone comes into range.
An NPC standing around (idle, a wanderer between walks, or a routine NPC at a
stop that isn't a seat) turns to look at the player who comes within two tiles,
for 1.4 s, then returns to its previous facing. Each NPC waits 6 s before
glancing again. When two NPCs come within 1.75 tiles and at least one is
walking, both wave half the time, and that pair then waits 30 s. Seated,
kneeling and offshore NPCs never glance. Open overlays and reduced motion pause reactions, and talking to an NPC
cancels its glance.

The canvas is in the Tab order with a screen-reader description of the controls.
Tab leaves the canvas for the HUD. Keyboard movement pauses when focus is on
page controls. The HUD and interaction pill announce location and prompt
changes through persistent, polite live regions. A link at the start of the
Tab order opens the catalog directly.

Walking onto a doorway threshold emits `WORLD_INTERACTION` once per crossing.
Player movement stops at the first threshold crossed in a frame. Door actions
and `gameEvents` travel resolve through the same lazy map
registry. The camera fades out, the target map and atlas load, and `MapScene` restarts
at the named spawn and publishes the map name and key to `useUI`. The camera
then fades in. Reduced motion skips both fades. Travel to an unregistered map
leaves the current map active. Movement and prompts pause during travel.

The HUD directory uses `STORES` for the online catalog sections. The town map
publishes its `upcomingStoreName` entries to `useUI`, and the directory uses
`worldReady` to enable travel once the scene can handle it. Choosing **Walk there**
closes the panel and emits a travel request for the shop's `from-<shop>` spawn.

## Surf session

The boards stuck in the beach sand use `{ kind: "surf", label: "the waves" }`.
Activating them opens the React intro (`panel: "surf"`). **Paddle out** emits
`gameEvents.emit("surf", "start")`. MapScene fades out, launches `SurfScene`
with the world clock, and sleeps. Sleeping keeps the player's position, NPCs
and lighting state. `worldReady` stays false while the town sleeps, so the
directory can't start travel, and the joystick follows `useSurf` instead.

`systems/surfRide.ts` holds the rules with no Phaser or React. The curl peels
right at a speed that grows over the ride. Higher on the face is faster.
Pushing right adds speed and pulling left stalls. Past the shoulder the
rider can't outrun the wave. Distance scores double within the pocket gap.
Hazards come from a seeded RNG ahead of the rider. Tokens add points, kelp
slows the board, and rocks or the curl end the ride. The ride removes hazards
as the curl reaches them, before checking for collisions. `systems/surfView.ts`
draws the ride: the shared water tiles, then the wave painted per pixel by
`surfWaveColumn` (`art/surf.ts`) into one canvas texture around the view
every 90 ms, with a 32 px margin each side so the camera can move between
repaints, plus the board's 1.1 s foam trail. It draws the rider from
`surferLook` in five side-on stances (`buildSurfStanceSheet`) and picks the
stance and board tilt from the steering.
Daylight runs with no fixtures, so the town's lighting carries over.

`useSurf` holds the phase (`off`, `riding`, `result`), score, seconds left and
pocket flag for the HUD. It persists only the best score. The ride pauses
while any overlay is open. Esc or **End ride** emits `end`. The result dialog
emits `again` (the scene restarts) or `leave`. On `leave`, SurfScene wakes
MapScene with the updated world clock and stops. MapScene fades in, restores
the location name and re-enables the world. The wake data carries the last
ride's result, and the nearest townsperson on the sand within six tiles
glances at the player and remarks on the score (`systems/remarks.ts`) in the
chatter bubble. Nothing waits for it. Tokens, wipeouts and finishing
play `surf-token`, `wipeout` and the add-to-cart cue.

## Audio

The root layout mounts `StoreAudio`. Its Web Audio context unlocks on the first
user gesture. The world publishes the active map's `ambience` through the bridge
and clears it when the world unmounts. Beach and shop ambience use filtered
noise, and interiors add a looping chiptune. Successful world interactions
and add-to-cart actions emit cues through the same bridge. Mute applies to all
audio, and the music and ambience sliders adjust their levels live.

## Analytics and error tracking

Search the application logs (`npm run start` locally or Vercel Runtime Logs)
for `"scope":"surfbit"`. Each entry is a JSON record. `page_view` records the
initial page and changes to the pathname, with product URLs grouped under
`/products/[handle]`. `product_inspect` records an opened world product modal,
`add_to_cart` records a successful addition from the modal or product page,
and `checkout_start` records a submitted checkout review with items.

`client_error` records uncaught browser errors, unhandled rejections and
handled world loading, travel or checkout failures. `server_error` records
errors that Next.js captures with their route and framework digest when
available. Browser events use a same-origin POST with delivery independent of
the user flow. Logged fields are limited to route labels, catalog handles,
and error categories or digests. The collector drops extra fields, including
any raw URLs, query strings, cookies, cart contents, or exception messages.

## Decisions

Adjustments to the [spec](SPEC.md), made deliberately. Change them here first
if you change your mind.

| # | Decision | Why |
|---|---|---|
| D1 | **Mock commerce provider** behind `CommerceProvider` | The world and UI can be built and tested without a store; any real backend stays a drop-in behind the same interface. |
| D2 | **Procedural art** in `src/game/art` defines the original grid, palette and layout | The generators started as placeholders and became the production art source during Phase A (see D14). |
| D3 | **Maps as TypeScript `MapDef`s** (ASCII ground + typed objects) instead of Tiled JSON for the runtime | Type-checked, diff-able, easy for AI agents to edit. The Tiled importer (step 6.2) emits the same `MapDef` modules offline. |
| D4 | **One `MapScene` class** restarted with a map key, instead of one Phaser class per shop | Each restart builds the destination's own map, objects and camera state. Map data is lazy-loaded. |
| D5 | **Free (8-way) movement with 4-directional animation** | Feels smoother than grid-locked 4-way (Stardew-like). To get strict 4-way, zero the minor axis in `Player`. |
| D6 | **Custom tile-grid collision** instead of Arcade physics | Simpler, deterministic, enough for walking. |
| D7 | **Server re-prices at checkout**; client cart holds display snapshots only | Prevents tampering; any future provider keeps the same flow. |
| D8 | **Currency USD** | Fixed by the mock catalog. |
| D9 | **WebAudio-generated ambience/music** until real audio files exist | No asset dependency; replace with files in `public/audio` later. |
| D10 | **Vanilla CSS + CSS Modules** with tokens in `globals.css` (no Tailwind) | Small, explicit, easy to keep pixel-perfect. |
| D11 | **`docs/art-references/` is the visual target**; layouts in `docs/SCENES.md` | One shared picture of "done" for every agent and artist. Concept art guides composition, palette and density; it isn't traced or used as game assets. |
| D12 | **Characters 16 × 32 px** (chibi, Stardew density) on the 16 px tile grid | The references' characters (cap, backpack, readable face) don't fit in 16 × 24. Feet stay at the bottom, so hitboxes are unchanged. |
| D13 | **Town and interiors follow the reference layouts** (cobblestone town, stone wall + stairs, diagonal shoreline, ~20 × 14 interiors) instead of the earlier grass town and boardwalk | Matches the approved look; see roadmap 1.3b and 2.3. |
| D14 | **Production art = the procedural generators in `src/game/art`, upgraded to final quality** (roadmap A.1, revised at A.3). Rounded cobbles, layered water and foam, full palm fronds, coursed thatch, lit shop interiors and shaded characters, all from the palette in code. Hand-drawn PNGs can still replace any texture key later (ART_DIRECTION.md → Replacing placeholder art). Aim for a **bolder pixel look than the references**: fewer colors, cleaner shapes, less tiny detail. | No budget for a commission. The free pack chosen at A.1 (Coastal Village Lite) turned out flatter than the existing generators (3–4 colors per tile, no cobblestone, Mediterranean houses) and is itself made by scripts, so it was kept only as a reference and nothing from it ships. Generators already sit on the grid and palette, keep texture keys stable, and can be iterated by agents. Any third-party art added later must be CC0 or commercial-use and listed in `assets/LICENSES.md`. |
| D15 | **The town coast is a generated overlay, not foam tiles** | A tile grid can only step the shore one tile at a time, which read as a staircase with mismatched wet-sand bands. A per-pixel distance from a line through the step corners gives the reference's smooth diagonal and parallel surf lines. Collision and the map format stay tile-based; maps whose water doesn't form one east-reaching run fall back to the foam tiles. |
| D16 | **No Shopify: the mock provider is the store** (2026-11-27) | SURFBIT is a portfolio site. A free Shopify development store is always password-protected and takes test orders only, and no public mock commerce API has surf products. The mock catalog keeps every product browsable and the demo checkout open to every visitor. The Phase 5 Shopify provider was removed; it's in git history (step 5.1) if a real store is ever needed. |
| D17 | **Export static production art as a tileset and per-map PNG/JSON atlases** | BootScene registers the town sheets and the shared player and effects under their existing texture keys and frame numbers. Shop travel registers the destination atlas on demand. The tileset PNG follows `TILE_NAMES`. Regenerate it when that list changes so the exported tiles and map indices stay in sync. The shoreline stays generated from the map per D15. |
| D18 | **The town ocean has no ambient surfer sprites** | The owner asked to remove the bobbing riders from the water. Step 7.9 adds one routine NPC who carries a board in from the sand, paddles out, rides and comes back on a schedule. It is part of the town's life, not decoration looping in the water. |
| D19 | **Goods, Workshop and Beach Club open as shops** (owner, 2026-11-27; roadmap Phase B) | Goods is a regular lifestyle shop. The Workshop is exhibit-first: five readable shaping stations and a materials wall, plus a small shop (repair kit, class, blank, board sock, fin plugs); the board configurator stays in Phase 7. SPEC §4 calls the Beach Club a social, informational area, not a traditional shop: it keeps its club content (surf guide, events, brand story, beach kit tips) and also sells surf lessons, board rentals, a season pass and coffee as ordinary catalog products, which gives the portfolio a services and booking case. Briefs: SCENES.md §8–10. |
| D20 | **The surf mini-game is its own Phaser scene in the three-quarter view** (roadmap 7.5) | A side-on wave would break the world's single perspective (ART_DIRECTION.md → Pixel rules). A separate scene keeps ride rules and hazards out of `MapDef` and MapScene. Sleeping the town instead of restarting it returns the player to the same spot. The rider texture is drawn at runtime like the player's, so it always matches the chosen appearance. The best score lives in the browser only. |
| D21 | **Town waves are a simulated swell layer, not looping tiles** (step 7.9 follow-up) | The shore overlay's looping surf lines never left the beach, so town surfers had nothing to catch. Swells computed from the clock, angled to the coast so breaks peel at riding speed, let surfers wait for and ride a visible wave. Painting them per pixel into one canvas texture every 100 ms keeps the drawing tied to the coast's shape without rotating sprites. |
