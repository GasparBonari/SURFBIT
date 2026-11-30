import type Phaser from "phaser";
import { prefersReducedMotion, useSettings } from "@/state/settings";
import { useSurf } from "@/state/surf";
import { isOverlayOpen, useUI } from "@/state/ui";
import { P } from "../art/palette";
import { CURL_W, WAVE_H } from "../art/surf";
import { gameEvents, virtualStick, type SurfAction } from "../bridge";
import { Daylight } from "../systems/daylight";
import { createRide, rideScore, stepRide, SURF, type Ride } from "../systems/surfRide";
import { SurfView } from "../systems/surfView";
import { SURF_SCENE_KEY, type WorldClock } from "./keys";
import { MAP_SCENE_KEY } from "./mapScene";

const FADE_MS = 180;
/** Keep this much water visible ahead of the rider. */
const LOOK_AHEAD = 56;

export function createSurfScene(phaser: typeof Phaser, reportError: (error: unknown) => void) {
  const { red, green, blue } = phaser.Display.Color.HexStringToColor(P.outline);
  const { FADE_OUT_COMPLETE } = phaser.Cameras.Scene2D.Events;

  return class SurfScene extends phaser.Scene {
    private ride?: Ride;
    private view?: SurfView;
    private daylight?: Daylight;
    private worldElapsed = 0;
    private leaving = false;
    private readInput: () => { x: number; y: number } = () => ({ x: 0, y: 0 });

    constructor() {
      super(SURF_SCENE_KEY);
    }

    create({ elapsed }: WorldClock) {
      const { events, scale } = this;
      const { DESTROY, SHUTDOWN } = phaser.Scenes.Events;
      const { RESIZE } = phaser.Scale.Events;
      const keyboard = this.input.keyboard;
      const camera = this.cameras.main;
      let stopEvents: (() => void) | undefined;

      const resize = () => {
        const { width, height } = scale;
        camera.setZoom(Math.max(2, Math.floor(Math.min(height / 200, width / 320))));
        this.daylight?.resize(width, height);
      };

      const cleanup = () => {
        stopEvents?.();
        scale.off(RESIZE, resize);
        keyboard?.off("keydown", onKeyDown);
        this.ride = undefined;
        this.view = undefined;
        this.daylight = undefined;
        useSurf.getState().exit();
        events.off(SHUTDOWN, cleanup);
        events.off(DESTROY, cleanup);
      };

      const finish = (score: number) => {
        const end = this.ride?.end;
        if (end) useSurf.getState().finish(score, end);
      };

      const endRide = () => {
        const { ride } = this;
        if (!ride || ride.end || useSurf.getState().phase !== "riding") return;
        ride.end = "quit";
        finish(rideScore(ride));
      };

      const leave = () => {
        if (this.leaving) return;
        this.leaving = true;
        // Read before shutdown clears the session.
        const result = useSurf.getState().result ?? undefined;
        const wake = () => {
          const data: WorldClock = { elapsed: this.worldElapsed, result };
          this.scene.wake(MAP_SCENE_KEY, data);
          this.scene.stop();
        };
        if (prefersReducedMotion()) {
          wake();
        } else {
          camera.once(FADE_OUT_COMPLETE, wake);
          camera.fadeOut(FADE_MS, red, green, blue);
        }
      };

      const onSurfAction = (action: SurfAction) => {
        if (action === "end") endRide();
        else if (action === "again" && !this.leaving) this.scene.restart({ elapsed: this.worldElapsed } satisfies WorldClock);
        else if (action === "leave") leave();
      };

      function onKeyDown(event: KeyboardEvent) {
        if (event.key !== "Escape" || event.defaultPrevented || isOverlayOpen(useUI.getState())) return;
        if (useSurf.getState().phase !== "riding") return;
        // Otherwise the same key press also cancels the result dialog that ending the ride opens.
        event.preventDefault();
        endRide();
      }

      events.once(SHUTDOWN, cleanup);
      events.once(DESTROY, cleanup);

      try {
        this.worldElapsed = elapsed;
        this.leaving = false;
        this.ride = createRide(Math.floor(Math.random() * 2 ** 31));
        this.view = new SurfView(this, useSettings.getState().appearance);
        this.daylight = new Daylight(this, []);
        camera.setBackgroundColor(P.water);
        resize();
        scale.on(RESIZE, resize);

        const addKey = (name: string) => keyboard?.addKey(name, false);
        const keys = {
          w: addKey("W"), a: addKey("A"), s: addKey("S"), d: addKey("D"),
          up: addKey("UP"), left: addKey("LEFT"), down: addKey("DOWN"), right: addKey("RIGHT"),
        };
        this.readInput = () => {
          const focused = document.activeElement;
          if (focused !== document.body && focused !== this.game.canvas) {
            keyboard?.resetKeys();
            return { x: virtualStick.x, y: virtualStick.y };
          }
          const { w, a, s, d, up, left, down, right } = keys;
          const x = Number(!!(d?.isDown || right?.isDown)) - Number(!!(a?.isDown || left?.isDown));
          const y = Number(!!(s?.isDown || down?.isDown)) - Number(!!(w?.isDown || up?.isDown));
          return x === 0 && y === 0 ? { x: virtualStick.x, y: virtualStick.y } : { x, y };
        };
        keyboard?.on("keydown", onKeyDown);
        const unsubscribe = gameEvents.on("surf", onSurfAction);
        stopEvents = () => unsubscribe();

        useSurf.getState().start(Math.ceil(SURF.sessionMs / 1000));
        useUI.getState().setLocation("surf", "Surf session");
        if (prefersReducedMotion()) camera.fadeEffect.reset();
        else camera.fadeIn(FADE_MS, red, green, blue);
      } catch (error) {
        cleanup();
        reportError(error);
      }
    }

    update(time: number, delta: number) {
      const { ride, view } = this;
      if (!ride || !view) return;
      this.worldElapsed += delta;
      const reduced = prefersReducedMotion();
      this.daylight?.update(this.worldElapsed, useSettings.getState().townLighting, reduced);

      const surf = useSurf.getState();
      const riding = surf.phase === "riding" && !ride.end && !this.leaving && !isOverlayOpen(useUI.getState());
      const steering = riding ? this.readInput() : null;
      if (steering) {
        for (const event of stepRide(ride, steering, delta)) {
          if (event === "token") gameEvents.emit("sound", "surf-token");
          else if (event === "wipeout") {
            gameEvents.emit("sound", "wipeout");
            if (!reduced) this.cameras.main.shake(220, 0.006);
          } else if (event === "complete") gameEvents.emit("sound", "add-to-cart");
        }
        const score = rideScore(ride);
        if (ride.end) surf.finish(score, ride.end);
        else surf.track(score, Math.ceil((SURF.sessionMs - ride.elapsed) / 1000), ride.pocket);
      }

      const camera = this.cameras.main;
      const width = this.scale.width / camera.zoom;
      const height = this.scale.height / camera.zoom;
      // Keep the rider left of center, the curl in view while it's close, and some water ahead.
      let left = ride.x - 0.38 * width;
      left = Math.min(left, ride.curlX - CURL_W - 8);
      left = Math.round(Math.max(left, ride.x + LOOK_AHEAD - width));
      const top = Math.round(WAVE_H / 2 - height / 2);
      camera.centerOn(left + width / 2, top + height / 2);
      view.update(ride, { left, top, width, height }, time, reduced, steering);
    }
  };
}
