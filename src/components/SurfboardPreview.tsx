"use client";

import { useEffect, useRef } from "react";
import { type BoardShape, type SurfboardDesign } from "./surfboardDesign";
import styles from "./SurfboardConfigurator.module.css";

// Half-width from nose to tail, sampled at equal intervals.
const profiles: Record<BoardShape, readonly number[]> = {
  shortboard: [0, 0.59, 0.87, 0.98, 1, 0.97, 0.87, 0.71, 0.37],
  fish: [0, 0.72, 0.96, 1, 0.99, 0.95, 0.89, 0.8, 0.55],
  longboard: [0.25, 0.88, 0.97, 1, 1, 0.98, 0.91, 0.8, 0.4],
};

function halfWidth(profile: readonly number[], position: number, width: number) {
  const index = position * (profile.length - 1);
  const start = Math.floor(index);
  const blend = index - start;
  return Math.round((profile[start] * (1 - blend) + (profile[start + 1] ?? profile[start]) * blend) * width / 2);
}

function drawBoard(canvas: HTMLCanvasElement, design: SurfboardDesign) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const palette = getComputedStyle(canvas);
  const color = (token: string) => palette.getPropertyValue(token).trim();
  const deck = color(design.color);
  const outline = color("--sb-navy-dark");
  const highlight = color("--sb-white");
  const stripe = design.color === "--sb-cream" ? outline : color("--sb-cream");
  const upperBand = color(design.color === "--sb-sun" ? "--sb-cream" : "--sb-sun");
  const lowerBand = color(design.color === "--sb-coral" ? "--sb-coral-dark" : "--sb-coral");
  const height = Math.round(design.length * 0.57);
  const top = Math.floor((canvas.height - height) / 2);
  const profile = profiles[design.shape];
  const halfWidths = Array.from({ length: height }, (_, row) => halfWidth(profile, row / (height - 1), design.width));

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const [row, half] of halfWidths.entries()) {
    const y = top + row;
    const inside = Math.min(half - 1, halfWidths[row - 1] ?? -1, halfWidths[row + 1] ?? -1);
    const tailCut = design.shape === "fish" ? Math.max(0, row - height + 5) : 0;
    const tailEdge = tailCut ? tailCut + 1 : -1;

    for (let x = -half; x <= half; x++) {
      const fromCenter = Math.abs(x);
      if (fromCenter < tailCut) continue;

      const band = row / height + x * 0.011;
      let fill = deck;
      if (design.artwork === "stripe" && x === 0) fill = stripe;
      if (design.artwork === "sunset" && band > 0.38 && band < 0.59) fill = band < 0.45 ? upperBand : lowerBand;
      if (fromCenter > inside || fromCenter === tailEdge) fill = outline;

      ctx.fillStyle = fill;
      ctx.fillRect(29 + x, y, 1, 1);
    }

    if (inside >= 2 && !tailCut) {
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = highlight;
      ctx.fillRect(29 - inside, y, 1, 1);
      ctx.globalAlpha = 1;
    }
  }

  // An enlarged rail view makes quarter-inch thickness changes legible.
  const railWidth = design.thickness * 2.4;
  for (let row = 0; row < height; row++) {
    const position = row / (height - 1);
    const width = Math.max(1, Math.round(railWidth * Math.sin(Math.PI * position)));
    const rocker = 6 * (1 - position) ** 5 + 3 * position ** 8;
    const left = 62 - Math.round(width / 2 + rocker);
    ctx.fillStyle = outline;
    ctx.fillRect(left, top + row, width, 1);
    if (width > 2) {
      ctx.fillStyle = deck;
      ctx.fillRect(left + 1, top + row, width - 2, 1);
    }
  }
}

export function SurfboardPreview({ design }: { design: SurfboardDesign }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (ref.current) drawBoard(ref.current, design);
  }, [design]);

  return (
    <div className={styles.preview} aria-hidden="true">
      <div className={styles.drawing}>
        <canvas ref={ref} width={84} height={76} />
        <span>Deck</span>
        <span>Rail detail</span>
      </div>
    </div>
  );
}
