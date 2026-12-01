import type Phaser from "phaser";
import { prefersReducedMotion, useSettings } from "@/state/settings";
import { isOverlayOpen, useUI } from "@/state/ui";
import { reportClientError } from "@/telemetry/client";
import type { EmoteKind } from "../art/emotes";
import { P } from "../art/palette";
import { TILE } from "../art/tiles";
import { gameEvents, type Ambience, type SurfAction } from "../bridge";
import { MAPS } from "../maps";
import { buildBlocked, buildGround } from "../maps/build";
import type { Interaction, MapDef, MapKey } from "../maps/types";
import { Ambient } from "../systems/ambient";
import type { BlockedGrid } from "../systems/collision";
import { Conversations } from "../systems/conversations";
import { Daylight, timeOfDay } from "../systems/daylight";
import { Emotes } from "../systems/emotes";
import { Interactions, WORLD_INTERACTION } from "../systems/interaction";
import { Npc } from "../systems/Npc";
import { Player } from "../systems/Player";
import { Reactions } from "../systems/reactions";
import { Sea } from "../systems/sea";
import { closestWithin, REMARK_RANGE, surfRemark } from "../systems/remarks";
import { spawnObjects } from "../systems/objects";
import type { RoutineBody } from "../systems/routine";
import { loadMapAtlas, TILESET_KEY } from "../textures";
import { SURF_SCENE_KEY, type WorldClock } from "./keys";

export const MAP_SCENE_KEY = "MapScene";
const FADE_MS = 180;

export interface MapSceneData {
  map: MapKey;
  spawn: string;
  destination?: { def: MapDef; fadeIn: boolean };
}

function getMapLoader(map: string) {
  return Object.hasOwn(MAPS, map) ? MAPS[map as MapKey] : undefined;
}

function getSpawn(def: MapDef, spawn: string) {
  if (!Object.hasOwn(def.spawns, spawn)) {
    throw new Error(`Map "${def.key}" has no spawn "${spawn}"`);
  }
  return def.spawns[spawn];
}

export function createMapScene(
  phaser: typeof Phaser,
  reportError: (error: unknown) => void,
  setAmbience: (ambience: Ambience) => void,
) {
  const { red, green, blue } = phaser.Display.Color.HexStringToColor(P.outline);
  const { FADE_IN_COMPLETE, FADE_OUT_COMPLETE } = phaser.Cameras.Scene2D.Events;

  return class MapScene extends phaser.Scene {
    private player?: Player;
    private npcs: Npc[] = [];
    private blocked: BlockedGrid = [];
    private ambient?: Ambient;
    private sea?: Sea;
    private daylight?: Daylight;
    private worldElapsed = 0;
    private interactions?: Interactions;
    private conversations?: Conversations;
    private emotes?: Emotes;
    private reactions?: Reactions<Npc>;
    private transitioning = false;
    private readonly loadedAtlases = new Set<MapKey>(["town"]);

    constructor() {
      super(MAP_SCENE_KEY);
    }

    async create({ map, spawn, destination }: MapSceneData) {
      const { events, scale } = this;
      const { DESTROY, SHUTDOWN, WAKE } = phaser.Scenes.Events;
      const { RESIZE } = phaser.Scale.Events;
      const lifecycle = new AbortController();
      const { signal } = lifecycle;
      let updateZoom: (() => void) | undefined;
      let stopTravel: (() => void) | undefined;
      let stopAppearance: (() => void) | undefined;

      const cleanup = () => {
        lifecycle.abort();
        stopTravel?.();
        stopAppearance?.();
        this.transitioning = false;
        this.ambient?.destroy();
        this.ambient = undefined;
        this.sea?.destroy();
        this.sea = undefined;
        this.daylight = undefined;
        this.interactions?.destroy();
        this.interactions = undefined;
        this.conversations?.destroy();
        this.conversations = undefined;
        this.emotes?.destroy();
        this.emotes = undefined;
        this.reactions = undefined;
        const ui = useUI.getState();
        ui.setWorldReady(false);
        if (ui.dialog || ui.product) ui.closeAll();
        this.player = undefined;
        this.npcs = [];
        this.blocked = [];
        if (updateZoom) scale.off(RESIZE, updateZoom);
        events.off(SHUTDOWN, cleanup);
        events.off(DESTROY, cleanup);
      };

      events.once(SHUTDOWN, cleanup);
      events.once(DESTROY, cleanup);

      try {
        const loadMap = getMapLoader(map);
        if (!loadMap) throw new Error(`No map loader for "${map}"`);

        // The destination is already loaded on restart so the camera can fade in on its first frame.
        const def = destination?.def ?? await loadMap();
        if (signal.aborted) return;
        const start = getSpawn(def, spawn);

        const tilemap = this.make.tilemap({
          data: buildGround(def),
          tileWidth: TILE,
          tileHeight: TILE,
        });
        const tileset = tilemap.addTilesetImage(TILESET_KEY);
        if (!tileset) throw new Error(`Missing texture "${TILESET_KEY}"`);
        const ground = tilemap.createLayer(0, tileset);
        if (!ground) throw new Error(`Could not create the ground layer for "${map}"`);

        const { animated, lights, flipSign } = spawnObjects(this, def);
        this.blocked = buildBlocked(def);
        const player = new Player(this, start, this.blocked);
        player.setAppearance(useSettings.getState().appearance);
        stopAppearance = useSettings.subscribe(({ appearance }, previous) => {
          if (appearance !== previous.appearance) player.setAppearance(appearance);
        });
        const emotes = new Emotes(this);
        this.emotes = emotes;
        const showEmote = (npc: Npc, kind: EmoteKind) => emotes.show(npc, kind);
        const sea = Sea.create(this, def, this.worldElapsed);
        this.sea = sea;
        const jobs: Pick<RoutineBody, "guestHasLeft" | "flipSign"> = {
          guestHasLeft: (id) => this.npcs.some((npc) => npc.definition.id === id && !npc.present),
          flipSign,
        };
        this.npcs = def.objects.flatMap((object) =>
          object.type === "npc" ? [new Npc(this, def.key, object, showEmote, sea, jobs)] : []);
        this.reactions = new Reactions(this.npcs, showEmote);
        this.conversations = new Conversations(this, def.conversations ?? [], this.npcs, emotes);
        const talkingNpcs = this.npcs.filter((npc) => npc.definition.lines?.length || this.conversations?.joins(npc));
        this.interactions = new Interactions(this, def.objects, talkingNpcs);
        this.ambient = new Ambient(this, def, ground, animated, player.sprite);
        const camera = this.cameras.main;
        const interior = def.kind === "interior";
        const { widthInPixels, heightInPixels } = tilemap;
        if (!interior) {
          this.daylight = new Daylight(this, lights);
          this.daylight.update(this.worldElapsed, useSettings.getState().townLighting, prefersReducedMotion());
        }
        camera.setBackgroundColor(interior ? P.outline : P.water);
        updateZoom = () => {
          const { width, height } = scale;
          const zoom = interior
            ? Math.ceil(Math.max(width / widthInPixels, height / heightInPixels))
            : Math.floor(height / 240);
          camera.setZoom(Math.max(2, zoom));
          this.daylight?.resize(width, height);
        };
        updateZoom();
        camera.setBounds(0, 0, widthInPixels, heightInPixels);
        camera.startFollow(player.sprite, true);
        scale.on(RESIZE, updateZoom);
        this.player = player;

        const finishTransition = () => {
          this.transitioning = false;
          useUI.getState().setWorldReady(true);
        };

        const reveal = () => {
          if (prefersReducedMotion()) {
            camera.fadeEffect.reset();
            finishTransition();
            return;
          }
          this.transitioning = true;
          camera.once(FADE_IN_COMPLETE, finishTransition);
          camera.fadeIn(FADE_MS, red, green, blue);
        };

        const travel = ({ map, spawn }: { map: string; spawn: string }) => {
          const loadMap = getMapLoader(map);
          if (this.transitioning || !loadMap) return;

          this.transitioning = true;
          this.interactions?.clearTarget();
          const ui = useUI.getState();
          ui.setWorldReady(false);
          if (ui.dialog || ui.product || ui.panel === "board-configurator" || ui.panel === "surf") ui.closeAll();
          const fade = !prefersReducedMotion();

          const loadDestination = async () => {
            try {
              const def = await loadMap();
              if (signal.aborted) return;
              getSpawn(def, spawn);
              if (!this.loadedAtlases.has(def.key)) {
                await loadMapAtlas(this, def.key, signal);
                if (signal.aborted) return;
                this.loadedAtlases.add(def.key);
              }
              const data: MapSceneData = { map: def.key, spawn, destination: { def, fadeIn: fade } };
              this.scene.restart(data);
            } catch (error) {
              if (signal.aborted) return;
              console.error(`Could not travel to "${map}"`, error);
              reportClientError("world_travel", error);
              if (fade) reveal();
              else finishTransition();
            }
          };

          if (fade) {
            camera.once(FADE_OUT_COMPLETE, () => void loadDestination());
            camera.fadeOut(FADE_MS, red, green, blue);
          } else {
            void loadDestination();
          }
        };

        const onInteraction = (action: Interaction, npc?: Npc) => {
          if (action.kind === "enter" || action.kind === "exit") {
            travel({ map: action.target, spawn: action.spawn });
          } else if (action.kind === "product") {
            useUI.getState().openProduct(action.productId);
          } else if (action.kind === "configure-board") {
            useUI.getState().openPanel("board-configurator");
          } else if (action.kind === "surf") {
            useUI.getState().openPanel("surf");
          } else if (action.kind === "talk") {
            npc?.turnToward(player.sprite);
            const conversation = npc && this.conversations?.dialogFor(npc, this.timeOfDay());
            const lines = conversation ?? action.lines.map((text) => ({ speaker: action.name, text }));
            // Someone who just remarked on a ride says it again first, so it can be read at any pace.
            const remark = npc && this.conversations?.remarkBy(npc);
            useUI.getState().openDialog(remark ? [{ speaker: action.name, text: remark }, ...lines] : lines);
          } else if (action.kind === "read") {
            useUI.getState().openDialog(action.text.map((text) => ({ speaker: action.title, text })));
          }
        };
        // The town sleeps during a surf session so the player keeps their place.
        const paddleOut = (action: SurfAction) => {
          if (action !== "start" || this.transitioning || !this.sys.isActive()) return;
          this.transitioning = true;
          this.interactions?.clearTarget();
          useUI.getState().setWorldReady(false);
          const launch = () => {
            if (signal.aborted) return;
            this.scene.launch(SURF_SCENE_KEY, { elapsed: this.worldElapsed } satisfies WorldClock);
            this.scene.sleep();
          };
          if (prefersReducedMotion()) {
            launch();
          } else {
            camera.once(FADE_OUT_COMPLETE, launch);
            camera.fadeOut(FADE_MS, red, green, blue);
          }
        };

        const returnFromSurf = (_system: unknown, clock?: WorldClock) => {
          if (clock) this.worldElapsed = clock.elapsed;
          this.input.keyboard?.resetKeys();
          useUI.getState().setLocation(def.key, def.name);
          reveal();
          // Whoever watched from the beach says something about the ride, without stopping the player.
          if (!clock?.result) return;
          const onShore = this.npcs.filter((npc) => npc.present && !npc.offshore);
          const speaker = closestWithin(onShore, player.sprite, REMARK_RANGE);
          if (!speaker) return;
          speaker.glanceAt(player.sprite);
          this.conversations?.remark(speaker, surfRemark(clock.result));
        };

        events.on(WORLD_INTERACTION, onInteraction);
        events.on(WAKE, returnFromSurf);
        const unsubscribeTravel = gameEvents.on("travel", travel);
        const unsubscribeSurf = gameEvents.on("surf", paddleOut);
        stopTravel = () => {
          unsubscribeTravel();
          unsubscribeSurf();
          events.off(WORLD_INTERACTION, onInteraction);
          events.off(WAKE, returnFromSurf);
        };

        const ui = useUI.getState();
        ui.setLocation(def.key, def.name);
        setAmbience(def.ambience);
        if (def.key === "town") {
          ui.setUpcomingStores(def.objects.flatMap((object) =>
            object.type === "building" && object.upcomingStoreName
              ? [{ id: object.id, name: object.upcomingStoreName }]
              : []
          ));
        }
        if (destination?.fadeIn) reveal();
        else finishTransition();
      } catch (error) {
        if (signal.aborted) return;
        cleanup();
        reportError(error);
      }
    }

    /** Shops follow the town's clock and lighting setting too. */
    private timeOfDay() {
      return timeOfDay(this.worldElapsed, useSettings.getState().townLighting, prefersReducedMotion());
    }

    update(time: number, delta: number) {
      const { player } = this;
      if (!player) return;
      this.worldElapsed += delta;
      const reduced = prefersReducedMotion();
      const overlayOpen = isOverlayOpen(useUI.getState());
      const now = this.timeOfDay();
      if (!this.transitioning) {
        const present = () => this.npcs.filter((npc) => npc.present).map((npc) => npc.sprite);
        const playerObstacles = this.npcs.filter((npc) => npc.blocksPlayer(player.sprite, reduced)).map((npc) => npc.sprite);
        player.update(delta, playerObstacles, this.interactions?.reachesDoorway);
        for (const npc of this.npcs) {
          // Someone may have just stepped out of a doorway, so look again for each NPC.
          const obstacles = [player.sprite, ...present().filter((sprite) => sprite !== npc.sprite)];
          npc.update(delta, this.blocked, obstacles, { paused: overlayOpen, reduced, time: now });
        }
        if (!overlayOpen && !reduced) this.reactions?.update(delta, player.sprite);
        this.interactions?.update(time, player.sprite, player.direction);
      }
      this.conversations?.update(
        delta, player.sprite, { paused: this.transitioning || overlayOpen, reduced }, now, this.interactions?.targetNpc,
      );
      this.emotes?.update(delta, {
        reduced,
        paused: this.transitioning || overlayOpen,
        target: this.interactions?.targetNpc,
        avoid: [this.conversations?.bubbleBounds, this.interactions?.markerBounds],
      });
      this.ambient?.update(delta, player.sprite);
      this.sea?.update(delta, reduced);
      this.daylight?.update(this.worldElapsed, useSettings.getState().townLighting, reduced);
    }
  };
}
