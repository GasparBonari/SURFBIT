import { BREAK_DISTANCE, FACE, LEAN, SURGE_MS, SWELL_SPEED } from "../systems/swells";
import { P } from "./palette";

/** Swells show from this far out, then grow as they near the break. */
const VISIBLE = 150;
/** Travel past the break (px) for the lip to cover the face. */
const CURL = 14;
/** How far up the wet sand the whitewater runs. */
const RUN_UP = 3;

const hash = (a: number, b: number) => (((a * 73856093) ^ (b * 19349663)) >>> 0) % 97;
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
/** 0 below `from`, 1 above `to`, easing in between. */
function ease(from: number, to: number, value: number) {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/**
 * The shape of a wave where its crest is `front` px from the shore. Every
 * part changes smoothly with how far past the break it is (`broken`, negative
 * on the shoulder), so the shoulder, curl, barrel and whitewater read as one
 * wave peeling down the coast rather than separate pieces.
 */
function profile(front: number) {
  const broken = BREAK_DISTANCE - front;
  const height = clamp01((VISIBLE - front) / (VISIBLE - BREAK_DISTANCE));
  // Whitewater loses height as it nears the beach.
  const settle = clamp01((front - FACE) / (BREAK_DISTANCE - FACE));
  const face = FACE * height ** 1.5 * (0.35 + 0.65 * settle);
  return {
    broken,
    height,
    face,
    /** How far the foam reaches down the face from the crest. */
    lip: face * ease(-6, CURL, broken),
    /** Foam (or the crest line) seaward of the crest. */
    back: 0.6 + 4 * ease(-8, CURL + 6, broken) * (0.4 + 0.6 * settle),
    /** Darkness of the barrel under the lip: deepest just past the break. */
    barrel: ease(-10, 0, broken) * (1 - ease(4, CURL + 6, broken)),
    /** Whiteness of the crest and foam: the crest feathers before it breaks; old whitewater thins. */
    foam: ease(-16, 0, broken) * (1 - 0.45 * ease(CURL, 90, broken)),
    /** Lace left behind the whitewater. */
    trail: 7 * ease(0, CURL + 8, broken) * (0.5 + 0.5 * settle),
  };
}

function foamPixel(density: number, edge: boolean, noise: number): string | undefined {
  if (noise < density * (edge ? 0.55 : 1)) return P.foam;
  if (density > 0.2) return P.foamShade;
  return P.waterLight;
}

/**
 * One wave's color at a pixel `distance` px from the shore, given its crest's
 * distance there. `behind` is how far seaward of the crest the pixel lies;
 * the face is the side toward the beach.
 */
function wavePixel(front: number, distance: number, x: number, y: number, step: number): string | undefined {
  const shape = profile(front);
  if (shape.height <= 0) return undefined;
  const { face, lip, back, barrel, foam, trail, height, broken } = shape;
  const behind = distance - front;
  const noise = hash(x + (step >> 2), y) / 97;

  // Once the foam's leading edge reaches the beach it slides up the wet sand and the rest fades out.
  const landed = lip - front;
  if (landed >= 0) {
    const since = landed / SWELL_SPEED * 1000;
    if (since > SURGE_MS) return undefined;
    if (distance < 0) {
      const reach = RUN_UP * Math.sin(Math.PI * since / SURGE_MS);
      if (distance < -reach - 1 || distance >= -reach + 1) return undefined;
      return noise < 0.4 ? P.foam : noise < 0.7 ? P.foamShade : undefined;
    }
    if (behind >= back || noise < since / SURGE_MS) return undefined;
    return noise < 0.6 ? P.foamShade : P.foam;
  }

  if (behind < -face - 1 || behind > back + Math.max(trail, 3)) return undefined;
  // Crest and foam: from the leading edge of the lip back to the seaward edge.
  if (behind >= -lip && behind < back) {
    const edge = behind < -lip + 1 || behind >= back - 1;
    return foamPixel(foam, edge, noise);
  }
  // The open face under the lip: a barrel shadow at the top, lit water, then the trough.
  if (behind >= -face && behind < -lip) {
    const down = (-lip - behind) / Math.max(1, face - lip);
    const shadow = barrel * 0.85;
    if (down < shadow - 0.15) return P.waterDeeper;
    if (down < shadow) return (x + y) % 2 ? P.waterDeeper : P.waterDeep;
    if (down < 0.45) return P.waterLight;
    if (down < 0.75) return (x + y) % 2 ? P.waterLight : P.water;
    return height > 0.3 ? P.waterDeep : undefined;
  }
  if (behind >= -face - 1 && behind < -face) return height > 0.4 && (x + y) % 2 ? P.waterDeep : undefined;
  // Seaward: lace trailing the whitewater, or the gentle back of an unbroken swell.
  const past = behind - back;
  if (trail > 0 && past < trail && noise < 0.35 * (1 - past / trail)) return P.foamShade;
  const swell = 3 * height * (1 - ease(0, CURL, broken));
  if (past < swell) return (x + y) % 2 ? P.waterLight : undefined;
  return undefined;
}

/**
 * The sea's color at a pixel `distance` px from the shore and `along` px down
 * the coast, or undefined to leave the water below showing. `swells` are the
 * crests' distances at the top of the coast (see `swellsAt`); `step` stirs
 * the foam as it rolls.
 */
export function swellPixel(
  distance: number, along: number, swells: readonly number[], x: number, y: number, step: number,
): string | undefined {
  for (const base of swells) {
    const color = wavePixel(base + LEAN * along, distance, x, y, step);
    if (color) return color;
  }
  return undefined;
}
