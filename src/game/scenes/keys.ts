import type { SurfResult } from "@/state/surf";

/** Scene keys and hand-off data shared by scenes that launch or wake each other. */
export const SURF_SCENE_KEY = "SurfScene";

/** World clock in milliseconds, so the town's lighting carries on through a surf session. */
export interface WorldClock {
  elapsed: number;
  /** The last ride's result when coming back from a surf session. */
  result?: SurfResult;
}
