"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Why a ride ended: caught by the whitewater, hit a rock, rode the whole wave, or ended by the player. */
export type SurfEnd = "caught" | "rock" | "complete" | "quit";

export interface SurfResult {
  score: number;
  end: SurfEnd;
  newBest: boolean;
}

interface SurfState {
  phase: "off" | "riding" | "result";
  score: number;
  secondsLeft: number;
  pocket: boolean;
  result: SurfResult | null;
  /** Persisted in the browser. */
  best: number;
  start(secondsLeft: number): void;
  track(score: number, secondsLeft: number, pocket: boolean): void;
  finish(score: number, end: SurfEnd): void;
  exit(): void;
}

export function readBestScore(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

export const useSurf = create<SurfState>()(
  persist(
    (set, get) => ({
      phase: "off",
      score: 0,
      secondsLeft: 0,
      pocket: false,
      result: null,
      best: 0,
      start: (secondsLeft) => set({ phase: "riding", score: 0, secondsLeft, pocket: false, result: null }),
      track: (score, secondsLeft, pocket) => {
        const current = get();
        if (current.score === score && current.secondsLeft === secondsLeft && current.pocket === pocket) return;
        set({ score, secondsLeft, pocket });
      },
      finish: (score, end) => {
        const newBest = score > get().best;
        set((state) => ({
          phase: "result",
          score,
          pocket: false,
          result: { score, end, newBest },
          best: newBest ? score : state.best,
        }));
      },
      exit: () => set({ phase: "off", score: 0, secondsLeft: 0, pocket: false, result: null }),
    }),
    {
      name: "surfbit-surf",
      version: 1,
      skipHydration: true,
      partialize: ({ best }) => ({ best }),
      merge: (persisted, current) => ({
        ...current,
        best: readBestScore((persisted as { best?: unknown } | undefined)?.best),
      }),
    },
  ),
);
