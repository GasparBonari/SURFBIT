import { describe, expect, it } from "vitest";
import { createRide, peelSpeed, rideScore, stepRide, SURF, type HazardKind, type Ride } from "./surfRide";

const FRAME = 1000 / 60;

/** A ride with no hazards, so tests only exercise the wave. */
function calmRide() {
  const ride = createRide(1);
  ride.hazards = [];
  ride.nextHazardX = Number.POSITIVE_INFINITY;
  return ride;
}

function ride(ride: Ride, input: { x: number; y: number }, ms: number) {
  const events = [];
  for (let t = 0; t < ms && !ride.end; t += FRAME) events.push(...stepRide(ride, input, FRAME));
  return events;
}

function placeHazard(ride: Ride, kind: HazardKind) {
  ride.hazards = [{ id: 99, kind, x: ride.x + 2, y: ride.y, hit: false }];
}

describe("surf ride", () => {
  it("lets a rider who holds the middle of the face finish the wave", () => {
    const r = calmRide();
    const events = ride(r, { x: 0, y: 0 }, SURF.sessionMs + 100);
    expect(r.end).toBe("complete");
    expect(events).toContain("complete");
    expect(r.x - r.curlX).toBeGreaterThan(SURF.caughtGap);
    expect(rideScore(r)).toBeGreaterThan(SURF.completeBonus);
  });

  it("lets the whitewater catch a rider who stalls low on the face", () => {
    const r = calmRide();
    const events = ride(r, { x: -1, y: 1 }, 10_000);
    expect(r.end).toBe("caught");
    expect(events.at(-1)).toBe("wipeout");
    expect(r.elapsed).toBeLessThan(10_000);
  });

  it("keeps the rider on the face", () => {
    const r = calmRide();
    ride(r, { x: 0, y: -1 }, 2_000);
    expect(r.y).toBe(SURF.rideTop);
    ride(r, { x: 0, y: 1 }, 2_000);
    expect(r.y).toBe(SURF.rideBottom);
  });

  it("can't outrun the wave past the shoulder", () => {
    const r = calmRide();
    ride(r, { x: 1, y: -1 }, 30_000);
    expect(r.x - r.curlX).toBeLessThan(SURF.shoulderGap + 20);
  });

  it("doubles distance points in the pocket", () => {
    const pocket = calmRide();
    const shoulder = calmRide();
    shoulder.x = shoulder.curlX + SURF.pocketGap + 40;
    stepRide(pocket, { x: 0, y: 0 }, FRAME);
    stepRide(shoulder, { x: 0, y: 0 }, FRAME);
    expect(pocket.pocket).toBe(true);
    expect(shoulder.pocket).toBe(false);
    expect(pocket.points / shoulder.points).toBeCloseTo(2, 1);
  });

  it("scores tokens once", () => {
    const r = calmRide();
    placeHazard(r, "token");
    expect(stepRide(r, { x: 0, y: 0 }, FRAME)).toEqual(["token"]);
    expect(stepRide(r, { x: 0, y: 0 }, FRAME)).toEqual([]);
    expect(r.tokens).toBe(1);
    expect(r.bonus).toBe(SURF.tokenPoints);
  });

  it("slows the rider in kelp and wipes out on rocks", () => {
    const kelp = calmRide();
    placeHazard(kelp, "kelp");
    const before = kelp.speed;
    expect(stepRide(kelp, { x: 0, y: 0 }, FRAME)).toEqual(["kelp"]);
    expect(kelp.speed).toBeLessThan(before * 0.7);
    expect(kelp.end).toBeNull();

    const rock = calmRide();
    placeHazard(rock, "rock");
    expect(stepRide(rock, { x: 0, y: 0 }, FRAME)).toEqual(["wipeout"]);
    expect(rock.end).toBe("rock");
    expect(stepRide(rock, { x: 0, y: 0 }, FRAME)).toEqual([]);
  });

  it("places the same reachable hazards for the same seed", () => {
    const a = createRide(7);
    const b = createRide(7);
    expect(a.hazards).toEqual(b.hazards);
    expect(a.hazards.length).toBeGreaterThan(0);
    for (const [index, hazard] of a.hazards.entries()) {
      expect(hazard.x).toBeGreaterThanOrEqual(SURF.firstHazardX);
      expect(hazard.y).toBeGreaterThanOrEqual(SURF.rideTop);
      expect(hazard.y).toBeLessThanOrEqual(SURF.rideBottom);
      if (index > 0) expect(hazard.x - a.hazards[index - 1].x).toBeGreaterThanOrEqual(64);
    }
  });

  it("spawns hazards ahead of the rider as the ride advances", () => {
    const r = createRide(3);
    r.hazards = r.hazards.filter((hazard) => hazard.kind !== "rock");
    ride(r, { x: 0, y: 0 }, 20_000);
    expect(Math.max(...r.hazards.map((hazard) => hazard.x))).toBeGreaterThan(r.x + 200);
    expect(Math.min(...r.hazards.map((hazard) => hazard.x))).toBeGreaterThan(r.curlX);
  });

  it.each<HazardKind>(["token", "rock", "kelp"])("removes a %s as the curl reaches it, before contact", (kind) => {
    const r = calmRide();
    r.x = SURF.caughtGap + 2;
    const curlX = peelSpeed(50) * 0.05;
    const ahead = { id: 2, kind, x: curlX + 1, y: SURF.rideBottom, hit: false };
    r.hazards = [{ id: 1, kind, x: curlX, y: r.y, hit: false }, ahead];

    expect(stepRide(r, { x: 0, y: 0 }, 50)).toEqual([]);
    expect(r.hazards).toEqual([ahead]);
  });

  it("caps long frames so a stalled tab can't skip the wave", () => {
    const r = calmRide();
    stepRide(r, { x: 0, y: 0 }, 5_000);
    expect(r.elapsed).toBe(50);
    expect(r.curlX).toBeCloseTo(peelSpeed(50) * 0.05, 5);
  });
});
