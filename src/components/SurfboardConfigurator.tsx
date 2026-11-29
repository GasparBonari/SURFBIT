"use client";

import { useEffect, useRef, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from "react";
import { useUI } from "@/state/ui";
import { SurfboardPreview } from "./SurfboardPreview";
import {
  boardArtwork, boardShapes, deckColors, defaultBoardDesign, formatBoardInches, formatBoardLength, withBoardShape,
  type BoardShape, type SurfboardDesign,
} from "./surfboardDesign";
import styles from "./SurfboardConfigurator.module.css";

const dimensions = [
  { key: "length", label: "Length", format: formatBoardLength },
  { key: "width", label: "Width", format: formatBoardInches },
  { key: "thickness", label: "Thickness", format: formatBoardInches },
] as const;

export function SurfboardConfigurator() {
  const open = useUI((state) => state.panel === "board-configurator");
  const [design, setDesign] = useState(defaultBoardDesign);

  useEffect(() => () => {
    const ui = useUI.getState();
    if (ui.panel === "board-configurator") ui.closeAll();
  }, []);

  return open && <ConfiguratorDialog design={design} setDesign={setDesign} />;
}

function ConfiguratorDialog({ design, setDesign }: {
  design: SurfboardDesign;
  setDesign: Dispatch<SetStateAction<SurfboardDesign>>;
}) {
  const close = useUI((state) => state.closeAll);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  const shape = boardShapes[design.shape];
  const deckColor = deckColors.find(({ token }) => token === design.color)?.label;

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
    const first = closeRef.current;
    const last = resetRef.current;
    if (event.shiftKey ? event.target === first : event.target === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={`sb-panel ${styles.dialog}`}
      aria-labelledby="surfboard-title"
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header className={styles.header}>
        <h2 id="surfboard-title">Design a surfboard</h2>
        <button type="button" ref={closeRef} className={styles.close} aria-label="Close configurator" onClick={close}>
          ×
        </button>
      </header>
      <div className={styles.layout}>
        <SurfboardPreview design={design} />
        <div className={styles.controls}>
          <fieldset>
            <legend>Shape</legend>
            <div className={styles.shapes}>
              {(Object.keys(boardShapes) as BoardShape[]).map((key) => (
                <label key={key} className={styles.choice}>
                  <input
                    type="radio"
                    name="board-shape"
                    checked={design.shape === key}
                    onChange={() => setDesign((current) => withBoardShape(current, key))}
                  />
                  <span>{boardShapes[key].label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className={styles.dimensions}>
            <legend>Dimensions</legend>
            <div>
              {dimensions.map(({ key, label, format }) => (
                <label key={key}>
                  {label}
                  <select
                    value={design[key]}
                    onChange={({ currentTarget }) => {
                      const value = Number(currentTarget.value);
                      setDesign((current) => ({ ...current, [key]: value }));
                    }}
                  >
                    {shape[key].map((size) => <option key={size} value={size}>{format(size)}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Deck color <span className={styles.colorName}>{deckColor}</span></legend>
            <div className={styles.colors}>
              {deckColors.map(({ label, token }) => (
                <label key={token} className={styles.swatch} title={label}>
                  <input
                    type="radio"
                    name="board-color"
                    aria-label={label}
                    checked={design.color === token}
                    onChange={() => setDesign((current) => ({ ...current, color: token }))}
                  />
                  <span style={{ background: `var(${token})` }} />
                </label>
              ))}
            </div>
          </fieldset>
          <label className={styles.artwork}>
            Artwork
            <select
              value={design.artwork}
              onChange={({ currentTarget }) => {
                const artwork = currentTarget.value as SurfboardDesign["artwork"];
                setDesign((current) => ({ ...current, artwork }));
              }}
            >
              {Object.entries(boardArtwork).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <button
            type="button"
            ref={resetRef}
            className="sb-btn sb-btn--secondary"
            onClick={() => setDesign(defaultBoardDesign)}
          >
            Reset design
          </button>
        </div>
      </div>
    </dialog>
  );
}
