import { rng } from "../art/canvas";
import { CARRY_ITEMS, WORK_ITEMS, type Dir } from "../art/characters";
import { PROPS, type PropSpec } from "../art/props";
import { shoreline } from "../art/shore";
import { LEGEND, planterTile, T, TILE } from "../art/tiles";
import type { Point } from "../systems/collision";
import { findPath, tileCenter } from "../systems/pathfinding";
import { alongCoast, coastOf, onBreakLine } from "../systems/swells";
import { runsAt, stopGoal } from "../systems/routine";
import { TIMES_OF_DAY, type MapDef, type MapObject } from "./types";

interface Footprint {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getFootprint(object: MapObject): Footprint {
  if (object.type === "building") return object;
  if (object.type === "npc") return { x: object.x, y: object.y, w: 1, h: 1 };

  const prop: PropSpec = PROPS[object.prop];
  const { w, h } = prop.foot ?? { w: Math.ceil(prop.w / TILE), h: 1 };
  return { x: object.x, y: object.y - h + 1, w, h };
}

function containsTile(footprint: Footprint, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y)
    && x >= footprint.x && x < footprint.x + footprint.w
    && y >= footprint.y && y < footprint.y + footprint.h;
}

const WALL_TRIM: Partial<Record<string, number>> = { M: T.wallWoodTrim, G: T.wallSageTrim, W: T.wallCreamTrim };
const FLOORS = new Set(["_", "o", "d", "D"]);
const FORWARD: Record<Dir, readonly [number, number]> = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};

export function buildGround(def: MapDef): number[][] {
  // A coast the shore overlay can draw brings its own wet sand, so the sand tiles stay dry.
  const smoothShore = shoreline(def.ground) !== null;
  return def.ground.map((row, y) => Array.from(row, (tile, x) => {
    const below = def.ground[y + 1]?.[x];
    const above = def.ground[y - 1]?.[x];
    const west = row[x - 1];
    const east = row[x + 1];
    if (tile === "." && !smoothShore) {
      const eastWater = east === "~";
      // A diagonal foam corner sits east when that water tile also has land to its north.
      const cornerEast = eastWater && def.ground[y - 1]?.[x + 1] !== undefined && def.ground[y - 1][x + 1] !== "~";
      if (below === "~") return cornerEast ? T.sandWetCorner : eastWater ? T.sandWetSouthEast : T.sandWet;
      if (eastWater) return T.sandWetEast;
    }
    if (tile === '"' && below !== undefined && below !== '"') return T.grassEdge;
    if (tile === "P") {
      const rim = (neighbour: string | undefined) => neighbour !== "P";
      return planterTile(
        (rim(above) ? 1 : 0) | (rim(east) ? 2 : 0) | (rim(below) ? 4 : 0) | (rim(west) ? 8 : 0),
      );
    }
    if (tile === "S") {
      const face = above === "S";
      if (west !== undefined && west !== "S") return face ? T.retainingWallFaceEndW : T.retainingWallEndW;
      if (east !== undefined && east !== "S") return face ? T.retainingWallFaceEndE : T.retainingWallEndE;
      return face ? T.retainingWallFace : T.retainingWall;
    }
    const trim = WALL_TRIM[tile];
    if (trim !== undefined && below !== undefined && FLOORS.has(below)) {
      return trim;
    }
    if (tile === "D") {
      const edgeW = west !== "D";
      const edgeE = east !== "D";
      return edgeW && edgeE ? T.matWE : edgeW ? T.matW : edgeE ? T.matE : T.mat;
    }
    if (tile === "s" && above === "d") return T.deckStairs;
    if (tile === "~") {
      const northLand = above !== undefined && above !== "~";
      const westLand = west !== undefined && west !== "~";
      if (northLand && westLand) return T.foamCorner0;
      if (northLand) return T.foam0;
      if (westLand) return T.foamWest0;
      if (above === "~" && west === "~" && def.ground[y - 1][x - 1] !== "~") return T.foamInner0;
    }
    if (tile === "#") return (x + y) % 2 === 0 ? T.plaza0 : T.plaza1;

    const { tiles } = LEGEND[tile];
    if (tiles.length === 1) return T[tiles[0]];

    const seed = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
    return T[tiles[Math.floor(rng(seed)() * tiles.length)]];
  }));
}

export function buildBlocked(def: MapDef): boolean[][] {
  const blocked = def.ground.map((row) => Array.from(row, (tile) => LEGEND[tile].solid === true));

  for (const object of def.objects) {
    if (object.type === "npc") continue;
    if (object.type !== "building") {
      const prop: PropSpec = PROPS[object.prop];
      if (!prop.solid) continue;
    }

    const footprint = getFootprint(object);
    for (let y = footprint.y; y < footprint.y + footprint.h; y++) {
      for (let x = footprint.x; x < footprint.x + footprint.w; x++) {
        if (object.type === "building" && x === object.door.x && y === object.door.y) continue;
        blocked[y][x] = true;
      }
    }
  }

  return blocked;
}

/**
 * Whether a straight paddle between two tile centers stays on water, apart
 * from the sand tile at the water's edge where a surf session starts and ends.
 */
export function paddlesOverWater(ground: readonly string[], from: Point, to: Point, edge: Point): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 4));
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    const x = Math.floor(from.x + 0.5 + (to.x - from.x) * t);
    const y = Math.floor(from.y + 0.5 + (to.y - from.y) * t);
    if (x === edge.x && y === edge.y) continue;
    if (ground[y]?.[x] !== "~") return false;
  }
  return true;
}

export function validateMap(def: MapDef): void {
  const map = `Map "${def.key}"`;
  const width = def.ground[0]?.length ?? 0;
  if (width === 0) throw new Error(`${map} must have a nonempty ground grid`);

  for (const [y, row] of def.ground.entries()) {
    if (row.length !== width) throw new Error(`${map} row ${y} must have ${width} tiles`);
    for (const [x, tile] of Array.from(row).entries()) {
      if (!LEGEND[tile]) throw new Error(`${map} has unknown tile ${JSON.stringify(tile)} at (${x}, ${y})`);
    }
  }

  const bounds = { x: 0, y: 0, w: width, h: def.ground.length };
  for (const object of def.objects) {
    const footprint = getFootprint(object);
    const name = object.type === "building" || object.type === "npc" ? object.id : object.prop;
    if (
      footprint.w < 1 || footprint.h < 1
      || !containsTile(bounds, footprint.x, footprint.y)
      || !containsTile(bounds, footprint.x + footprint.w - 1, footprint.y + footprint.h - 1)
    ) {
      throw new Error(`${map} object "${name}" is out of bounds at (${object.x}, ${object.y})`);
    }

    if (object.type === "building" && !containsTile(footprint, object.door.x, object.door.y)) {
      throw new Error(`${map} building "${name}" has a door outside its footprint`);
    }
  }

  const blocked = buildBlocked(def);
  const coast = coastOf(def.ground);
  const seatFits = (x: number, y: number, seat: { x: number; y: number }) => {
    const onFurniture = def.objects.some((prop) => {
      if (prop.type !== "prop") return false;
      const spec: PropSpec = PROPS[prop.prop];
      return spec.solid && containsTile(getFootprint(prop), x, y);
    });
    return onFurniture && [seat.x, seat.y].every((offset) => Number.isInteger(offset) && Math.abs(offset) <= TILE / 2);
  };
  const npcIds = new Set<string>();
  const npcHomes = new Set<string>();
  for (const object of def.objects) {
    if (object.type !== "npc") continue;
    const { id, x, y, seat } = object;
    const home = `${x},${y}`;
    if (npcIds.has(id)) throw new Error(`${map} has duplicate NPC id "${id}"`);
    if (npcHomes.has(home) || (blocked[y][x] && !seat)) {
      throw new Error(`${map} NPC "${id}" is blocked at (${x}, ${y})`);
    }
    if (seat && (!seatFits(x, y, seat) || object.behavior !== "idle" || !object.facing)) {
      throw new Error(`${map} NPC "${id}" needs a stationary seat on solid furniture with a facing`);
    }
    if ((object.behavior === "routine") !== Boolean(object.routine)) {
      throw new Error(`${map} NPC "${id}" needs a routine exactly when its behavior is "routine"`);
    }
    npcIds.add(id);
    npcHomes.add(home);
  }

  const spawnTiles = new Set(Object.values(def.spawns).map(({ x, y }) => `${x},${y}`));
  // Building doors and the tiles of enter and exit props, where an NPC can go out of sight.
  const doorways = new Set<string>();
  for (const object of def.objects) {
    if (object.type === "building") doorways.add(`${object.door.x},${object.door.y}`);
    if (object.type !== "prop" || (object.interact?.kind !== "enter" && object.interact?.kind !== "exit")) continue;
    const { x, y, w, h } = getFootprint(object);
    for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) doorways.add(`${col},${row}`);
  }
  const routines = new Map(def.objects.flatMap((object) =>
    object.type === "npc" && object.routine ? [[object.id, object.routine] as const] : []));
  for (const object of def.objects) {
    if (object.type !== "npc" || !object.routine) continue;
    const { id, routine } = object;
    if (routine.length < 2 || object.seat) throw new Error(`${map} NPC "${id}" needs at least two stops and a standing home`);
    const missing = TIMES_OF_DAY.find((time) => !routine.some(({ times }) => runsAt(times, time)));
    if (missing) throw new Error(`${map} NPC "${id}" needs a stop for ${missing}`);
    const otherHomes = new Set([...npcHomes].filter((home) => home !== `${object.x},${object.y}`));
    for (const [index, stop] of routine.entries()) {
      const label = `${map} NPC "${id}" stop ${index + 1}`;
      const { x, y, action, facing, seat, item, sign, afterLeaves } = stop;
      if (!containsTile(bounds, x, y)) throw new Error(`${label} is out of bounds at (${x}, ${y})`);
      if (!(stop.seconds > 0)) throw new Error(`${label} needs a positive duration`);
      if (stop.times?.length === 0) throw new Error(`${label} needs at least one time of day`);
      if (!facing && action !== "look-around" && action !== "leave") throw new Error(`${label} needs a facing`);
      if (action === "leave" && !doorways.has(`${x},${y}`)) throw new Error(`${label} needs a doorway to leave through`);
      if (action === "work") {
        if (!WORK_ITEMS.some((tool) => tool === item)) throw new Error(`${label} needs a work item`);
      } else if (item && (!(action === "stand" || action === "leave") || !CARRY_ITEMS.some((carry) => carry === item))) {
        throw new Error(`${label} can only take a carry item to a stand or leave stop`);
      }
      if (item && action !== "leave" && (doorways.has(`${x},${y}`) || def.objects.some((target) =>
        (target.type === "display" || target.type === "prop" && target.interact)
        && containsTile(getFootprint(target), x, y)))) {
        throw new Error(`${label} must keep doors, displays and signs clear`);
      }
      if (item === "placard" ? !sign : Boolean(sign)) throw new Error(`${label} needs a sign target exactly when turning a placard`);
      if (sign && facing) {
        const [dx, dy] = FORWARD[facing];
        if (sign.x !== x + dx || sign.y !== y + dy || !def.objects.some((target) =>
          target.type === "prop" && target.prop === "doorPlacard" && target.x === sign.x && target.y === sign.y)) {
          throw new Error(`${label} must face an adjacent door placard`);
        }
      }
      if (facing && (item === "stock" || item === "cloth")) {
        const [dx, dy] = FORWARD[facing];
        const hasTarget = def.objects.some((target) => (
          item === "stock" ? target.type === "display"
            : target.type === "prop" && (target.prop === "cafeTable" || target.prop === "coffeeTable")
        ) && containsTile(getFootprint(target), x + dx, y + dy));
        if (!hasTarget) throw new Error(`${label} must face an adjacent ${item === "stock" ? "display" : "table"}`);
      }
      if (afterLeaves) {
        const guest = afterLeaves === id ? undefined : routines.get(afterLeaves);
        const canWait = guest && (stop.times ?? TIMES_OF_DAY).every((time) =>
          guest.filter(({ times }) => runsAt(times, time)).every(({ action }) => action === "leave"));
        if (action !== "work" || !canWait) throw new Error(`${label} must wait for a guest scheduled to leave`);
      }
      if (action === "wax" && facing) {
        // The board lies beside the knees, where the waxer faces.
        const board = { x: x + (facing === "left" ? -1 : facing === "right" ? 1 : 0), y: y + (facing === "down" ? 1 : 0) };
        if (facing === "up" || !containsTile(bounds, board.x, board.y) || blocked[board.y][board.x]) {
          throw new Error(`${label} needs open ground to the left, right or below for the board`);
        }
      }
      const { lineup, ride } = stop;
      if (action === "surf" ? !(lineup && ride) : Boolean(lineup || ride)) {
        throw new Error(`${label} needs a lineup and a ride exactly when it surfs`);
      }
      if (lineup && ride) {
        const swims = [[stop, lineup], [lineup, ride], [ride, lineup], [ride, stop]] as const;
        if (swims.some(([from, to]) => !paddlesOverWater(def.ground, from, to, stop))) {
          throw new Error(`${label} needs open water in straight lines between the sand, the lineup and the ride`);
        }
        // Where swells roll in, surfers wait where they break and ride the way the break peels.
        const [start, end] = [tileCenter(lineup), tileCenter(ride)];
        if (coast && (!onBreakLine(coast, start) || !onBreakLine(coast, end) || alongCoast(coast, end) <= alongCoast(coast, start))) {
          throw new Error(`${label} needs its lineup and ride on the break line, riding down the coast`);
        }
      }
      if (action === "sit" || action === "watch") {
        if (!seat || !seatFits(x, y, seat) || otherHomes.has(`${x},${y}`)) {
          throw new Error(`${label} needs a free seat on solid furniture`);
        }
        if (action === "watch" && !def.objects.some((tower) =>
          tower.type === "prop" && tower.prop === "tower" && tower.x === x && tower.y === y)) {
          throw new Error(`${label} must watch from the tower`);
        }
      } else if (seat || blocked[y][x] || spawnTiles.has(`${x},${y}`) || otherHomes.has(`${x},${y}`)) {
        throw new Error(`${label} is blocked at (${x}, ${y})`);
      }
      const goal = stopGoal(stop, blocked);
      if (!findPath(blocked, object, (tile) => goal(tile) && !spawnTiles.has(`${tile.x},${tile.y}`))) {
        throw new Error(`${label} cannot be reached from home`);
      }
    }
  }

  const conversationSpeakers = new Set<string>();
  for (const { times = TIMES_OF_DAY, turns: conversation } of def.conversations ?? []) {
    if (times.length === 0) throw new Error(`${map} conversations need at least one time of day`);
    const speakers = new Set(conversation.map(({ speaker }) => speaker));
    if (speakers.size < 2 || conversation.some(({ text }) => text !== undefined && !text.trim())) {
      throw new Error(`${map} conversations need at least two speakers and nonempty turns`);
    }
    if (conversation.some(({ text, emote }) => (text === undefined) === (emote === undefined))) {
      throw new Error(`${map} conversation turns need either text or an emote`);
    }
    if (!conversation.some(({ text }) => text)) throw new Error(`${map} conversations need at least one line of text`);
    for (const speaker of speakers) {
      if (!npcIds.has(speaker)) throw new Error(`${map} has unknown conversation speaker "${speaker}"`);
      for (const time of times) {
        if (conversationSpeakers.has(`${speaker}@${time}`)) {
          throw new Error(`${map} NPC "${speaker}" has more than one conversation at ${time}`);
        }
        conversationSpeakers.add(`${speaker}@${time}`);
        const routine = routines.get(speaker);
        if (routine && !routine.some((stop) => stop.action !== "leave" && runsAt(stop.times, time))) {
          throw new Error(`${map} NPC "${speaker}" is away for their conversation at ${time}`);
        }
      }
    }
  }

  for (const [name, { x, y }] of Object.entries(def.spawns)) {
    if (!containsTile(bounds, x, y)) throw new Error(`${map} spawn "${name}" is out of bounds at (${x}, ${y})`);
    if (blocked[y][x] || npcHomes.has(`${x},${y}`)) throw new Error(`${map} spawn "${name}" is blocked at (${x}, ${y})`);
  }
}
