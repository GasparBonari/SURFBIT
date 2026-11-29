import type Phaser from "phaser";
import type { PlayerAppearance } from "@/state/playerAppearance";
import { buildCharacterSheet, CHAR_H, CHAR_W, DIRS, surferLook } from "../art/characters";
import { CURL_W, LIP_H, WAVE_H } from "../art/surf";
import { TILE, WATER_FRAMES } from "../art/tiles";
import { TILESET_KEY } from "../textures";
import type { HazardKind, Ride } from "./surfRide";

const RIDER_KEY = "surf-rider";
const RIDER_FRAME = DIRS.indexOf("right") * 3;
const WATER_MS = 300;
const SPLASH_MS = 120;
const THINGS_DEPTH = 10;
const waterFrame = (index: number) => `surf-water-${index}`;

const HAZARDS: Record<HazardKind, { texture: string; originY: number }> = {
  token: { texture: "surfToken", originY: 0.5 },
  rock: { texture: "surfRock", originY: 0.8 },
  kelp: { texture: "surfKelp", originY: 0.5 },
};

export interface SurfViewRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Draws the player's surf look into a canvas texture with the usual 16 × 32 frames. */
function registerRider({ textures }: Phaser.Scene, appearance: PlayerAppearance) {
  if (textures.exists(RIDER_KEY)) textures.remove(RIDER_KEY);
  const sheet = buildCharacterSheet(surferLook(appearance));
  const texture = textures.addCanvas(RIDER_KEY, sheet);
  if (!texture) throw new Error(`Could not register texture "${RIDER_KEY}"`);
  for (let frame = 0; frame < 3 * DIRS.length; frame++) {
    texture.add(frame, 0, (frame % 3) * CHAR_W, Math.floor(frame / 3) * CHAR_H, CHAR_W, CHAR_H);
  }
}

/** Reuses the shared water tiles as tile-sprite frames. */
function registerWater({ textures }: Phaser.Scene) {
  const tiles = textures.get(TILESET_KEY);
  WATER_FRAMES.forEach((tile, index) => {
    if (!tiles.has(waterFrame(index))) tiles.add(waterFrame(index), 0, tile * TILE, 0, TILE, TILE);
  });
}

/** Renders a surf ride: open water, the wave face, whitewater behind the curl, hazards and the rider. */
export class SurfView {
  private readonly water;
  private readonly face;
  private readonly whitewater;
  private readonly curl;
  private readonly board;
  private readonly rider;
  private readonly spray;
  private readonly splash;
  private readonly hazards = new Map<number, Phaser.GameObjects.Image>();
  private wipedOutAt?: number;

  constructor(private readonly scene: Phaser.Scene, appearance: PlayerAppearance) {
    registerRider(scene, appearance);
    registerWater(scene);
    const { add } = scene;
    this.water = add.tileSprite(0, 0, TILE, TILE, TILESET_KEY, waterFrame(0)).setOrigin(0, 0).setDepth(0);
    this.face = add.tileSprite(0, 0, TILE, WAVE_H, "surfWave", 0).setOrigin(0, 0).setDepth(1);
    this.whitewater = add.tileSprite(0, 0, TILE, WAVE_H, "surfWhitewater", 0).setOrigin(0, 0).setDepth(2);
    this.curl = add.image(0, 0, "surfCurl", 0).setOrigin(0, 0).setDepth(3);
    this.board = add.image(0, 0, "surfBoard").setOrigin(0.5, 0.5);
    this.rider = add.image(0, 0, RIDER_KEY, RIDER_FRAME).setOrigin(0.5, 1);
    this.spray = add.image(0, 0, "surfSpray", 0).setOrigin(1, 0.5).setVisible(false);
    this.splash = add.image(0, 0, "surfSplash", 0).setOrigin(0.5, 1).setVisible(false);
  }

  update(ride: Ride, view: SurfViewRect, time: number, reduced: boolean, steering: { x: number; y: number } | null) {
    const frame = Math.floor(time / (reduced ? 4 * WATER_MS : WATER_MS)) % 4;
    const left = Math.floor(view.left);
    const width = Math.ceil(view.width) + 1;

    setTiles(this.water, left - TILE, Math.floor(view.top) - TILE, width + 2 * TILE, Math.ceil(view.height) + 2 * TILE);
    if (this.water.frame.name !== waterFrame(frame)) this.water.setFrame(waterFrame(frame));
    setTiles(this.face, left, 0, width, WAVE_H, frame);

    const curlLeft = Math.round(ride.curlX) - CURL_W;
    this.whitewater.setVisible(curlLeft > left);
    if (curlLeft > left) setTiles(this.whitewater, left, 0, curlLeft - left, WAVE_H, frame);
    this.curl.setPosition(curlLeft, 0).setFrame(frame);

    this.updateHazards(ride, time, reduced, frame);
    this.updateRider(ride, time, reduced, steering);
  }

  private updateHazards(ride: Ride, time: number, reduced: boolean, frame: number) {
    const live = new Set<number>();
    for (const hazard of ride.hazards) {
      live.add(hazard.id);
      let sprite = this.hazards.get(hazard.id);
      if (!sprite) {
        const { texture, originY } = HAZARDS[hazard.kind];
        sprite = this.scene.add.image(hazard.x, LIP_H + hazard.y, texture, 0).setOrigin(0.5, originY);
        sprite.setDepth(THINGS_DEPTH + LIP_H + hazard.y);
        this.hazards.set(hazard.id, sprite);
      }
      if (hazard.kind === "token") {
        sprite.setVisible(!hazard.hit).setFrame(reduced ? 0 : Math.floor(time / 150) % 4);
      } else {
        sprite.setFrame(frame % 2);
      }
    }
    for (const [id, sprite] of this.hazards) {
      if (live.has(id)) continue;
      sprite.destroy();
      this.hazards.delete(id);
    }
  }

  private updateRider(ride: Ride, time: number, reduced: boolean, steering: { x: number; y: number } | null) {
    const x = Math.round(ride.x);
    const y = Math.round(LIP_H + ride.y);
    const wipedOut = ride.end === "caught" || ride.end === "rock";
    this.board.setPosition(x, y).setDepth(THINGS_DEPTH + y);

    if (wipedOut) {
      this.wipedOutAt ??= time;
      const step = reduced ? 2 : Math.min(2, Math.floor((time - this.wipedOutAt) / SPLASH_MS));
      this.rider.setVisible(false);
      this.spray.setVisible(false);
      this.splash.setVisible(true).setPosition(x, y + 4).setDepth(THINGS_DEPTH + y + 1).setFrame(step);
      return;
    }

    const carving = steering !== null && (steering.x !== 0 || steering.y !== 0);
    this.rider.setVisible(true).setPosition(x, y + 2).setDepth(THINGS_DEPTH + y + 0.5)
      .setFrame(RIDER_FRAME + (carving ? 1 : 0));
    const spraying = !reduced && steering !== null;
    this.spray.setVisible(spraying);
    if (spraying) this.spray.setPosition(x - 12, y + 1).setDepth(THINGS_DEPTH + y).setFrame(Math.floor(time / 90) % 3);
  }
}

/** Positions a tile sprite so its pattern stays anchored to world coordinates. */
function setTiles(
  sprite: Phaser.GameObjects.TileSprite, x: number, y: number, width: number, height: number, frame?: number,
) {
  sprite.setPosition(x, y);
  if (sprite.width !== width || sprite.height !== height) sprite.setSize(width, height);
  sprite.setTilePosition(x, y);
  if (frame !== undefined && String(sprite.frame.name) !== String(frame)) sprite.setFrame(frame);
}
