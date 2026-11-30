import { describe, expect, it } from "vitest";
import { CATALOG } from "../../commerce/mock/catalog";
import { buildBlocked, getFootprint, validateMap } from "./build";
import { MAPS } from "./index";
import { runsAt } from "../systems/routine";
import type { MapDef, MapObject, TimeOfDay } from "./types";

const shops = ["boards", "wear", "gear", "goods", "workshop", "beach-club"] as const;

function reachableFromSpawn(def: MapDef, spawn: string) {
  const blocked = buildBlocked(def);
  for (const object of def.objects) {
    if (object.type === "npc") blocked[object.y][object.x] = true;
  }
  const queue: { x: number; y: number }[] = [def.spawns[spawn]];
  const visited = new Set<string>();

  for (let i = 0; i < queue.length; i++) {
    const { x, y } = queue[i];
    const key = `${x},${y}`;
    if (visited.has(key) || blocked[y]?.[x] !== false) continue;
    visited.add(key);
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      queue.push({ x: x + dx, y: y + dy });
    }
  }

  return (x: number, y: number) => visited.has(`${x},${y}`);
}

type NpcDef = Extract<MapObject, { type: "npc" }>;

/** Out in the map at that time rather than behind a door. */
function outAt(npc: NpcDef, time: TimeOfDay) {
  return !npc.routine || npc.routine.some((stop) => stop.action !== "leave" && runsAt(stop.times, time));
}

describe("day and night schedules", () => {
  it.each(Object.keys(MAPS))("keeps someone to talk to at night in %s", async (key) => {
    const def = await MAPS[key as keyof typeof MAPS]();
    const speakers = new Set(def.conversations?.flatMap(({ turns }) => turns.map(({ speaker }) => speaker)));
    const talkers = def.objects.filter((object): object is NpcDef =>
      object.type === "npc" && (Boolean(object.lines?.length) || speakers.has(object.id)));
    expect(talkers.filter((npc) => outAt(npc, "night")).length).toBeGreaterThan(0);
  });

  it("keeps every shopkeeper and club host at the counter at all times", async () => {
    for (const shop of shops) {
      const staff = (await MAPS[shop]()).objects.filter((object): object is NpcDef =>
        object.type === "npc" && Boolean(object.lines?.length));
      expect(staff.length, shop).toBeGreaterThan(0);
      for (const npc of staff) expect(npc.behavior, `${shop} ${npc.name}`).toBe("idle");
    }
  });

  it("sends most townsfolk home through a door at night and out again by day", async () => {
    const townsfolk = (await MAPS.town()).objects.filter((object): object is NpcDef => object.type === "npc");
    const home = townsfolk.filter((npc) => !outAt(npc, "night"));
    expect(home.length).toBeGreaterThan(townsfolk.length / 2);
    for (const npc of townsfolk) expect(outAt(npc, "day"), npc.name).toBe(true);
  });
});

describe("surf life on the beach", () => {
  it("has a surfer and a board waxer by day, and a guitarist with company at the night fire", async () => {
    const town = await MAPS.town();
    const townsfolk = town.objects.filter((object): object is NpcDef => object.type === "npc");
    const doing = (action: string, time: TimeOfDay) => townsfolk.filter((npc) =>
      npc.routine?.some((stop) => stop.action === action && runsAt(stop.times, time)));
    expect(doing("surf", "day").length).toBeGreaterThan(0);
    expect(doing("wax", "day").length).toBeGreaterThan(0);

    const fire = town.objects.find((object) => object.type === "prop" && object.prop === "firePit");
    if (!fire) throw new Error("Missing the beach fire");
    const atFire = doing("sit", "night").filter((npc) => npc.routine?.some((stop) => stop.action === "sit"
      && runsAt(stop.times, "night") && Math.abs(stop.x - fire.x) + Math.abs(stop.y - fire.y) <= 2));
    expect(atFire.length).toBeGreaterThanOrEqual(3);
    expect(atFire.some((npc) => npc.look.guitar)).toBe(true);
  });
});

describe("shop interiors", () => {
  it.each(shops)("connects %s to the town door and its displays", async (shop) => {
    const [def, town] = await Promise.all([MAPS[shop](), MAPS.town()]);
    expect(() => validateMap(def)).not.toThrow();
    expect(def.spawns.door.facing).toBe("up");
    expect(def.conversations).toBeUndefined();

    const storefront = town.objects.find((object) => object.type === "building" && object.id === shop);
    if (storefront?.type !== "building") throw new Error(`Missing storefront for ${shop}`);
    expect(storefront).toMatchObject({ interact: { kind: "enter", target: shop, spawn: "door" } });
    expect(storefront.upcomingStoreName).toBeUndefined();

    const exit = def.objects.find((object) => object.type === "prop" && object.interact?.kind === "exit");
    expect(exit).toMatchObject({ interact: { target: "town", spawn: `from-${shop}` } });
    expect(town.spawns[`from-${shop}`]).toEqual({
      x: storefront.door.x, y: storefront.door.y + 1, facing: "down",
    });

    const reachable = reachableFromSpawn(def, "door");
    const { x, y } = def.spawns.door;
    expect(def.ground[y + 1].slice(x, x + 2)).toBe("DD");
    expect(reachable(x, y + 1)).toBe(true);
    expect(reachable(x + 1, y + 1)).toBe(true);

    // Displays and stations are used from the tile below their footprint.
    for (const object of def.objects) {
      if (object.type !== "display" && !(object.type === "prop" &&
        (object.interact?.kind === "read" || object.interact?.kind === "configure-board"))) continue;
      const { x, y, w, h } = getFootprint(object);
      const left = x + Math.floor((w - 1) / 2);
      const right = x + Math.floor(w / 2);
      const label = object.type === "display" ? object.productId : object.prop;
      expect(reachable(left, y + h) || reachable(right, y + h), label).toBe(true);
    }
  });

  it("keeps the town conversation participants reachable", async () => {
    const def = await MAPS.town();
    const reachable = reachableFromSpawn(def, "default");
    const speakers = new Set(def.conversations?.flatMap(({ turns }) => turns.map(({ speaker }) => speaker)));
    expect(speakers.size).toBeGreaterThanOrEqual(2);
    for (const object of def.objects) {
      if (object.type === "npc" && speakers.has(object.id)) {
        expect(reachable(object.x, object.y + 1), object.name).toBe(true);
      }
    }
  });

  it("keeps the Workshop's five numbered stations, materials board and configurator", async () => {
    const def = await MAPS.workshop();
    const titles = def.objects.flatMap((object) =>
      object.type === "prop" && object.interact?.kind === "read" && object.interact.text.length > 0
        ? [object.interact.title]
        : [],
    );
    expect(titles.filter((title) => /^\d · /.test(title)).sort().map((title) => title[0])).toEqual(["1", "2", "3", "4", "5"]);
    expect(titles).toContain("Foam and resin");
    const configurator = def.objects.find((object) => object.type === "prop" && object.interact?.kind === "configure-board");
    expect(configurator).toMatchObject({ prop: "chalkboard", interact: { label: "a surfboard" } });
  });

  it("connects the club to the deck and keeps the four club boards readable", async () => {
    const [club, town] = await Promise.all([MAPS["beach-club"](), MAPS.town()]);
    const spawn = town.spawns["from-beach-club"];
    expect(town.ground[spawn.y][spawn.x]).toBe("d");
    expect(club.ground.at(-1)).toBe("d".repeat(20));

    const titles = club.objects.flatMap((object) =>
      object.type === "prop" && object.interact?.kind === "read" && object.interact.text.length > 0
        ? [object.interact.title]
        : [],
    );
    expect(titles.sort()).toEqual(["Beach day kit", "Our story", "Surf guide", "Tides and events"]);
  });

  it("covers the whole catalog with matching display tints", async () => {
    const interiors = await Promise.all(shops.map((shop) => MAPS[shop]()));
    const displays = interiors.flatMap(({ key, objects }) =>
      objects.filter((object) => object.type === "display").map((display) => ({ key, display })),
    );
    expect(new Set(displays.map(({ display }) => display.productId))).toEqual(new Set(CATALOG.map(({ handle }) => handle)));
    for (const { display } of displays) {
      const art = CATALOG.find(({ handle }) => handle === display.productId)?.images[0].art;
      expect(display.tint).toMatchObject({ color: art?.color, accent: art?.accent });
    }
    for (const { handle, store } of CATALOG) {
      expect(displays.some(({ key, display }) => key === store && display.productId === handle), handle).toBe(true);
    }
  });
});
