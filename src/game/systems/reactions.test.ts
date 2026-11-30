import { describe, expect, it } from "vitest";
import type { EmoteKind } from "../art/emotes";
import { TILE } from "../art/tiles";
import type { Point } from "./collision";
import { GLANCE_COOLDOWN_MS, Reactions, WAVE_COOLDOWN_MS, type Reactor } from "./reactions";

class FakeNpc implements Reactor {
  glances: Point[] = [];
  present = true;
  constructor(public sprite: Point, public walking = false, public canGlance = true) {}
  glanceAt(target: Point) {
    this.glances.push({ ...target });
  }
}

const far = { x: 100 * TILE, y: 100 * TILE };

function setup(npcs: FakeNpc[], random = () => 0) {
  const emotes: [Reactor, EmoteKind][] = [];
  const reactions = new Reactions(npcs, (npc, kind) => emotes.push([npc, kind]), random);
  reactions.update(16, far);
  return { reactions, emotes };
}

describe("Reactions", () => {
  it("glances once when the player walks up, then waits out the cooldown", () => {
    const npc = new FakeNpc({ x: 0, y: 0 });
    const { reactions } = setup([npc]);

    reactions.update(16, { x: TILE, y: 0 });
    reactions.update(16, { x: TILE, y: 0 });
    expect(npc.glances).toHaveLength(1);

    reactions.update(16, far);
    reactions.update(16, { x: TILE, y: 0 });
    expect(npc.glances).toHaveLength(1);

    reactions.update(GLANCE_COOLDOWN_MS, far);
    reactions.update(16, { x: TILE, y: 0 });
    expect(npc.glances).toHaveLength(2);
  });

  it("does not react to a player who starts the scene nearby", () => {
    const npc = new FakeNpc({ x: 0, y: 0 });
    const reactions = new Reactions([npc], () => undefined);
    reactions.update(16, { x: TILE, y: 0 });
    reactions.update(16, { x: TILE, y: 0 });
    expect(npc.glances).toHaveLength(0);
  });

  it("leaves walking or seated NPCs alone", () => {
    const npc = new FakeNpc({ x: 0, y: 0 }, false, false);
    const { reactions } = setup([npc]);
    reactions.update(16, { x: TILE, y: 0 });
    expect(npc.glances).toHaveLength(0);
  });

  it("trades waves when one NPC walks past another", () => {
    const walker = new FakeNpc({ x: 5 * TILE, y: 0 }, true);
    const stander = new FakeNpc({ x: 0, y: 0 });
    const { reactions, emotes } = setup([walker, stander]);

    walker.sprite = { x: TILE, y: 0 };
    reactions.update(16, far);
    reactions.update(16, far);
    expect(emotes).toEqual([[walker, "wave"], [stander, "wave"]]);

    walker.sprite = { x: 5 * TILE, y: 0 };
    reactions.update(16, far);
    walker.sprite = { x: TILE, y: 0 };
    reactions.update(16, far);
    expect(emotes).toHaveLength(2);

    walker.sprite = { x: 5 * TILE, y: 0 };
    reactions.update(WAVE_COOLDOWN_MS, far);
    walker.sprite = { x: TILE, y: 0 };
    reactions.update(16, far);
    expect(emotes).toHaveLength(4);
  });

  it("skips some waves and never waves between two NPCs standing still", () => {
    const a = new FakeNpc({ x: 5 * TILE, y: 0 }, true);
    const b = new FakeNpc({ x: 0, y: 0 });
    const shy = setup([a, b], () => 0.9);
    a.sprite = { x: TILE, y: 0 };
    shy.reactions.update(16, far);
    expect(shy.emotes).toHaveLength(0);

    const c = new FakeNpc({ x: 5 * TILE, y: 0 });
    const d = new FakeNpc({ x: 0, y: 0 });
    const still = setup([c, d]);
    c.sprite = { x: TILE, y: 0 };
    still.reactions.update(16, far);
    expect(still.emotes).toHaveLength(0);
  });
});
