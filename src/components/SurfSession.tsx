"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { gameEvents } from "@/game/bridge";
import { useSurf, type SurfEnd } from "@/state/surf";
import { useUI } from "@/state/ui";
import styles from "./SurfSession.module.css";

const ENDINGS: Record<SurfEnd, { title: string; text: string }> = {
  caught: { title: "Wipeout!", text: "The whitewater caught you." },
  rock: { title: "Wipeout!", text: "You hit a rock." },
  complete: { title: "Wave complete", text: "You rode the wave all the way in and earned a 250 point bonus." },
  quit: { title: "Ride ended", text: "You kicked out of the wave." },
};

/** Surf session UI: the beach intro, the score bar while riding, and the result. */
export function SurfSession() {
  const intro = useUI((state) => state.panel === "surf");
  const phase = useSurf((state) => state.phase);

  useEffect(() => () => {
    const ui = useUI.getState();
    if (ui.panel === "surf") ui.closeAll();
  }, []);

  if (intro) return <SurfIntro />;
  if (phase === "riding") return <SurfHud />;
  if (phase === "result") return <SurfResult />;
  return null;
}

function SurfIntro() {
  const best = useSurf((state) => state.best);
  const close = useUI((state) => state.closeAll);

  function paddleOut() {
    useUI.getState().closeAll();
    gameEvents.emit("surf", "start");
  }

  return (
    <SurfDialog titleId="surf-title" textId="surf-rules" onCancel={close}>
      <h2 id="surf-title" className="sb-pixel">Surf session</h2>
      <p id="surf-rules">
        Ride the wave for up to 45 seconds. Stay just ahead of the whitewater. Riding close to it, in the
        pocket, doubles your points. Collect wave tokens and steer around rocks and kelp.
      </p>
      <ul className={styles.controls}>
        <li>
          <strong>Steer:</strong> arrow keys or WASD, or the joystick on a touch screen. Up and down move across
          the wave, right speeds up and left slows down.
        </li>
        <li><strong>End the ride:</strong> Esc or the End ride button.</li>
      </ul>
      {best > 0 && <p className={styles.best}>Best score: <strong>{best}</strong></p>}
      <div className={styles.actions}>
        <button type="button" className="sb-btn" autoFocus onClick={paddleOut}>Paddle out</button>
        <button type="button" className="sb-btn sb-btn--secondary" onClick={close}>Not now</button>
      </div>
    </SurfDialog>
  );
}

function SurfHud() {
  const score = useSurf((state) => state.score);
  const secondsLeft = useSurf((state) => state.secondsLeft);
  const pocket = useSurf((state) => state.pocket);

  return (
    <div className={`sb-panel sb-pixel ${styles.hud}`} role="group" aria-label="Surf session">
      <p className="sr-only" role="status">Riding. Stay ahead of the whitewater.</p>
      <span className={styles.stat} aria-hidden="true">Score <b>{score}</b></span>
      <span className={styles.stat} aria-hidden="true">Time <b>{secondsLeft}</b></span>
      <span className={styles.pocket} data-active={pocket} aria-hidden="true">Pocket ×2</span>
      <button
        type="button"
        className={`sb-btn sb-btn--secondary ${styles.end}`}
        onClick={() => gameEvents.emit("surf", "end")}
      >
        End ride
      </button>
    </div>
  );
}

function SurfResult() {
  const result = useSurf((state) => state.result);
  const best = useSurf((state) => state.best);
  if (!result) return null;
  const { title, text } = ENDINGS[result.end];
  const leave = () => gameEvents.emit("surf", "leave");

  return (
    <SurfDialog titleId="surf-result-title" textId="surf-result-text" onCancel={leave}>
      <h2 id="surf-result-title" className="sb-pixel">{title}</h2>
      <p id="surf-result-text">{text}</p>
      <dl className={styles.scores}>
        <div>
          <dt>Score</dt>
          <dd>{result.score}</dd>
        </div>
        <div>
          <dt>Best</dt>
          <dd>{best}</dd>
        </div>
      </dl>
      {result.newBest && <p className={styles.newBest}>New best score!</p>}
      <div className={styles.actions}>
        <button type="button" className="sb-btn" autoFocus onClick={() => gameEvents.emit("surf", "again")}>
          Ride again
        </button>
        <button type="button" className="sb-btn sb-btn--secondary" onClick={leave}>Back to the beach</button>
      </div>
    </SurfDialog>
  );
}

function SurfDialog({ titleId, textId, onCancel, children }: {
  titleId: string;
  textId: string;
  onCancel: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      dialog.close();
      document.getElementById("world-canvas")?.focus({ preventScroll: true });
    };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const buttons = event.currentTarget.querySelectorAll("button");
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey ? event.target === first : event.target === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={`sb-panel ${styles.dialog}`}
      aria-labelledby={titleId}
      aria-describedby={textId}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      {children}
    </dialog>
  );
}
