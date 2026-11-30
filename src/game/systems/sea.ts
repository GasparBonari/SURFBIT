import type Phaser from "phaser";
import { swellPixel } from "../art/swells";
import { TILE } from "../art/tiles";
import type { MapDef } from "../maps/types";
import type { Point } from "./collision";
import {
  alongCoast, breakingAt, coastOf, distanceFromShore, swellLift, swellsAt, type Coast,
} from "./swells";

/** Swells move in whole steps so the pixels stay crisp. */
const STEP_MS = 100;
/** Just above the shore overlay (0.5), under flat props (1) and footprints (3). */
const DEPTH = 0.6;
/** Pixels nearer the shore than this, or further out, never show a wave. */
const RANGE = { near: -10, far: 160 } as const;

/**
 * Swell sets rolling in from beyond the map: they grow, break and peel down
 * the coast, and run up the sand as whitewater. Surfers ask it when a wave
 * reaches them. Sea time follows the world clock and runs at a quarter speed
 * under reduced motion, like the water tiles.
 */
export class Sea {
  private readonly coast: Coast;
  private readonly texture: Phaser.Textures.CanvasTexture;
  private readonly image: Phaser.GameObjects.Image;
  private readonly frame: ImageData;
  private readonly words: Uint32Array;
  /** Every pixel a wave can reach: its index, map position, and distance from and along the shore. */
  private readonly cells: { index: Int32Array; x: Int16Array; y: Int16Array; distance: Float32Array; along: Float32Array };
  private readonly colors = new Map<string, number>();
  private time: number;
  private step = Number.NaN;
  private swells: number[] = [];

  /** A sea for maps whose coast the shore overlay draws, otherwise undefined. */
  static create(scene: Phaser.Scene, def: MapDef, elapsedMs: number): Sea | undefined {
    const coast = def.kind === "outdoor" ? coastOf(def.ground) : null;
    return coast ? new Sea(scene, def, coast, elapsedMs) : undefined;
  }

  private constructor(scene: Phaser.Scene, def: MapDef, coast: Coast, elapsedMs: number) {
    this.coast = coast;
    this.time = elapsedMs;
    const width = (def.ground[0]?.length ?? 0) * TILE;
    const top = Math.max(0, coast.points[1][1] - 2 * TILE);
    const height = def.ground.length * TILE - top;
    const key = `sea:${def.key}`;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const texture = scene.textures.createCanvas(key, width, height);
    if (!texture) throw new Error(`Could not create texture "${key}"`);
    this.texture = texture;
    this.frame = texture.context.createImageData(width, height);
    this.words = new Uint32Array(this.frame.data.buffer);
    const cells = { index: [] as number[], x: [] as number[], y: [] as number[], distance: [] as number[], along: [] as number[] };
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const point = { x: x + 0.5, y: top + y + 0.5 };
        const distance = distanceFromShore(coast, point);
        if (distance < RANGE.near || distance > RANGE.far) continue;
        cells.index.push(y * width + x);
        cells.x.push(x);
        cells.y.push(top + y);
        cells.distance.push(distance);
        cells.along.push(alongCoast(coast, point));
      }
    }
    this.cells = {
      index: Int32Array.from(cells.index),
      x: Int16Array.from(cells.x),
      y: Int16Array.from(cells.y),
      distance: Float32Array.from(cells.distance),
      along: Float32Array.from(cells.along),
    };
    this.image = scene.add.image(0, top, key).setOrigin(0, 0).setDepth(DEPTH);
  }

  update(delta: number, reduced: boolean) {
    this.time += delta * (reduced ? 0.25 : 1);
    const step = Math.floor(this.time / STEP_MS);
    if (step === this.step) return;
    this.step = step;
    this.swells = swellsAt(this.time, this.coast);
    this.draw(step);
  }

  /** Whether a breaking wave reaches the point now. */
  breakingAt(point: Point): boolean {
    return breakingAt(this.coast, this.swells, point);
  }

  /** How far a passing swell lifts something floating at the point. */
  lift(point: Point): number {
    return swellLift(this.coast, this.swells, point);
  }

  destroy() {
    this.image.destroy();
    this.texture.destroy();
  }

  private draw(step: number) {
    const { words, swells } = this;
    words.fill(0);
    const { index, x, y, distance, along } = this.cells;
    for (let cell = 0; cell < index.length; cell++) {
      const color = swellPixel(distance[cell], along[cell], swells, x[cell], y[cell], step);
      if (color) words[index[cell]] = this.pack(color);
    }
    this.texture.context.putImageData(this.frame, 0, 0);
    this.texture.refresh();
  }

  /** RGBA bytes in memory order, as one word on little-endian hardware (every browser target). */
  private pack(hex: string): number {
    let word = this.colors.get(hex);
    if (word === undefined) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      word = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      this.colors.set(hex, word);
    }
    return word;
  }
}
