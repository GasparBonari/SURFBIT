import type Phaser from "phaser";
import { PROPS, type PropSpec } from "../art/props";
import { TILE } from "../art/tiles";
import { getFootprint } from "../maps/build";
import type { MapDef, RoutineStop } from "../maps/types";
import { buildingLightTextureKey, buildingTextureKey, propTextureKey, requireTexture } from "../textures";
import type { WorldLight } from "./daylight";

function placardKey({ x, y }: { x: number; y: number }) {
  return `${x},${y}`;
}

export interface AnimatedProp {
  sprite: Phaser.GameObjects.Sprite;
  frames: number;
  frameMs: number;
  pingPong?: boolean;
}

export function spawnObjects(scene: Phaser.Scene, { key: map, kind, objects }: MapDef) {
  const animated: AnimatedProp[] = [];
  const lights: WorldLight[] = [];
  const placards = new Map<string, Phaser.GameObjects.Sprite>();
  for (const object of objects) {
    if (object.type === "npc") continue;

    if (object.type === "building") {
      const { id, x, y, h } = object;
      const key = requireTexture(scene, buildingTextureKey(map, id));
      const bottom = (y + h) * TILE;
      scene.add.image(x * TILE, bottom, key).setOrigin(0, 1).setDepth(bottom);
      if (kind === "outdoor") {
        const texture = requireTexture(scene, buildingLightTextureKey(map, id));
        lights.push({ x: x * TILE, y: y * TILE, kind: "facade", texture });
      }
    } else {
      const prop: PropSpec = PROPS[object.prop];
      const { w } = getFootprint(object);
      const x = (object.x + w / 2) * TILE;
      const bottom = (object.y + 1) * TILE;
      const depth = prop.flat ? 1 : prop.wall ? 2 : bottom;
      const key = requireTexture(scene, propTextureKey(object.prop, object.tint));
      const sprite = scene.add.sprite(x, bottom, key, 0).setOrigin(0.5, 1).setDepth(depth);
      if (object.prop === "doorPlacard") placards.set(placardKey(object), sprite);
      for (const source of prop.lightSources ?? []) {
        lights.push({ x: x - prop.w / 2 + source.x, y: bottom - prop.h + source.y, kind: source.kind });
      }
      if (prop.animation && prop.frames && prop.frames > 1) {
        animated.push({ sprite, frames: prop.frames, ...prop.animation });
      }
    }
  }
  const flipSign = (sign: NonNullable<RoutineStop["sign"]>) => {
    placards.get(placardKey(sign))?.setFrame(sign.closed ? 1 : 0);
  };
  return { animated, lights, flipSign };
}
