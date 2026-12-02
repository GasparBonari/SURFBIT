"use client";

import type { Game } from "phaser";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { WorldLoadingScreen } from "@/components/WorldLoadingScreen";
import { useUI } from "@/state/ui";
import { reportClientError } from "@/telemetry/client";
import { gameEvents, type Ambience } from "./bridge";

export function WorldClient({ className, children }: { className: string; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;

    let cancelled = false;
    let game: Game | undefined;
    let stopWaiting: (() => void) | undefined;

    function reportError(error: unknown) {
      if (cancelled) return;
      stopWaiting?.();
      gameEvents.emit("ambience", null);
      console.error("Could not load the SURFBIT beach town", error);
      reportClientError("world_load", error);
      setStatus("failed");
    }

    async function mount(parent: HTMLDivElement) {
      try {
        const [Phaser, { createGameConfig }] = await Promise.all([
          import("phaser"),
          import("./config"),
        ]);
        if (cancelled) return;
        useUI.getState().setWorldReady(false);
        game = new Phaser.Game(createGameConfig(Phaser, parent, reportError, (ambience: Ambience) => {
          if (!cancelled) gameEvents.emit("ambience", ambience);
        }));
        stopWaiting = useUI.subscribe(({ worldReady }, previous) => {
          if (!worldReady || previous.worldReady) return;
          stopWaiting?.();
          game?.events.once(Phaser.Core.Events.POST_RENDER, () => {
            if (!cancelled) setStatus((current) => current === "loading" ? "ready" : current);
          });
        });
      } catch (error) {
        reportError(error);
      }
    }

    // Animation callbacks run before paint. Leave a frame for the page shell before loading Phaser.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => void mount(parent));
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      stopWaiting?.();
      gameEvents.emit("ambience", null);
      // A fullscreen change can arrive after the host is detached and before Phaser's next frame.
      game?.scale.stopListeners();
      game?.destroy(true);
    };
  }, []);

  return (
    <>
      <div ref={host} className={className} inert={status !== "ready"} />
      {status === "ready" ? children : <WorldLoadingScreen failed={status === "failed"} />}
    </>
  );
}
