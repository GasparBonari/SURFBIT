# SURFBIT — Roadmap

Ordered, bite-sized steps from the current foundation to the MVP and beyond.
Agents (Codex, Claude) and humans work **top to bottom, one step at a time**.

## How to use this file

1. Pick the **first unchecked step** whose dependencies are done.
2. Read the docs it links to. Build **only** that step.
3. Meet every acceptance criterion, then run `npm run check`.
4. Tick the box (`- [x]`), add a one-line note under **Changelog** at the
   bottom. **Don't commit** — the owner commits. Suggest a message instead:
   `feat(world): 1.4 player movement and collision`.
5. If a step is too big, split it here into `1.4a`, `1.4b` before coding.
   Visual steps (anything that renders) also need a screenshot compared with
   the matching image in `docs/art-references/`, with the main differences
   listed in your summary.
6. If you must deviate from the spec or architecture, record it in
   [ARCHITECTURE.md → Decisions](ARCHITECTURE.md#decisions) as part of the same change.

Legend: **Files** = files to create/edit · **Accept** = done when all true.

---

## Phase 0 — Foundation ✅

- [x] **0.1 Scaffold** — Next.js 16 (App Router, TS, ESLint), Phaser 3.90,
  Zustand 5, `server-only`. Scripts: `dev`, `build`, `lint`, `typecheck`, `check`.
- [x] **0.2 Design tokens** — `src/app/globals.css` (`--sb-*`, `.sb-btn`,
  `.sb-panel`), fonts (Press Start 2P + Inter) in `layout.tsx`, palette
  placeholder page.
- [x] **0.3 Commerce seam** — `src/commerce/types.ts`, `format.ts`,
  `mock/catalog.ts` (15 products), `mock/provider.ts`, `index.ts`.
- [x] **0.4 State stores** — `src/state/{cart,settings,ui,catalog}.ts`.
- [x] **0.5 Art foundation** — `src/game/art/{palette,canvas,font,tiles,characters,props}.ts`,
  `src/game/bridge.ts`.
- [x] **0.6 Docs & rules** — `AGENTS.md`, `CLAUDE.md`, `docs/*`.

---

## Phase 1 — World engine core

Goal: walk a character around an animated beach town with collisions.

- [x] **1.1 Tests setup**
  - Files: `package.json`, `package-lock.json`, `vitest.config.mts`,
    `src/commerce/format.test.ts`, `src/state/cart.test.ts`
  - Do: use Vitest 4 for compatibility with `@types/node` 20. Add the
    `"test": "vitest run"` script and run it in `check`. Test `formatMoney`,
    `findVariant`, `defaultSelection`, cart `add` (merging and clamping to stock),
    and removal via `setQuantity(0)`.
  - Accept: `npm test` passes; `npm run check` runs tests.

- [x] **1.2 Map types, builder and the town map**
  - Files: `src/game/maps/types.ts`, `src/game/maps/build.ts`, `src/game/maps/town.ts`, `src/game/maps/index.ts`, `src/game/maps/build.test.ts`
  - Do:
    - Create `MapDef`, `MapObject`, `Interaction`, `Spawn`, `MapKey` exactly as in [ARCHITECTURE.md → Map format](ARCHITECTURE.md#map-format-srcgamemaps).
    - `build.ts`: pure functions (no Phaser) —
      `buildGround(def)` → `number[][]` tile indices (random variant per cell via seeded hash of x,y; `#` plaza alternates checker; sand directly above water → `sandWet`; grass directly above non-grass → `grassEdge`; water directly below a non-water tile → `foam0`);
      `buildBlocked(def)` → `boolean[][]` (solid legend tiles + solid prop footprints + building rects minus door tile);
      `validateMap(def)` throws if rows differ in length, unknown chars, objects out of bounds, or spawns on blocked tiles.
    - `town.ts`: ~60×44 tiles. North→south: grass town with buildings, central plaza (`#`) with the `statue`, paths (`:`), a full-width boardwalk (`=`), beach (`.`), ocean (`~`) along the bottom ~9 rows, a short pier (`|`) into the water. Buildings: **Boards, Wear, Gear** (enterable), **Goods, Workshop, Beach Club** (no `interact` = "coming soon"). Decorate with palms, bushes, flowers, benches, lamps, umbrellas, towels, surf rack, lifeguard tower, flags, a welcome `sign`. Border the map with palms/bushes so edges feel natural. Spawns: `default` (plaza), `from-boards`, `from-wear`, `from-gear` (one tile below each door, facing down).
    - `index.ts`: lazy `MAPS` loaders.
  - Accept: unit tests cover `buildGround` autotiling, `buildBlocked`, and `validateMap` passing on `town`.

- [x] **1.3 Mount Phaser in Next.js**
  - Files: `src/game/config.ts`, `src/game/WorldClient.tsx`, `src/game/scenes/bootScene.ts`, `src/game/scenes/mapScene.ts` (stub), `src/game/textures.ts`, `src/app/World.tsx`, `src/app/page.tsx`, `src/app/page.module.css`
  - Do:
    - `WorldClient.tsx` (`"use client"`): full-viewport `<div>`; in `useEffect`, `const Phaser = await import("phaser")`, create the game, destroy it on unmount (guard against React strict-mode double mount).
    - Config: `type: AUTO`, `pixelArt: true`, `roundPixels: true`, `backgroundColor: P.water`, `scale.mode: RESIZE`, no physics.
    - `textures.ts`: `registerTextures(scene)` adds the tileset (`buildTileset`), player sheet (`buildCharacterSheet(PLAYER_LOOK)`), shadow, every `PROPS` entry (frames added with `texture.add(i, 0, x, 0, w, h)`), gull/wave/footprint/marker. Export `ensureTinted(scene, propKey, tint)` that lazily generates `"${prop}:${color}:${accent}"`.
    - `BootScene` calls `registerTextures`, then starts `MapScene` with `{ map: "town", spawn: "default" }`.
    - `MapScene` stub: loads the `MapDef` and renders the ground at 2× zoom with `this.make.tilemap({ data, tileWidth: 16, tileHeight: 16 })` + `addTilesetImage`.
    - `page.tsx`: render `<WorldClient />` through the App Router client entry in `World.tsx`. Include a `<noscript>` fallback with a link to `/shop`, which is implemented in step 3.4.
  - Accept: `npm run dev` shows the town ground, crisp at integer zoom, no console errors, no SSR errors, `npm run build` passes.

- [x] **1.3b Town layout to match the reference**
  - Files: `src/game/art/tiles.ts`, `src/game/maps/town.ts`, `src/game/maps/types.ts`, `src/game/maps/build.ts`, `src/game/maps/build.test.ts`, `src/game/art/props.ts`
  - Do: rework the town to [SCENES.md → Beach town](SCENES.md#1-beach-town-town) (reference: `docs/art-references/beach-town.webp`).
    - Legend/tiles: `:` becomes cobblestone street, `#` plaza pavers (both in `stone*`/`grout`). Add `P` raised planter (solid), `S` stone retaining wall (solid), `s` stone stairs, `d` wooden deck. Drop the full-width boardwalk and the pier.
    - Ground: cobblestone town, planted beds instead of open lawn, stone wall with 2 stair openings plus deck stairs, beach below, **diagonal shoreline** in the bottom-right (stair-stepped, with foam corner tiles).
    - Objects: building positions, sizes and roof materials from the SCENES.md table (`goods` is the 12 × 8 terracotta flagship; `beach-club` gets a deck); signpost, notice board, planters, plaza logo inlay, loungers, volleyball net, rock clusters, trash bins. Add any missing `PROPS` as simple placeholders.
    - Extend `BuildingStyle` if needed (e.g. `roof: "thatch" | "terracotta" | "indigo" | "slate"`, `awnings`) and update ARCHITECTURE.md.
  - Accept: `validateMap` passes and tests cover the new legend and foam corners. Compare a screenshot of the terrain and configured shop footprints and props with `beach-town.webp` to verify the composition. Step 1.5 adds the in-game façades and prop layer.

- [x] **1.3c Characters at 16 × 32**
  - Files: `src/game/art/characters.ts`, `src/game/textures.ts`, ARCHITECTURE.md (hitbox notes)
  - Do: `CHAR_H = 32`, chibi proportions per ART_DIRECTION.md. Support caps (forward/backward), straw and bucket hats, a backpack, beards, curly hair and ponytails in `Look`. `PLAYER_LOOK` = the player in [SCENES.md → Characters](SCENES.md#5-characters). Export the three shopkeeper looks.
  - Accept: sheet is 48 × 128; all 4 directions × 3 frames read clearly at 3× zoom; feet stay on the bottom row so the hitbox and shadow need no changes.

- [x] **1.4 Player movement, collision, camera**
  - Files: `src/game/systems/Player.ts`, `src/game/systems/collision.ts`, `src/game/systems/collision.test.ts`, `src/game/scenes/mapScene.ts`
  - Do: implement per [ARCHITECTURE.md → Player & collision](ARCHITECTURE.md#player--collision). Keys: WASD + arrows, Shift to run; register keys with `enableCapture = false` so form inputs keep working. Read `virtualStick` too. Walk animations at 8 fps; idle = stand frame of last facing. Shadow sprite follows the feet. Camera follows with integer zoom, recomputed on resize. Pause movement (and `resetKeys()`) while `isOverlayOpen(useUI.getState())`.
  - Accept: smooth movement; cannot walk through water, buildings or solid props; slides along walls; camera clamped to map; collision helper unit-tested.

- [x] **1.5 Buildings and props with y-sorting**
  - Files: `src/game/art/buildings.ts`, `src/game/systems/objects.ts`, `src/game/scenes/mapScene.ts`
  - Do: `buildBuilding(w, h, style, label)` → canvas: roof ≈ top 45% in the building's roof material (thatch, terracotta gable, indigo tiles, slate), plank walls, centered door, windows, a **navy sign board with the wave mark** and the label in cream; per-shop signature details from the [SCENES.md buildings table](SCENES.md#buildings) (awnings, boards leaning outside, window displays, open garage, deck). "Coming soon" buildings get boards across the door + a `SOON` tag. Use selective outlines (ART_DIRECTION.md). Spawn all objects per the coordinate/depth rules in ARCHITECTURE.md.
  - Accept: player passes behind palms/buildings when north of their base and in front when south; flat props are always under the player; each shop is recognisable from its silhouette and sign, as in `beach-town.webp`.

- [x] **1.6 Environmental animation**
  - Files: `src/game/systems/{ambient,objects}.ts`, `src/game/scenes/mapScene.ts`,
    `src/game/art/props.ts`, `src/game/textures.ts`, `src/state/settings.ts` (read only)
  - Do: water/foam tile frame cycling (300 ms); palm sway frames (randomised phase); flags; gulls crossing the sky; wave foam arcs travelling toward the shore and fading; temporary footprints when walking on sand. All respect `prefersReducedMotion()` per ART_DIRECTION.md.
  - Accept: the town feels alive while idle; with reduced motion on, only water (slowed) and walking animate.

---

## Phase 2 — Interaction & interiors

- [x] **2.1 Interaction system + prompt pill**
  - Files: `src/game/systems/{interaction,Player}.ts`, `src/game/scenes/mapScene.ts`, `src/app/page.tsx`, `src/components/InteractPrompt.tsx`, `src/components/InteractPrompt.module.css`
  - Do: each frame find the nearest product, sign, or NPC whose interaction point is within 14 px of a probe 10 px in front of the player's feet. Call `useUI.getState().setPrompt({ verb, label })` (`Inspect` + product handle, `Read` + title, `Talk` + name) or `null`. Show the bobbing `marker` sprite above the target. **E / Space / Enter** triggers, debounced by 250 ms after `lastClosedAt`. React pill resolves product handles to titles via `useCatalog`; on touch it shows an **A** button that emits `gameEvents.emit("interact")`.
    Emit the selected action on the scene for the overlay handlers added in later steps.
  - Accept: correct prompt for each object type; no double-trigger when closing a dialog with E.

- [x] **2.2 Doors and scene transitions**
  - Files: `src/game/scenes/mapScene.ts`, `src/game/systems/interaction.ts`
  - Do: stepping through the configured door tile or onto an exit mat triggers `enter`/`exit` → camera fade out (skip if reduced motion) → load target map → `scene.restart({ map, spawn })` → fade in. `useUI.getState().setLocation(key, name)`. Handle `gameEvents.on("travel")`. Unsubscribe bridge listeners on scene shutdown.
  - Accept: walking into a shop opens its interior. Walking onto the exit mat returns the player in front of that shop's door, facing down.

- [x] **2.3 Three shop interiors**
  - Files: `src/game/maps/{boards,wear,gear}.ts`, `src/game/maps/index.ts`
  - Do: build each room exactly as briefed in [SCENES.md §2–4](SCENES.md#2-boards-interior-boards) (references: `boards-interior.webp`, `wear-interior.webp`). Shell: ~20 × 14 tiles, back wall 3 rows tall (wood planks for Boards/Gear, sage `wallSage` for Wear), 1-tile side wall columns, warm wood floor, low wooden railing along the bottom with a 2-tile opening, exit mat `D` with an `exit` interaction, spawn `door` just above the mat facing up. Add the props SCENES.md lists (wall sign boards, pendant lamps, vines, rugs, freestanding board racks with placards, fitting rooms, mirrors, display tables…) as placeholders where missing.
    - Display → product mapping: use the tables in SCENES.md. Every display uses a real `productId` from `src/commerce/mock/catalog.ts` and a `tint` matching the product art color; decorative duplicates have no interaction.
    - If `docs/art-references/gear-interior.webp` doesn't exist yet, ask the owner before inventing the Gear layout beyond SCENES.md §4.
  - Accept: `validateMap` passes for all; every catalog product is reachable in-world; interiors lazy-load (separate chunks in the build output); screenshots of Boards and Wear match their reference in layout (sign, counter, racks, aisle, entrance in the same places).

- [x] **2.4 NPCs and dialog**
  - Files: `src/game/systems/Npc.ts`, `src/components/DialogBox.tsx`, `src/components/DialogBox.module.css`, maps
  - Do: `idle` NPCs face the player when talked to; `wander` NPCs walk short random legs within 3 tiles of home with pauses, using the same collision. One shopkeeper per interior; 3–4 townsfolk outdoors with varied `Look`s. Dialog box per ART_DIRECTION.md; E/Enter/Space/click advances, Esc closes.
  - Accept: NPCs never walk through solids or the player; dialogs open/advance/close cleanly.

---

## Phase 3 — Shopping

- [x] **3.1 Catalog hydration + product modal**
  - Files: `src/components/CatalogHydrator.tsx`, `src/components/ProductModal.tsx`, `src/components/ProductPurchase.tsx`, `src/components/ProductArt.tsx`, CSS modules, `src/app/page.tsx`
  - Do: `page.tsx` awaits `commerce.listProducts()` and renders `<CatalogHydrator products>`. `ProductArt` renders `image.src` if present, else an inline SVG illustration from `ProductArt` (`kind`, `color`, `accent`). `ProductPurchase` (shared with the product page): option pickers (disable values with no stock), price, stock label ("Only 3 left" / "Sold out"), quantity stepper clamped to stock, Add to cart → toast/confirmation. Modal: focus trap, Esc closes, mobile full-screen sheet, link "View full page" → `/products/[handle]`.
    The full product page is implemented in step 3.4.
  - Accept: inspecting any display opens the right product; adding works from every shop into one cart.

- [x] **3.2 Cart drawer**
  - Files: `src/components/CartDrawer.tsx`, `src/components/StoreHydrator.tsx`, CSS, `src/app/layout.tsx`
  - Do: `StoreHydrator` calls `useCart.persist.rehydrate()` and `useSettings.persist.rehydrate()` on mount (stores use `skipHydration` to avoid SSR mismatches). Drawer lists lines, quantity steppers, remove, subtotal, "Checkout" → `/checkout`, "Keep exploring" closes.
    A standalone Cart button opens the drawer until the HUD is built in step 4.1. The checkout page is implemented in step 3.3.
  - Accept: cart survives reload; no hydration warnings.

- [x] **3.3 Checkout**
  - Files: `src/app/api/checkout/route.ts`, `src/app/checkout/page.tsx`, `src/app/checkout/success/page.tsx`
  - Do: route handler validates body shape, calls `commerce.createCheckout(lines)`, returns `{ redirectUrl }` or `{ error }` (400). Checkout page: review lines, POST, redirect (`window.location.assign`). Success page: order number, clear the cart, link back to the town. Label the mock clearly: "Demo checkout — no payment is taken."
  - Accept: tampered prices in localStorage don't change the charged total; stock limits are enforced server-side.

- [x] **3.4 Direct shopping mode + SEO**
  - Files: `src/app/shop/page.tsx`, `src/app/products/[handle]/page.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/components/SiteHeader.tsx`
  - Do: `/shop` grid grouped by store (`STORES`), filter chips. Product page: `generateStaticParams` from the provider, `generateMetadata`, JSON-LD `Product` schema, `ProductPurchase`, "See it in the town" link. Read `node_modules/next/dist/docs/` for Cache Components rules before writing these.
  - Accept: all product pages prerender at build; Lighthouse SEO ≥ 95 on a product page.

---

## Phase 4 — HUD, mobile, audio, accessibility

- [x] **4.1 HUD** — `src/components/Hud.tsx`: logo, location name, cart button
  with count badge, directory, sound toggle, settings, fullscreen. Pixel-font
  labels, ≥ 44 px targets. The Shop shortcut opens `/shop` until step 4.2, and
  Settings is disabled until step 4.4. The sound toggle persists the mute
  preference for step 4.5.
- [x] **4.2 Store directory** — panel listing Boards/Wear/Gear (+ "coming soon" ones) with **Walk there** (`gameEvents.emit("travel", { map: "town", spawn: "from-boards" })`) and **Browse online** (`/shop#boards`).
- [x] **4.3 Mobile controls** — `src/components/Joystick.tsx` (pointer events, writes `virtualStick`, dead zone 0.15), action button; shown only on `(pointer: coarse)`. Prevent page scroll/zoom on the canvas (`touch-action: none`).
- [x] **4.4 Settings** — mute, music volume, ambience volume, reduced motion (System/On/Off). Persisted via `useSettings`.
- [x] **4.5 Audio** — `src/game/audio.ts`: WebAudio context unlocked on first gesture; beach ambience (filtered noise with slow swell) outdoors; softer shop ambience + a gentle chiptune loop indoors; UI blips on interact/add-to-cart. Respect settings live.
- [x] **4.6 Accessibility pass** — keyboard-only full purchase flow, focus return to canvas, screen-reader live region announcing location changes and prompts, contrast check against ART_DIRECTION.md.

**MVP complete when Phases 1–4 are checked and the spec §13 list is satisfied.**

---

## Phase A — Production art (parallel track)

The game is built on procedural placeholder art (phases 1–4). Matching the
detail of `docs/art-references/` needs real pixel art. This track can run in
parallel with phases 2–5 and doesn't block them. Spec: ART_DIRECTION.md →
Production art; asset list: SCENES.md §7. Since A.3 the art is made by
upgrading the generators in `src/game/art` (D14), so A.4–A.8 bring each
group up to the A.3 standard and A.9 packs their output and compares the scenes.

- [x] **A.1 Choose the art source** *(owner decision)* — edited free asset pack, recolored to the palette, with hand-drawn brand pieces. See ARCHITECTURE.md → Decisions D14.
- [x] **A.2 Brand mark** — wave mark + wordmark as SVG (`public/brand/`), pixel versions (8 × 8, 16 × 16, sign boards, plaza inlay) per SCENES.md §6. Use it in the HUD, favicon and placeholder sign boards.
- [x] **A.3 Style test slice** — *(made by upgrading the generators, see ARCHITECTURE.md → D14; approved by the owner)* one shop exterior (Boards), a strip of cobblestone + sand + water tiles, the player sheet and one palm, made to the final standard. Screenshot it beside `beach-town.webp`; the owner approves before A.4.
- [x] **A.4 Terrain tileset** — all terrain tiles from SCENES.md §7, including autotile edges and diagonal foam.
- [x] **A.5 Characters** — player, 3 shopkeepers, townsfolk, beach surfer NPC (16 × 32 sheets).
- [x] **A.6 Buildings** — all town buildings and cottages.
- [x] **A.7 Town props** — everything in the SCENES.md town props table.
- [x] **A.8 Interior props** — Boards, Wear, Gear sets.
- [x] **A.9 Integration** — export the static generator art as a tileset and packed PNG/JSON atlas, load the assets in `BootScene` under the same texture keys (ART_DIRECTION.md → Replacing placeholder art), and compare town, Boards and Wear with their references and Gear with its scene brief.

---

## Phase 5 — Real commerce (dropped)

Dropped on 2026-11-27 (ARCHITECTURE.md → D16): the site is a portfolio, and
the mock provider is the store. Step 5.1 (Shopify Storefront provider) was
built and then removed; recover it from git history if a real store is ever
needed. Steps 5.2 (provider selection) and 5.3 (webhook revalidation) won't
be built.

## Phase 6 — Production polish

- [x] **6.1 Real art** — finish Phase A, then remove placeholder generators that are no longer used.
- [x] **6.2 Tiled importer (optional)** — `scripts/tiled-to-mapdef.ts` converting Tiled JSON to `MapDef`.
  - Accept: the documented command converts a finite Tiled map with 16 × 16 px
    tiles into a validated TypeScript `MapDef` module with terrain, objects and spawns.
- [x] **6.3 Performance** — texture atlases, preload only the town, measure LCP/INP, keep initial JS for `/` < 400 KB gz (Phaser chunk loaded after first paint).
- [x] **6.4 Analytics & error tracking** — page views, product inspects, add-to-cart, checkout starts.
- [x] **6.5 Beach Town loading screen**
  - Do: show a pixel-art sunset postcard while the town starts.
  - Accept: the postcard appears before Phaser on desktop and mobile, disappears
    after the first town frame, and stays gone during travel. Reduced motion
    keeps the indicator still. Failed loads offer retry and access to the shop.

## Phase B — Open the remaining shops

This phase opens SURFBIT Goods, the Workshop and the Beach Club in the same
visual language as Boards, Wear and Gear.
B.1 gives each room a brief for owner approval before implementation.

One id per place, used everywhere: `StoreId`, `MapKey`, town building id,
spawn `from-<id>`, `/shop#<id>`. The ids are `goods`, `workshop` and
`beach-club`.

Owner decisions (2026-11-27): Goods is a regular shop (SPEC §4). The Workshop
is exhibit-first with a small shop: readable shaping stations plus a few
products; the board configurator stays in Phase 7. The Beach Club is a club
house with a surf school: readable club content plus bookable lessons,
rentals, a season pass and coffee. SPEC §4 calls the Beach Club "not a
traditional shop", so record this as a decision.

- [x] **B.1 Shop briefs** *(written in SCENES.md §8–10 and D19. Goods approved for B.2, Workshop for B.3. Beach Club awaiting approval.)*
  - Files: `docs/SCENES.md` (new §8–10, §1 buildings table, §5 characters, §7 asset checklist), `docs/ARCHITECTURE.md` (Decisions)
  - Do: write one brief per room in the format of SCENES.md §2–4: mood, accent color (palette token), size and shell, ASCII layout, a display → product handle → prop table, a product lineup table (handle, title, category, art kind, options, price in cents), read stations (title and short text), other dressing, and the shopkeeper's look. Use the shared shell (~20 × 14 tiles, back wall 3 rows, 1-tile side columns, low railing with a 2-tile opening, exit mat). Start from these lineups and adjust names or prices if needed:
    - **Goods** (`goods`) — flagship lifestyle boutique, navy accent, cream walls, wood floor. `wave-trucker-cap`, `polarized-shades`, `day-pack`, `stripe-beach-towel`, `steel-bottle`, `pixel-sticker-pack`.
    - **Workshop** (`workshop`) — shaping room, deep-blue accent, wood walls, concrete floor, shaping bay with side lights and foam dust. Read stations: blank → outline and rocker → rails → glassing → sanding and fins, a materials wall (PU/EPS, polyester/epoxy), and a "custom boards later" teaser. Products: `ding-repair-kit`, `shaping-class`, `foam-blank`, `board-sock`, `fin-plug-kit`.
    - **Beach Club** (`beach-club`) — lounge with a big sea window, bar counter and a surf-school corner, sky accent. Read stations: surf guide (etiquette, reading waves), tides and events board, brand story, next-drop teaser. Products: `surf-lesson`, `board-rental`, `season-pass`, `club-coffee-beans`.
    - Mark Goods, Workshop and Beach Club as enterable in SCENES.md §1 only when their step ships (B.2–B.4); in B.1 just reference the new sections.
    - Add Decision D19: the Beach Club sells services and coffee alongside its club content, and the Workshop is exhibit-first.
  - Accept: each brief can be built without guessing; every display maps to a lineup handle; product titles, prices and descriptions are planned for the catalog, never the map files; the owner approves.

- [x] **B.2 SURFBIT Goods**
  - Files: `src/commerce/types.ts` (`StoreId`, `STORES`, `ProductArt` kinds), `src/commerce/mock/catalog.ts`, `src/components/ProductArt.tsx`, `src/game/maps/{goods,index,types,town}.ts`, `src/game/art/*`, `src/game/maps/interiors.test.ts`, `public/assets/world/goods.{png,json}`
  - Do: add the store and its lineup from SCENES.md §8 (new `ProductArt` kinds drawn in the style of the existing ones). Build the room exactly as briefed with the shared shell. Draw new props, tiles and the shopkeeper in `src/game/art` at the A.3/A.4 standard: palette only, selective outlines, top-left light, no smoothing. Add `wallCream` with skirting to `TILE_NAMES` and `LEGEND`. Open the town building: replace `upcomingStoreName` with an `enter` interaction and add the `from-goods` spawn, so the door is no longer boarded. Run `npm run art:export`.
  - Accept: `interiors.test.ts` covers `goods` (door, exit, reachable displays, whole-catalog coverage with matching tints); `/shop#goods` and every new `/products/[handle]` work; the directory lists Goods with Walk there and Browse online; a keyboard-only purchase works in the room; screenshot of the room compared with `boards-interior.webp` and `wear-interior.webp` (shell, light, density), main differences listed.

- [x] **B.3 SURFBIT Workshop**
  - Files: as B.2 for `workshop`
  - Do: as B.2, following SCENES.md §9. The shaping stations and materials wall are `read` props configured in the map. Replace the exterior's "coming soon" `read` with the `enter` interaction; the open garage front stays as it is. Shaping-light flicker respects reduced motion.
  - Accept: as B.2 for `workshop`, plus every station opens its text with keyboard and touch.

- [x] **B.4 SURFBIT Beach Club**
  - Files: as B.2 for `beach-club`
  - Do: as B.2, following SCENES.md §10. Lessons, rentals and the pass are ordinary catalog products (options such as session or duration; stock = available spots) and go through the same checkout. The club content is `read` props. The door opens from the deck; the `from-beach-club` spawn stands on the deck facing down.
  - Accept: as B.2 for `beach-club`, plus every read station works with keyboard and touch.

- [x] **B.5 Opening pass**
  - Files: `src/game/maps/town.ts`, `docs/SCENES.md`, `README.md`, maps as needed
  - Do: remove every "coming soon" and "opening soon" line (notice board, Beach Club teaser, NPC dialog) and let a couple of townsfolk mention the new shops. Keep the `upcomingStoreName` mechanism for future places, but with no entries; the directory then shows no coming-soon section. Check that indoor ambience, analytics events and screen-reader location announcements cover the new rooms. Update SCENES.md §1 and §7 to match.
  - Accept: all six shops open from the town and from the directory; a keyboard-only and a touch purchase each work in Goods, Workshop and Beach Club; town and room screenshots attached.

## Phase 7 — Post-MVP ideas (from spec §14)

- [x] **7.1 Character customization**
  - Do: add an Appearance tab to the world Settings dialog with skin tone,
    shirt color and headwear, a still pixel preview, and a reset to the original
    outfit. Save choices with the existing browser settings and use the shared
    character art for the preview and player sprite.
  - Accept: options and reset work by keyboard and touch. Changes are visible
    in the preview and on the walking sprite, survive shop travel and reload,
    and leave the original outfit as the default for existing visitors.
    Compare the customized player screenshot with `beach-town.webp`.

- [x] **7.2 Town day/night cycle**
  - Do: cycle the outdoor lighting from daylight through sunset, night and
    dawn over eight minutes of active world time, with warm streetlamp halos
    after sunset. Keep the cycle running during shop visits. Add a saved
    Town lighting control under Appearance with Cycle, Day and Night.
  - Accept: the town starts in the reference's daylight and changes gradually
    through a full loop. Shop interiors keep their normal lighting, and the
    town resumes at the current point in the cycle on return. Keyboard and
    touch can set a fixed look that survives reload. Reduced motion shows
    static daylight in Cycle mode and still honors explicit Day or Night.
    Compare daylight and nighttime screenshots with `beach-town.webp`.

- [x] **7.3 NPC conversations**
  - Do: give townsfolk a short, map-authored exchange with nearby chatter
    above the active speaker. Add browsing shoppers and Beach Club guests
    who walk around and pause near displays or seating.
  - Accept: plaza chatter plays without interrupting exploration, and players
    can read the exchange with speaker names using keyboard or touch.
    Reduced motion pauses ambient chatter and wandering. Doors, product
    displays and signs remain reachable. Compare screenshots with the town,
    Boards and Wear references and the Goods and Beach Club briefs.

- [x] **7.4 Workshop surfboard configurator**
  - Do: turn the Custom boards chalkboard into a design station. Choose a
    shape, dimensions, deck color and artwork, with a live pixel preview and
    a reset to the starting design. Keep the draft while the world page is open.
  - Accept: keyboard and touch can open, edit, reset and close the configurator.
    The preview shows changes to shape, dimensions, deck color and artwork.
    Closing returns focus to the world, and the existing Workshop displays and
    read stations remain reachable. Compare the workshop screenshot with the
    scene brief and the Boards interior reference.

- [x] **7.5 Surf mini-game**
  - Do: make the boards stuck in the beach sand a Surf spot that opens an
    optional surf session. Keep the world's three-quarter view and ride a
    peeling wave: steer up and down the face, speed up or stall to stay just
    ahead of the whitewater, and collect wave-mark tokens while avoiding
    rocks and kelp. Riding in the pocket doubles points. A ride lasts up to
    45 seconds and ends early on a wipeout. Show score and time in the HUD,
    then a result with the best score saved in the browser and choices to
    ride again or return to the beach.
  - Accept: keyboard and touch can start, steer, end, replay and leave a
    session. Opening the cart, directory or settings pauses the ride. Every
    product stays reachable without surfing. The surfer wears the player's
    appearance and the town's current lighting. Leaving returns the player
    beside the boards with the day cycle still running. Reduced motion
    removes spray, shimmer, shake and fades but keeps the game playable.
    Compare the wave's water and foam colors with `beach-town.webp`.

- [x] **7.6 NPC routines**
  - Do: let a map give an NPC a looping `routine` of stops instead of an
    idle or wander behavior. Each stop names a tile, an action and a
    duration. Actions are `stand` (hold a facing), `browse` (face a display
    and shuffle along it), `look-around` (glance between directions) and
    `sit` (take a seat on furniture with the seated sprite). NPCs walk
    between stops along tile paths around solids, wait or move on when
    someone blocks them, and pause while an overlay or dialog is open.
    Give the town's wanderers and one shopper in each shop that has
    shoppers a routine.
  - Accept: map validation rejects stops that are out of bounds, blocked,
    on a spawn, or unreachable from home, and sit stops without free
    furniture to sit on. Routine NPCs never walk through solids, the player
    or other NPCs, and they can still be talked to while walking, browsing
    or seated. Reduced motion keeps every NPC still at a valid spot. Doors,
    product displays and signs remain reachable. Compare town and shop
    screenshots with the references.

- [x] **7.7 Emotes and glances**
  - Do: add small pixel emote bubbles (note, ellipsis, exclamation, heart,
    coffee, wave) that routine stops and conversations can show above an
    NPC. Idle and browsing NPCs glance at the player when the player walks
    close, then turn back. Two NPCs passing each other may trade a wave.
  - Accept: emotes stay readable at every zoom, never cover the interaction
    marker or chatter bubble, and stop under reduced motion. Glances never
    interrupt a seated pose or an open dialog.

- [x] **7.8 Day and night schedules**
  - Do: let routine stops and conversations name the times of day they
    run (`dawn`, `day`, `dusk`, `night`) using the town lighting cycle.
    Joggers and early surfers in the morning, busy shopfronts at midday,
    townsfolk on the shore at sunset, and most people heading home through
    a door at night. Fixed Day or Night lighting picks the matching schedule.
  - Accept: NPCs switch schedules by walking, never by popping in place
    within view. Every shopkeeper stays at the counter at all times, and
    every map still has someone to talk to at night.

- [x] **7.9 Surf life on the beach**
  - Do: a surfer carries a board into the water, rides small waves
    beyond the break and comes back. Another kneels to wax a board in the
    sand. At night a bonfire with a guitar player gathers a few
    townsfolk. After a surf session, a nearby NPC remarks on the score.
  - Accept: the beach loop works with the existing shore and water art,
    the bonfire glows with the night lighting, and the score remark uses
    the saved result without blocking the return to the beach. Compare
    the beach at day and night with `beach-town.webp`.

- [x] **7.10 Town jobs and street life**
  - Do: shopkeepers sweep the doorway, restock a display or flip the door
    sign at closing. Beach Club staff carry trays and wipe tables after
    guests leave. A lifeguard watches from the tower. Shoppers leave stores
    carrying a bag. Add one moving extra, such as a dog chasing a ball or a
    skater crossing the main street.
  - Accept: every job comes from map data on top of routines. No job blocks
    a door, display or sign, and reduced motion keeps everything still.
    Compare town and shop screenshots with the references.

---

## Changelog

- 2026-11-26 — Phase 0 complete: scaffold, tokens, commerce seam, stores, art foundation, docs.
- 2026-11-26 — Step 1.1 complete. Added Vitest to `npm run check` and covered commerce helpers and cart actions.
- 2026-11-26 — Step 1.2 complete. Added the town map, lazy loader, and tested terrain, collision, and validation builders.
- 2026-11-26 — Step 1.3 complete. Mounted Phaser on the home page, registered generated textures, and rendered the town ground at 2× zoom.
- 2026-11-26 — Visual target added: `docs/art-references/`, palette resampled from it, `docs/SCENES.md` scene briefs, new steps 1.3b (town layout) and 1.3c (16 × 32 characters), Phase A (production art).
- 2026-11-26 — Step 1.3b complete. Reworked the town layout, added coastal autotiles and props, and compared the layout with the beach-town reference.
- 2026-11-26 — Step 1.3c complete. Added 16 × 32 player and shopkeeper sprites, verified bottom-row foot alignment, and checked all poses at 3× against the visual references.
- 2026-11-26 — Step 1.4 complete. Added walking and running, tile collision with wall sliding, and a bounded camera that follows the player at integer zoom.
- 2026-11-26 — Step 1.5 complete. Added the town façades and prop layer, verified player depth sorting in the browser, and compared the town with the visual reference.
- 2026-11-26 — Step 1.6 complete. Animated the shoreline, palms, flags, gulls, surfers, and sand footprints. Verified reduced motion in the browser.
- 2026-11-26 — Step 2.1 complete. Added proximity prompts and a target marker, with shared keyboard and touch activation and a dialog-close cooldown.
- 2026-11-26 — Step 2.2 complete. Added door and bridge travel with lazy loading and reduced-motion-aware camera fades. Verified all three return spawns with browser fixtures.
- 2026-11-26 — Step 2.3 complete. Added lazy-loaded Boards, Wear, and Gear interiors with reachable displays for all 15 products, and compared Boards and Wear screenshots with their references.
- 2026-11-26 — Step 2.4 complete. Added four townsfolk, three shopkeepers, shared character collision, and keyboard and touch dialog for conversations and signs.
- 2026-11-26 — Step 3.1 complete. Hydrated the catalog on the world page, added a stock-aware product modal, and verified all three shops add to one cart.
- 2026-11-26 — Step 2.3 follow-up. Shop cameras fill the viewport at integer zoom and refit when it resizes.
- 2026-11-26 — Step 2.2 follow-up. Walking through shop doors and onto exit mats now triggers travel automatically.
- 2026-11-26 — Step 3.2 complete. Added a cart drawer with stock-aware quantity controls, removal, subtotal and a checkout link. Verified that cart and settings restore after reload without hydration warnings.
- 2026-11-26 — Step 3.3 complete. Added demo checkout review and confirmation, server-side repricing and combined stock validation, and cart clearing after confirmation.
- 2026-11-26 — Step 3.4 complete. Added a filterable storefront, prerendered all 15 product pages, and added canonical metadata, Product structured data, a sitemap and robots.txt. Pixel Fish scored 100 for Lighthouse SEO.
- 2026-11-26 — Step 4.1 complete. Added the town HUD with live location and cart count, the Shop shortcut, a persistent mute toggle, and fullscreen. Verified keyboard and touch controls.
- 2026-11-26 — Step 4.2 complete. Added the HUD store directory with travel to shop entrances, links to storefront sections, and coming-soon listings. Verified keyboard and touch controls.
- 2026-11-26 — Step 4.3 complete. Added a coarse-pointer joystick with a 0.15 dead zone, paired it with the contextual A button, and blocked canvas scroll and zoom gestures. Verified touch movement, shop entry, and interaction in Chromium.
- 2026-11-26 — Step 4.4 complete. Added HUD settings for mute, music and ambience volume, and System/On/Off reduced motion. Verified keyboard and touch controls, live motion changes, and persistence after reload.
- 2026-11-26 — Step 4.5 complete. Added gesture-unlocked beach and shop ambience, an indoor chiptune loop, and interaction and cart cues. Verified live audio settings, navigation, and desktop and touch playback in Chromium.
- 2026-11-26 — Step 4.6 complete. Added keyboard access and visible focus for the canvas, live location and interaction announcements, and accessible button contrast. Verified focus return and the keyboard-only demo purchase in Chromium.
- 2026-11-26 — Step A.1 complete. Chose an edited free asset pack with hand-drawn brand pieces and a bolder pixel look (D14). Updated the art tooling docs to allow free editors.
- 2026-11-26 — Step A.2 complete. Added a stacked pixel-style SVG logo to the HUD and storefront, a matching wave favicon, and 8 × 8 and 16 × 16 waves for shop signs, props and the plaza inlay.
- 2026-11-26 — Step 5.1 complete. Added paginated Shopify catalog reads, product metafield and photo mapping, and hosted checkout. Verified the provider with mocked Storefront API responses.
- 2026-11-26 — Step A.3 complete. Upgraded the generators for cobbles, sand, water and foam, the palm, the Boards thatch and open front, and character shading. Compared with the beach-town reference and approved by the owner. Revised D14: generators are the production art; Coastal Village Lite is kept as a reference only.
- 2026-11-26 — Step A.4 complete. Brought the terrain to the A.3 standard: block-laid retaining wall with end pillars, 16 planter rim tiles with lush beds, diagonal shoreline corners and wet sand, stone and timber stairs, deck planks, tufted grass edges, interior floorboards, plank walls with skirting, a railing, and a two-tile wave doormat. Compared the town and Boards interior with their references.
- 2026-11-26 — Step A.5 complete. Finished all character sheets: shaded faces and hair, eye glints on every skin tone, rounded jaws and collars. Added wetsuit and carried-board options with a surfer NPC on the beach, shoppers near Gear and Wear, and a redrawn surfer in the water. Checked every direction and pose up close and in the town.
- 2026-11-26 — A.4 follow-up (owner feedback on the shoreline). Replaced the stepped foam and wet-sand tiles on the town coast with a generated shore overlay: smooth diagonal coast, wet-sand band, swash foam, shallows and two surf lines rolling in (D15). Removed the separate wave sprites it replaces.
- 2026-11-27 — A.5 follow-up. Removed the ambient surfers from the town ocean (D18). Verified the animated shoreline in Chromium.
- 2026-11-27 — Step A.6 complete. Finished the six shop façades and two cottages with distinct roof silhouettes, shop displays, and shuttered windows. Compared the town with its reference and verified shop travel in Chromium.
- 2026-11-27 — Step A.7 complete. Finished the town foliage, street and beach props, and Beach Club deck fixtures. Compared the town with its reference and verified prop collision, sign interactions, and reduced motion in Chromium.
- 2026-11-27 — Step A.8 complete. Finished the generated Boards, Wear, and Gear props, including product displays, shop signs, woven rugs, and pendant lights. Compared Boards and Wear with their references, checked Gear against its scene brief, and verified shop travel, product inspection, and reduced motion in Chromium.
- 2026-11-27 — Step A.9 complete. Packed the static generator art into a tileset and sprite atlas, preserved texture keys and frame numbers in BootScene, and verified all four scenes in Chromium against their previous renders and their references or scene briefs.
- 2026-11-27 — Phase 5 dropped (D16). Removed the Shopify provider, its env vars and docs; the mock catalog and demo checkout are the store for this portfolio build.
- 2026-11-27 — Step 6.1 complete. Removed five unused town props and five placeholder interior tiles, regenerated the world assets, and verified that the retained art is pixel-identical and all four scenes render in Chromium.
- 2026-11-27 — Step 6.2 complete. Added a Tiled JSON importer that validates terrain, objects and spawns and emits TypeScript `MapDef` modules. Verified round-trips for all four maps.
- 2026-11-27 — Step 6.3 complete. Split art into per-map atlases and deferred Phaser until after first paint. Initial home JS was 156 KB gzipped. Local Chromium medians for LCP and INP were 72 ms and 72 ms on desktop, and 1,080 ms and 136 ms on throttled mobile.
- 2026-11-27 — Step 6.4 complete. Added structured logs for page views, product inspections, cart additions, checkout starts, and browser and server errors. Verified the events in Chromium and against a production build.
- 2026-11-27 — Added Phase B (open SURFBIT Goods, the Workshop and the Beach Club) with the owner's decisions on what each sells; removed those interiors from the Phase 7 ideas.
- 2026-11-27 — Step B.2 complete. Opened SURFBIT Goods with six lifestyle products, added its room and atlas, and verified the directory, online catalog, keyboard checkout and touch interactions in Chromium.
- 2026-11-27 — B.2 follow-up. Moved the Goods wave rug one tile toward the entrance to clear the tee table.
- 2026-11-27 — Wear follow-up. Added a two-tile `narrowRug` so the tee rack sits centered on its jute rug.
- 2026-11-27 — Step B.3 complete. Opened the SURFBIT Workshop with five products, five numbered shaping stations, a materials wall and a custom-boards teaser on a new concrete floor, and verified the directory, keyboard and touch reads, and a keyboard purchase in Chromium.
- 2026-11-27 — Step B.4 complete. Opened the SURFBIT Beach Club from the deck with four catalog products and four read stations. Exported the room atlas and verified the directory, keyboard and touch reads, and a lesson purchase in Chromium.
- 2026-11-27 — Step B.5 complete. Updated town and shop signs and townsfolk dialogue. Verified all six doors and directory links, indoor audio and location live regions in the three new rooms, and six keyboard and touch demo orders with analytics in Chromium.
- 2026-11-27 — Step 7.1 complete. Added local player appearance settings with a pixel preview and reset. Verified keyboard and touch controls, all four walk directions, shop travel, reload, and the original outfit for existing settings.
- 2026-11-27 — Step 7.1 follow-up. Separated Settings into Audio, Appearance and Accessibility tabs. Verified keyboard and touch navigation, focus return, and scrolling on short screens.
- 2026-11-27 — Step 7.2 complete. Added an outdoor day/night cycle, glowing streetlamps and saved lighting controls. Compared day and night with the town reference and verified shop travel, keyboard and touch controls, and reduced motion in Chromium.
- 2026-11-27 — Step 7.3 complete. Added a plaza conversation with speech bubbles and keyboard and touch dialogue, plus roaming shoppers in Boards, Wear and Goods and guests in the Beach Club. Verified reduced motion, product and sign interactions, and compared the scenes with their references or briefs.
- 2026-11-27 — Step 7.3 follow-up. Seated Luz and Ivo at the western table on the Beach Club deck and gave them a conversation. Checked the chairs and speech bubbles in daylight and at night and verified dialogue by keyboard and touch.
- 2026-11-27 — Step 7.2 follow-up. Added nighttime lighting to the six shopfronts, both cottages, and the Beach Club deck bulbs. Compared the day and night views with the town reference and verified the lighting cycle, fixed modes, and reduced motion in Chromium.
- 2026-11-27 — Step 7.3 follow-up. Made overhead speech bubbles and text more compact by capping their screen scale at 2×. Checked the result against the owner's screenshot and verified desktop and touch dialogue in Chromium.
- 2026-11-29 — Step 7.4 complete. Opened a live surfboard configurator from the Workshop chalkboard, with shape, dimensions, color, artwork and draft reset. Verified keyboard, touch and shop travel in Chromium and compared the room with the Workshop brief and Boards reference.
- 2026-11-29 — Step 7.5 complete. Turned the boards in the beach sand into a surf session with a peeling wave, a pocket bonus, tokens, rocks and kelp, and a saved best score. Verified keyboard and touch starts, steering, ending, replays and returns, pausing for overlays, night lighting and reduced motion in Chromium.
- 2026-11-29 — Step 7.3 follow-up. Enlarged overhead speech bubbles by raising their screen-scale cap to 3× and adding a pixel of padding around the text. Seated the bubble just above the speaker's hair, lifting it only while the interaction marker is on that speaker. Checked the plaza at 2× and the Beach Club deck at 3× zoom in Chromium.
- 2026-11-29 — Step 7.6 complete. Added map-authored NPC routines with stand, browse, look-around and sit stops, tile pathfinding, and validation for blocked, spawn and unreachable stops. Bea, Leo, Sol and Nico now move around town, and Teo, Jo, Eli and Finn make loops in their shops. Queued steps 7.7–7.10 for emotes, day and night schedules, surf life and town jobs. Checked the plaza, beach and Beach Club in Chromium.
- 2026-11-29 — Step 7.7 complete. Added pixel emote balloons (note, ellipsis, exclaim, heart, coffee, wave) for routine stops and emote-only conversation turns. Idle and browsing NPCs now glance at a player who walks up, and NPCs passing each other sometimes trade a wave. Emotes hide under the chatter bubble and interaction marker and stop under reduced motion. Checked the plaza exchange and glances in Chromium.
- 2026-11-29 — Step 7.6 follow-up. Renamed the beach surfer from Leo to Steve.
- 2026-11-30 — Step 7.8 complete. Routine stops and conversations can now be scheduled for dawn, day, dusk or night, following the town lighting. Fixed Day and Night lighting use those schedules. A new `leave` stop sends an NPC through a door. Tali jogs the beach at dawn while Steve and Sol check the surf. Townsfolk browse shopfronts by day and gather on the shore at sunset, where Tali and Rui have a new exchange. At night six of nine townsfolk go home through the cottage and Beach Club doors, and Luz and Ivo stay on the deck with a night exchange. Shoppers leave through the exit mat at night. NPCs change schedules by walking, and shopkeepers stay at their counters. Verified the full cycle, switching live to Fixed Night, the Boards door mat, night dialogs and reduced motion in Chromium.
- 2026-11-30 — Step 7.9 complete. Steve now carries his board into the water at dawn and by day, paddles out past the surf lines, waits on the board, rides a small breaking wave and paddles back, coming in to the sand when his session ends. Kai kneels by the boards in the sand to wax a coral board. A fire pit with three driftwood logs sits on the beach. After sunset its flames and glow fade in, and Noa plays guitar there with Rui and Sol, who have a night exchange. Nico now goes home at night, so most townsfolk still do. After a surf session, the nearest townsperson remarks on the score in a speech bubble and repeats it when spoken to. Added `wax` and `surf` routine stops with validation, kneeling, guitar and water character sheets, and a `fire` light. Verified the ride, the fire at night, the score remark after a real session, and reduced motion in Chromium, and compared the beach by day and night with `beach-town.webp`.
- 2026-11-30 — Step 7.9 follow-up. Kai now surfs the freshly waxed board at dawn and by day, from her own spot east of Steve's.
- 2026-11-30 — Step 7.9 follow-up. Replaced the shore's looping surf lines with real swells. Sets of two or three waves roll in every 32 s, grow as they near the beach, break and peel down the coast, then wash up the sand. Surfers now bob as swells pass, wait in the lineup for a breaking wave and ride its lip at the peel speed, so one wave can carry Kai and then Steve. Surf lineups and rides must sit on the break line. Removed the separate ride wake sprite. Verified the sets, both surfers riding the same wave, and the redraw cost (about 3 ms every 100 ms) in Chromium.
- 2026-11-30 — Step 7.9 follow-up. Gave the town waves a fuller shape: a shoulder with a lit face over a dark trough, a foam lip pitching over a dark barrel at the curl, a burst of foam where it lands, then whitewater. The run-up is now a thin line that stays on the wet sand and follows the drawn shoreline. Surfers catch the face just ahead of the curl. Checked both surfers riding in Chromium.
- 2026-11-30 — Step 7.9 follow-up. Redrew each town wave as one continuous shape: the lip, foam, barrel shadow and lace now change gradually from the shoulder through the curl to the whitewater, instead of switching between separate pieces. Added a test that guards against seams. Checked both surfers riding in Chromium.
- 2026-12-01 — Step 7.5 follow-up. Reworked the surf session's look. The rider now has a side-on surf stance with arms out: they pump along the wave, lean back with the nose up to climb or stall, and drive forward with the nose down to drop. The board leaves a fading foam trail. The wave is painted per pixel: a lip that pitches over a dark barrel in the pocket, a foam curtain, crest spray near the curl, water streaks climbing a shaded face, and tumbling whitewater behind a rolling foam ball. Checked steering in every direction and the repaint cost (about 4 ms every 90 ms) in Chromium.
- 2026-12-01 — Step 7.5 follow-up. Made the surf session's barrel more realistic: the lip thickens and arcs out and down over a tube that is lit near the falling lip and dark at the back, a rounded foam ball rolls out of it, and the whitewater is cloudy foam rather than repeated shapes. Shading now uses flat bands with short ordered-dither blends. Checked a session in Chromium (repaint about 3.5 ms every 90 ms).
- 2026-12-01 — Step 7.5 follow-up. The passing curl now clears tokens, rocks and kelp before collision checks, so they disappear from the whitewater.
- 2026-12-01 — Step 7.10 complete. Added map-authored jobs for sweeping and turning the Boards placard, restocking Wear, serving and cleaning at the Beach Club, and watching from the lifeguard tower. Shoppers carry bags and a skater crosses the main street. Verified reduced motion, door access, product inspection and sign reads in Chromium, and compared the town, Boards and Wear with their references.
- 2026-12-01 — Step 7.9 follow-up. Redrew Kai's waxing board with a longer outline, a tapered nose and a squash tail, then checked it under Kai's hands in Chromium.
- 2026-12-01 — Step 2.4 follow-up. Removed the canvas border when NPC or sign dialog returns focus to the game. Tab navigation still shows the focus ring.
- 2026-12-01 — Step 6.5 complete. Added a pixel-art sunset postcard for the first town load. Verified desktop and mobile startup, reduced motion, shop travel, and recovery from a failed asset load in Chromium.
- 2026-12-01 — Step 6.5 follow-up. Refined the sunset postcard with distinct longboard and fish silhouettes, a timber board rack, and more detailed surf and foliage.
