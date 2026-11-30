import type Phaser from "phaser";
import type { TownLighting } from "@/state/settings";
import { FLAMES } from "../art/beachLife";
import { ellipse, makeCanvas } from "../art/canvas";
import { P } from "../art/palette";
import type { TimeOfDay } from "../maps/types";

const DAY = { warmth: 0, shade: 0, glow: 0 };
const NIGHT = { warmth: 0, shade: 0.64, glow: 1 };
const CYCLE_SECONDS = 480;
const SUNSET = 165;
const NIGHTFALL = 245;
const DAYBREAK = 385;
const PHASES = [
  [0, DAY],
  [SUNSET, DAY],
  [205, { warmth: 0.29, shade: 0.17, glow: 0.25 }],
  [NIGHTFALL, NIGHT],
  [DAYBREAK, NIGHT],
  [439, { warmth: 0.16, shade: 0.14, glow: 0.12 }],
  [CYCLE_SECONDS, DAY],
] as const;
/** Dusk spans the fade into night and dawn the fade back to daylight. */
const TIMES = [[SUNSET, "day"], [NIGHTFALL, "dusk"], [DAYBREAK, "night"], [CYCLE_SECONDS, "dawn"]] as const;

/** The schedule NPCs follow, matching what `daylightAt` shows. */
export function timeOfDay(elapsedMs: number, mode: TownLighting, reducedMotion: boolean): TimeOfDay {
  if (mode === "night") return "night";
  if (mode === "day" || reducedMotion) return "day";
  const second = (elapsedMs / 1000) % CYCLE_SECONDS;
  return TIMES.find(([end]) => second < end)?.[1] ?? "day";
}

export function daylightAt(elapsedMs: number, mode: TownLighting, reducedMotion: boolean) {
  if (mode === "night") return NIGHT;
  if (mode === "day" || reducedMotion) return DAY;

  const second = (elapsedMs / 1000) % CYCLE_SECONDS;
  for (let index = 1; index < PHASES.length; index++) {
    const [end, to] = PHASES[index];
    if (second >= end) continue;
    const [start, from] = PHASES[index - 1];
    if (from === to) return from;
    const fraction = (second - start) / (end - start);
    const blend = fraction * fraction * (3 - 2 * fraction);
    return {
      warmth: from.warmth + (to.warmth - from.warmth) * blend,
      shade: from.shade + (to.shade - from.shade) * blend,
      glow: from.glow + (to.glow - from.glow) * blend,
    };
  }
  return DAY;
}

const LIGHTING_DEPTH = 100_001;
const LAMP_GLOW = "town-lamp-glow";
const BULB_GLOW = "town-bulb-glow";
const FIRE_GLOW = "town-fire-glow";
/** Flame strip in the town atlas. */
export const FLAMES_KEY = "fireFlames";
const FLAME_MS = 130;

export type WorldLight = { x: number; y: number } & (
  | { kind: "lamp" | "bulb" | "fire" }
  | { kind: "facade"; texture: string }
);

function addGlowTexture(
  textures: Phaser.Textures.TextureManager,
  key: string,
  rings: readonly [rx: number, ry: number, alpha: number][],
  [coreX, coreY, coreAlpha]: [rx: number, ry: number, alpha: number],
) {
  if (textures.exists(key)) return;
  const [x, y] = rings[0];
  const [canvas, ctx] = makeCanvas(2 * x + 1, 2 * y + 1);
  for (const [rx, ry, alpha] of rings) {
    ctx.globalAlpha = alpha;
    ellipse(ctx, x, y, rx, ry, P.glowWarm);
  }
  ctx.globalAlpha = coreAlpha;
  ellipse(ctx, x, y, coreX, coreY, P.glow);
  textures.addCanvas(key, canvas);
}

export class Daylight {
  private readonly sunset;
  private readonly night;
  private readonly fixtures;
  private readonly flames: Phaser.GameObjects.Image[] = [];
  private flameFrame = -1;
  private last?: ReturnType<typeof daylightAt>;

  constructor(scene: Phaser.Scene, lights: readonly WorldLight[]) {
    this.sunset = scene.add.rectangle(0, 0, 1, 1, parseInt(P.terracottaDark.slice(1), 16))
      .setScrollFactor(0).setDepth(LIGHTING_DEPTH);
    this.night = scene.add.rectangle(0, 0, 1, 1, parseInt(P.roofIndigoDeep.slice(1), 16))
      .setScrollFactor(0).setDepth(LIGHTING_DEPTH + 1);
    addGlowTexture(scene.textures, LAMP_GLOW, [[26, 19, 0.06], [20, 15, 0.08], [13, 10, 0.13], [7, 5, 0.22]], [2, 1, 0.85]);
    addGlowTexture(scene.textures, BULB_GLOW, [[11, 9, 0.08], [7, 6, 0.14], [4, 3, 0.20]], [1, 1, 0.9]);
    addGlowTexture(scene.textures, FIRE_GLOW, [[48, 32, 0.07], [37, 25, 0.09], [26, 17, 0.12], [15, 10, 0.18]], [5, 3, 0.55]);
    const glows = { lamp: LAMP_GLOW, bulb: BULB_GLOW, fire: FIRE_GLOW };
    this.fixtures = lights.map((light) => {
      const texture = light.kind === "facade" ? light.texture : glows[light.kind];
      const sprite = scene.add.image(light.x, light.y, texture).setDepth(LIGHTING_DEPTH + 2);
      if (light.kind === "facade") sprite.setOrigin(0, 0);
      return sprite;
    });
    // Flames only burn after sunset, so they light up with the glows above the night tint.
    for (const light of lights) {
      if (light.kind !== "fire") continue;
      const flames = scene.add.image(light.x, light.y + 1, FLAMES_KEY, 0).setOrigin(0.5, 1).setDepth(LIGHTING_DEPTH + 2);
      this.fixtures.push(flames);
      this.flames.push(flames);
    }
  }

  resize(width: number, height: number) {
    // Cover the camera background at the map edges as well as the scrolling world.
    this.sunset.setPosition(width / 2, height / 2).setSize(width, height);
    this.night.setPosition(width / 2, height / 2).setSize(width, height);
  }

  update(elapsedMs: number, mode: TownLighting, reducedMotion: boolean) {
    const flameFrame = reducedMotion ? 0 : Math.floor(elapsedMs / FLAME_MS) % FLAMES.frames;
    if (flameFrame !== this.flameFrame) {
      this.flameFrame = flameFrame;
      for (const flames of this.flames) flames.setFrame(flameFrame);
    }
    const light = daylightAt(elapsedMs, mode, reducedMotion);
    if (this.last === light) return;
    this.last = light;
    this.sunset.setAlpha(light.warmth).setVisible(light.warmth > 0);
    this.night.setAlpha(light.shade).setVisible(light.shade > 0);
    for (const fixture of this.fixtures) fixture.setAlpha(light.glow).setVisible(light.glow > 0);
  }
}
