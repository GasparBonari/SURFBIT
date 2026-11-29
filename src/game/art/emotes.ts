import { type Ctx, px } from "./canvas";
import { P } from "./palette";

export const EMOTES = ["note", "ellipsis", "exclaim", "heart", "coffee", "wave"] as const;
export type EmoteKind = (typeof EMOTES)[number];

export const EMOTE_W = 11;
export const EMOTE_H = 11;

// Same ink and paper as the chatter bubble so the two read as one family.
const BALLOON = [
  ".#########.",
  "#ccccccccc#",
  "#ccccccccc#",
  "#ccccccccc#",
  "#ccccccccc#",
  "#ccccccccc#",
  "#ccccccccc#",
  "#ccccccccc#",
  ".####c####.",
  "....#c#....",
  ".....#.....",
];

/** 7 × 5 icons drawn inside the balloon. */
const ICONS: Record<EmoteKind, string[]> = {
  note: [
    "...nn..",
    "...n.n.",
    "...n...",
    ".nnn...",
    ".nnn...",
  ],
  ellipsis: [
    ".......",
    ".......",
    ".n.n.n.",
    ".......",
    ".......",
  ],
  exclaim: [
    "...r...",
    "...r...",
    "...r...",
    ".......",
    "...r...",
  ],
  heart: [
    ".hh.hh.",
    "hhhhhhh",
    ".hhhhh.",
    "..hhh..",
    "...h...",
  ],
  coffee: [
    ".s.s...",
    "..s.s..",
    "tbbbttt",
    "ttttt.t",
    ".tttttt",
  ],
  wave: [
    "..k.k.k",
    "..k.k.k",
    "k.kkkkk",
    ".kkkkkk",
    "..kkkk.",
  ],
};

const COLORS: Record<string, string> = {
  "#": P.navyDark,
  c: P.cream,
  n: P.navy,
  r: P.coral,
  h: P.hibiscus,
  s: P.bagSilver,
  t: P.teal,
  b: P.woodDeep,
  k: P.woodLight,
};

function paint(ctx: Ctx, ox: number, oy: number, rows: string[]) {
  rows.forEach((row, y) => [...row].forEach((cell, x) => {
    const color = COLORS[cell];
    if (color) px(ctx, ox + x, oy + y, color);
  }));
}

export function drawEmote(ctx: Ctx, ox: number, frame: number) {
  paint(ctx, ox, 0, BALLOON);
  paint(ctx, ox + 2, 2, ICONS[EMOTES[frame]]);
}
