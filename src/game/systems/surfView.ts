import type Phaser from "phaser";
import type { PlayerAppearance } from "@/state/playerAppearance";
import { buildSurfStanceSheet, CHAR_H, SURF_STANCES, SURFER_W, surferLook, type SurfStance } from "../art/characters";
import { P } from "../art/palette";
import { LIP_H, SPRAY_H, surfWaveColumn, WAVE_H } from "../art/surf";
import { TILE, WATER_FRAMES } from "../art/tiles";
import { TILESET_KEY } from "../textures";
import type { HazardKind, Ride } from "./surfRide";

const RIDER_KEY = "surf-rider";
const WAVE_KEY = "surf-wave";
const WATER_MS = 300;
/** The wave is repainted in steps so its pixels move crisply. */
const WAVE_STEP_MS = 90;
/** Painted beyond each side of the view so the camera can move between repaints. */
const MARGIN = 32;
const SPLASH_MS = 120;
const PUMP_MS = 260;
/** Foam left on the face behind the board. */
const TRAIL_MS = 1_100;
const TRAIL_EVERY_MS = 40;
/** Board tilt frames: level, nose up, nose down. */
const BOARD_FRAME = { level: 0, up: 1, down: 2 } as const;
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

/** Draws the player's surf look in each riding stance. */
function registerRider({ textures }: Phaser.Scene, appearance: PlayerAppearance) {
  if (textures.exists(RIDER_KEY)) textures.remove(RIDER_KEY);
  const texture = textures.addCanvas(RIDER_KEY, buildSurfStanceSheet(surferLook(appearance)));
  if (!texture) throw new Error(`Could not register texture "${RIDER_KEY}"`);
  SURF_STANCES.forEach((_, frame) => texture.add(frame, 0, frame * SURFER_W, 0, SURFER_W, CHAR_H));
}

/** Reuses the shared water tiles as tile-sprite frames. */
function registerWater({ textures }: Phaser.Scene) {
  const tiles = textures.get(TILESET_KEY);
  WATER_FRAMES.forEach((tile, index) => {
    if (!tiles.has(waterFrame(index))) tiles.add(waterFrame(index), 0, tile * TILE, 0, TILE, TILE);
  });
}

const hash = (a: number, b: number) => (((a * 73856093) ^ (b * 19349663)) >>> 0) % 97;

/** RGBA bytes in memory order, as one word on little-endian hardware (every browser target). */
function pack(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

/** The wave painted pixel by pixel into one canvas around the view, with the board's foam trail. */
class WaveCanvas {
  private readonly colors = new Map<string, number>();
  private texture?: Phaser.Textures.CanvasTexture;
  private image?: Phaser.GameObjects.Image;
  private frame?: ImageData;
  private words?: Uint32Array;
  private width = 0;
  private left = Number.NaN;
  private step = Number.NaN;

  constructor(private readonly scene: Phaser.Scene) {
    if (scene.textures.exists(WAVE_KEY)) scene.textures.remove(WAVE_KEY);
  }

  update(view: SurfViewRect, curlX: number, step: number, trail: readonly { x: number; y: number; age: number }[]) {
    const width = Math.ceil(view.width) + 2 * MARGIN;
    const viewLeft = Math.floor(view.left);
    const covered = viewLeft >= this.left + 4 && viewLeft + view.width <= this.left + this.width - 4;
    if (width <= this.width && covered && step === this.step) return;
    if (width > this.width) this.resize(width);
    const { words, frame, texture, image } = this;
    if (!words || !frame || !texture || !image) return;

    this.left = viewLeft - MARGIN;
    this.step = step;
    const height = WAVE_H + SPRAY_H;
    words.fill(0);
    for (let col = 0; col < this.width; col++) {
      const column = surfWaveColumn(this.left + col, curlX, step);
      for (let row = 0; row < height; row++) {
        const color = column(row - SPRAY_H);
        if (color) words[row * this.width + col] = this.pack(color);
      }
    }
    // Foam the board leaves on the face: bright where it just passed, thinning to lace.
    for (const { x, y, age } of trail) {
      const row = Math.round(y) + SPRAY_H;
      for (let dx = -1; dx <= 1; dx++) {
        const col = Math.round(x) + dx - this.left;
        if (col < 0 || col >= this.width || row < 0 || row + 1 >= height) continue;
        if (hash(col + this.left, row) / 97 < age) continue;
        words[row * this.width + col] = this.pack(age < 0.4 ? P.foam : P.foamShade);
        if (age < 0.3) words[(row + 1) * this.width + col] = this.pack(P.foamShade);
      }
    }
    texture.context.putImageData(frame, 0, 0);
    texture.refresh();
    image.setPosition(this.left, -SPRAY_H);
  }

  private resize(width: number) {
    const { textures, add } = this.scene;
    this.image?.destroy();
    if (textures.exists(WAVE_KEY)) textures.remove(WAVE_KEY);
    const texture = textures.createCanvas(WAVE_KEY, width, WAVE_H + SPRAY_H);
    if (!texture) throw new Error(`Could not create texture "${WAVE_KEY}"`);
    this.texture = texture;
    this.frame = texture.context.createImageData(width, WAVE_H + SPRAY_H);
    this.words = new Uint32Array(this.frame.data.buffer);
    this.image = add.image(0, -SPRAY_H, WAVE_KEY).setOrigin(0, 0).setDepth(1);
    this.width = width;
  }

  private pack(hex: string) {
    let word = this.colors.get(hex);
    if (word === undefined) {
      word = pack(hex);
      this.colors.set(hex, word);
    }
    return word;
  }
}

/** Renders a surf ride: open water, the painted wave, hazards and the rider. */
export class SurfView {
  private readonly water;
  private readonly wave;
  private readonly board;
  private readonly rider;
  private readonly spray;
  private readonly splash;
  private readonly hazards = new Map<number, Phaser.GameObjects.Image>();
  private readonly trail: { x: number; y: number; born: number }[] = [];
  private wipedOutAt?: number;

  constructor(private readonly scene: Phaser.Scene, appearance: PlayerAppearance) {
    registerRider(scene, appearance);
    registerWater(scene);
    const { add } = scene;
    this.water = add.tileSprite(0, 0, TILE, TILE, TILESET_KEY, waterFrame(0)).setOrigin(0, 0).setDepth(0);
    this.wave = new WaveCanvas(scene);
    this.board = add.image(0, 0, "surfBoard", BOARD_FRAME.level).setOrigin(0.5, 0.5);
    this.rider = add.image(0, 0, RIDER_KEY, 0).setOrigin(0.5, 1);
    this.spray = add.image(0, 0, "surfSpray", 0).setOrigin(1, 0.5).setVisible(false);
    this.splash = add.image(0, 0, "surfSplash", 0).setOrigin(0.5, 1).setVisible(false);
  }

  update(ride: Ride, view: SurfViewRect, time: number, reduced: boolean, steering: { x: number; y: number } | null) {
    const frame = Math.floor(time / (reduced ? 4 * WATER_MS : WATER_MS)) % 4;
    const left = Math.floor(view.left);
    const width = Math.ceil(view.width) + 1;
    setTiles(this.water, left - TILE, Math.floor(view.top) - TILE, width + 2 * TILE, Math.ceil(view.height) + 2 * TILE);
    if (this.water.frame.name !== waterFrame(frame)) this.water.setFrame(waterFrame(frame));

    this.updateTrail(ride, time, reduced);
    const step = Math.floor(time / (reduced ? 4 * WAVE_STEP_MS : WAVE_STEP_MS));
    const trail = this.trail.map(({ x, y, born }) => ({ x, y, age: (time - born) / TRAIL_MS }));
    this.wave.update(view, ride.curlX, step, trail);

    this.updateHazards(ride, time, reduced, frame);
    this.updateRider(ride, time, reduced, steering);
  }

  private updateTrail(ride: Ride, time: number, reduced: boolean) {
    while (this.trail.length && time - this.trail[0].born > TRAIL_MS) this.trail.shift();
    if (reduced || ride.end) {
      this.trail.length = 0;
      return;
    }
    const last = this.trail.at(-1);
    if (last && time - last.born < TRAIL_EVERY_MS) return;
    this.trail.push({ x: ride.x - 12, y: LIP_H + ride.y + 4, born: time });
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

  /**
   * Crouches and pumps along the wave, leans back and lifts the nose to climb
   * or stall, and drives forward with the nose down to drop down the face.
   */
  private stance(time: number, reduced: boolean, steering: { x: number; y: number } | null) {
    const pump = (ms: number) => !reduced && Math.floor(time / ms) % 2 === 1;
    const { x = 0, y = 0 } = steering ?? {};
    if (y < -0.3) return { stance: "climb", board: BOARD_FRAME.up } as const;
    if (y > 0.3) return { stance: "drop", board: BOARD_FRAME.down } as const;
    if (x < -0.3) return { stance: "stall", board: BOARD_FRAME.up } as const;
    const fast = x > 0.3;
    const stance: SurfStance = pump(fast ? PUMP_MS / 2 : PUMP_MS) ? "pump" : "ride";
    return { stance, board: BOARD_FRAME.level } as const;
  }

  private updateRider(ride: Ride, time: number, reduced: boolean, steering: { x: number; y: number } | null) {
    const x = Math.round(ride.x);
    const y = Math.round(LIP_H + ride.y);
    const wipedOut = ride.end === "caught" || ride.end === "rock";

    if (wipedOut) {
      this.wipedOutAt ??= time;
      const step = reduced ? 2 : Math.min(2, Math.floor((time - this.wipedOutAt) / SPLASH_MS));
      this.board.setPosition(x, y).setDepth(THINGS_DEPTH + y).setFrame(BOARD_FRAME.level);
      this.rider.setVisible(false);
      this.spray.setVisible(false);
      this.splash.setVisible(true).setPosition(x, y + 4).setDepth(THINGS_DEPTH + y + 1).setFrame(step);
      return;
    }

    const { stance, board } = this.stance(time, reduced, steering);
    // The board sinks a pixel as the rider pumps down on it.
    const sink = stance === "pump" ? 1 : 0;
    this.board.setPosition(x, y + sink).setDepth(THINGS_DEPTH + y).setFrame(board);
    this.rider.setVisible(true).setPosition(x, y + 3 + sink).setDepth(THINGS_DEPTH + y + 0.5)
      .setFrame(SURF_STANCES.indexOf(stance));
    const carving = steering !== null && (steering.x !== 0 || steering.y !== 0);
    const spraying = !reduced && carving;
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
