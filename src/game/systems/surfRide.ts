import type { SurfEnd } from "@/state/surf";
import { rng } from "../art/canvas";

/** Ride rules for the surf session. Units are world pixels and milliseconds; y = 0 is the lip. */
export const SURF = {
  sessionMs: 45_000,
  faceHeight: 78,
  rideTop: 6,
  rideBottom: 72,
  startGap: 40,
  /** Riding closer than this to the curl doubles distance points. */
  pocketGap: 56,
  /** Closer than this and the whitewater takes the rider. */
  caughtGap: 4,
  /** Beyond this the face flattens out and the rider can't outrun the wave. */
  shoulderGap: 150,
  steerSpeed: 72,
  tokenPoints: 100,
  completeBonus: 250,
  firstHazardX: 260,
  spawnAhead: 420,
} as const;

export type HazardKind = "token" | "rock" | "kelp";

export interface Hazard {
  id: number;
  kind: HazardKind;
  x: number;
  y: number;
  hit: boolean;
}

export type RideEvent = "token" | "kelp" | "wipeout" | "complete";

export interface Ride {
  x: number;
  y: number;
  speed: number;
  curlX: number;
  elapsed: number;
  points: number;
  bonus: number;
  tokens: number;
  pocket: boolean;
  end: SurfEnd | null;
  hazards: Hazard[];
  nextHazardX: number;
  nextId: number;
  random: () => number;
}

/** Half extents in pixels for overlap tests against the rider's feet on the board. */
const REACH: Record<HazardKind, { x: number; y: number }> = {
  token: { x: 11, y: 8 },
  rock: { x: 10, y: 6 },
  kelp: { x: 13, y: 5 },
};

const MAX_STEP_MS = 50;

/** The curl peels faster as the ride goes on. */
export function peelSpeed(elapsedMs: number) {
  return 62 + elapsedMs / 1000;
}

/** Higher on the face is faster; pushing adds speed and leaning back stalls. */
export function targetSpeed(ride: Pick<Ride, "x" | "y" | "curlX" | "elapsed">, push: number) {
  const peel = peelSpeed(ride.elapsed);
  if (ride.x - ride.curlX > SURF.shoulderGap) return peel * 0.9;
  const height = 1 - (ride.y - SURF.rideTop) / (SURF.rideBottom - SURF.rideTop);
  const lean = push > 0 ? 0.22 * push : 0.4 * push;
  return peel * (0.82 + 0.6 * height + lean);
}

export function rideScore(ride: Pick<Ride, "points" | "bonus">) {
  return Math.floor(ride.points) + ride.bonus;
}

export function createRide(seed: number): Ride {
  const ride: Ride = {
    x: SURF.startGap,
    y: Math.round((SURF.rideTop + SURF.rideBottom) / 2),
    speed: peelSpeed(0),
    curlX: 0,
    elapsed: 0,
    points: 0,
    bonus: 0,
    tokens: 0,
    pocket: false,
    end: null,
    hazards: [],
    nextHazardX: SURF.firstHazardX,
    nextId: 0,
    random: rng(seed),
  };
  spawnHazards(ride);
  return ride;
}

function spawnHazards(ride: Ride) {
  const { random } = ride;
  while (ride.nextHazardX < ride.x + SURF.spawnAhead) {
    const roll = random();
    const kind: HazardKind = roll < 0.45 ? "token" : roll < 0.75 ? "rock" : "kelp";
    const span = SURF.rideBottom - SURF.rideTop - 12;
    const y = SURF.rideTop + 6 + Math.round(random() * span);
    ride.hazards.push({ id: ride.nextId++, kind, x: ride.nextHazardX, y, hit: false });
    ride.nextHazardX += 64 + Math.round(random() * 72);
  }
  ride.hazards = ride.hazards.filter((hazard) => hazard.x > ride.curlX - 64);
}

/** Advances a ride by one frame and returns what happened. Input axes are in −1…1. */
export function stepRide(ride: Ride, input: { x: number; y: number }, deltaMs: number): RideEvent[] {
  if (ride.end) return [];
  const events: RideEvent[] = [];
  const dt = Math.min(deltaMs, MAX_STEP_MS) / 1000;
  const push = Math.max(-1, Math.min(1, input.x));
  const steer = Math.max(-1, Math.min(1, input.y));

  ride.elapsed += dt * 1000;
  ride.curlX += peelSpeed(ride.elapsed) * dt;
  ride.y = Math.max(SURF.rideTop, Math.min(SURF.rideBottom, ride.y + steer * SURF.steerSpeed * dt));
  ride.speed += (targetSpeed(ride, push) - ride.speed) * Math.min(1, dt * 2.5);
  const distance = ride.speed * dt;
  ride.x += distance;
  ride.pocket = ride.x - ride.curlX < SURF.pocketGap;
  ride.points += (distance / 4) * (ride.pocket ? 2 : 1);

  for (const hazard of ride.hazards) {
    if (hazard.hit) continue;
    const reach = REACH[hazard.kind];
    if (Math.abs(hazard.x - ride.x) > reach.x || Math.abs(hazard.y - ride.y) > reach.y) continue;
    hazard.hit = true;
    if (hazard.kind === "token") {
      ride.tokens++;
      ride.bonus += SURF.tokenPoints;
      events.push("token");
    } else if (hazard.kind === "kelp") {
      ride.speed *= 0.6;
      events.push("kelp");
    } else {
      ride.end = "rock";
      events.push("wipeout");
      return events;
    }
  }

  if (ride.x - ride.curlX < SURF.caughtGap) {
    ride.end = "caught";
    ride.pocket = false;
    events.push("wipeout");
  } else if (ride.elapsed >= SURF.sessionMs) {
    ride.end = "complete";
    ride.bonus += SURF.completeBonus;
    events.push("complete");
  } else {
    spawnHazards(ride);
  }
  return events;
}
