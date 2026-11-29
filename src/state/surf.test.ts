import { afterAll, expect, it, vi } from "vitest";
import { useSurf } from "./surf";

const storage = vi.hoisted(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    },
  });
  return data;
});

afterAll(() => vi.unstubAllGlobals());

it.each([[1492, 1492], [-4, 0], [12.5, 0], ["900", 0]])("restores a saved best score of %j as %j", async (saved, expected) => {
  storage.set("surfbit-surf", JSON.stringify({ version: 1, state: { best: saved } }));
  await useSurf.persist.rehydrate();
  expect(useSurf.getState().best).toBe(expected);
});

it("keeps the best score across rides and saves only the best score", async () => {
  storage.set("surfbit-surf", JSON.stringify({ version: 1, state: { best: 500 } }));
  await useSurf.persist.rehydrate();
  const surf = useSurf.getState();

  surf.start(45);
  surf.track(120, 40, true);
  expect(useSurf.getState()).toMatchObject({ phase: "riding", score: 120, secondsLeft: 40, pocket: true });
  surf.finish(300, "caught");
  expect(useSurf.getState()).toMatchObject({ phase: "result", best: 500, result: { score: 300, end: "caught", newBest: false } });

  surf.start(45);
  surf.finish(800, "complete");
  expect(useSurf.getState()).toMatchObject({ best: 800, result: { newBest: true } });
  expect(JSON.parse(storage.get("surfbit-surf")!).state).toEqual({ best: 800 });

  surf.exit();
  expect(useSurf.getState()).toMatchObject({ phase: "off", result: null, best: 800 });
});
