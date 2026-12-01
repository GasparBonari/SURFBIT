import { drawFlames, drawFlatBoard, FLAMES, FLAT_BOARD } from "../src/game/art/beachLife";
import { buildBuilding } from "../src/game/art/buildings";
import { makeCanvas, shade, type Ctx } from "../src/game/art/canvas";
import {
  autoOutline, buildCharacterSheet, buildShadow, buildWaterSheet, CHAR_H, CHAR_W, PLAYER_LOOK,
} from "../src/game/art/characters";
import { drawEmote, EMOTE_H, EMOTE_W, EMOTES } from "../src/game/art/emotes";
import { P } from "../src/game/art/palette";
import { drawMarker, PROPS, type PropSpec, type Tint } from "../src/game/art/props";
import { SURF_SPRITES } from "../src/game/art/surf";
import { buildTileset, TILE } from "../src/game/art/tiles";
import { drawFootprint, drawGull } from "../src/game/art/townProps";
import { MAPS } from "../src/game/maps/index";
import type { MapDef } from "../src/game/maps/types";
import {
  buildingLightTextureKey, buildingTextureKey, npcBoardTextureKey, npcItemTextureKey, npcKneelingTextureKey, npcSeatedTextureKey,
  npcTextureKey, npcWaterTextureKey, propTextureKey, type ArtFrame,
} from "../src/game/textures";

type Sprite = { canvas: HTMLCanvasElement; sheet?: ArtFrame["sheet"] };
const characterSheet = { width: CHAR_W, height: CHAR_H };

function drawStrip(
  { w, h, frames = 1 }: Pick<PropSpec, "w" | "h" | "frames">,
  draw: (ctx: Ctx, x: number, frame: number) => void,
): Sprite {
  const [canvas, ctx] = makeCanvas(w * frames, h);
  for (let frame = 0; frame < frames; frame++) draw(ctx, frame * w, frame);
  return { canvas, sheet: { width: w, height: h } };
}

function drawProp(prop: PropSpec, tint: Tint) {
  return drawStrip(prop, (ctx, x, frame) => {
    prop.draw(ctx, x, frame, tint);
    if (prop.outline ?? !prop.flat) autoOutline(ctx, x, 0, prop.w, prop.h, P.outline);
  });
}

function drawTownEffects() {
  return new Map<string, Sprite>([
    ["player", { canvas: buildCharacterSheet(PLAYER_LOOK), sheet: characterSheet }],
    ["shadow", { canvas: buildShadow() }],
    ["gull", drawStrip({ w: 13, h: 8, frames: 2 }, drawGull)],
    ["footprint", drawStrip({ w: 5, h: 4 }, drawFootprint)],
    ["marker", drawStrip({ w: 7, h: 7 }, drawMarker)],
    ["emote", drawStrip({ w: EMOTE_W, h: EMOTE_H, frames: EMOTES.length }, drawEmote)],
    ["fireFlames", drawStrip(FLAMES, drawFlames)],
    ...Object.entries(SURF_SPRITES).map(([key, sprite]): [string, Sprite] => [key, drawStrip(sprite, sprite.draw)]),
  ]);
}

function drawMapSprites({ key: map, kind, objects }: MapDef, sprites: Map<string, Sprite>, shared?: Map<string, Sprite>) {
  const defaultTint = { color: P.teal, accent: P.cream };
  for (const object of objects) {
    if (object.type === "building") {
      const { id, x, w, h, style, label, door, interact } = object;
      const lighting = kind === "outdoor" ? makeCanvas(w * TILE, h * TILE) : undefined;
      const canvas = buildBuilding(w * TILE, h * TILE, style, label, {
        x: (door.x - x + 0.5) * TILE,
        boarded: Boolean(label) && interact?.kind !== "enter",
      }, lighting?.[1]);
      sprites.set(buildingTextureKey(map, id), { canvas });
      if (lighting) sprites.set(buildingLightTextureKey(map, id), { canvas: lighting[0] });
    } else if (object.type === "npc") {
      const { id, look } = object;
      const canvas = buildCharacterSheet(look, object.seat ? "seated" : "stand");
      sprites.set(npcTextureKey(map, id), { canvas, sheet: characterSheet });
      const actions = new Set(object.routine?.map(({ action }) => action));
      const items = new Set(object.routine?.map(({ item }) => item));
      for (const item of items) {
        if (item) sprites.set(npcItemTextureKey(map, id, item), {
          canvas: buildCharacterSheet(look, "stand", item), sheet: characterSheet,
        });
      }
      if (actions.has("sit")) {
        sprites.set(npcSeatedTextureKey(map, id), { canvas: buildCharacterSheet(look, "seated"), sheet: characterSheet });
      }
      if (actions.has("wax")) {
        sprites.set(npcKneelingTextureKey(map, id), { canvas: buildCharacterSheet(look, "kneel"), sheet: characterSheet });
        const [board, ctx] = makeCanvas(FLAT_BOARD.w, FLAT_BOARD.h);
        drawFlatBoard(ctx, look.board ?? P.cream);
        // Props take a selective outline in the darkest shade of their own color.
        autoOutline(ctx, 0, 0, FLAT_BOARD.w, FLAT_BOARD.h, shade(look.board ?? P.cream, -0.5));
        sprites.set(npcBoardTextureKey(map, id), { canvas: board });
      }
      if (actions.has("surf")) {
        for (const pose of ["paddle", "ride"] as const) {
          sprites.set(npcWaterTextureKey(map, id, pose), { canvas: buildWaterSheet(look, pose), sheet: characterSheet });
        }
      }
    } else {
      const key = propTextureKey(object.prop, object.tint);
      if (!sprites.has(key) && !shared?.has(key)) {
        sprites.set(key, drawProp(PROPS[object.prop], object.tint ?? defaultTint));
      }
    }
  }
}

function packSprites(sprites: Map<string, Sprite>) {
  const width = 1024;
  const entries = [...sprites].sort(([, a], [, b]) => b.canvas.height - a.canvas.height);
  const frames: Record<string, ArtFrame> = {};
  let x = 0;
  let y = 0;
  let rowHeight = 0;

  // Pack whole sheets in height order so each texture can be restored with one copy.
  for (const [key, { canvas, sheet }] of entries) {
    const { width: w, height: h } = canvas;
    if (w > width) throw new Error(`Sprite "${key}" is wider than the atlas`);
    if (x + w > width) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    frames[key] = { frame: { x, y, w, h }, sheet };
    x += w;
    rowHeight = Math.max(rowHeight, h);
  }

  const [atlas, ctx] = makeCanvas(width, Math.max(1, y + rowHeight));
  for (const [key, { canvas }] of entries) {
    const { x, y } = frames[key].frame;
    ctx.drawImage(canvas, x, y);
  }
  return { atlas, frames };
}

const png = (canvas: HTMLCanvasElement) => canvas.toDataURL().split(",")[1];
async function exportArt() {
  const town = drawTownEffects();
  drawMapSprites(await MAPS.town(), town);
  const maps = await Promise.all(Object.values(MAPS).map((load) => load()));
  const atlases = maps.map((def) => {
    const sprites = def.key === "town" ? town : new Map<string, Sprite>();
    if (def.key !== "town") drawMapSprites(def, sprites, town);
    const { atlas, frames } = packSprites(sprites);
    return { map: def.key, sprites: png(atlas), frames };
  });
  return { tiles: png(buildTileset()), atlases };
}

const result = await exportArt().catch((error: unknown) => ({ error: String(error) }));
await fetch("/result", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(result),
});
