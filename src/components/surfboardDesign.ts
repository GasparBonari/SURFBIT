export const boardShapes = {
  shortboard: { label: "Shortboard", length: [66, 68, 70, 72], width: [18.5, 19, 19.5, 20], thickness: [2.25, 2.5, 2.75] },
  fish: { label: "Fish", length: [64, 66, 68, 70, 72], width: [20, 20.5, 21, 21.5, 22], thickness: [2.25, 2.5, 2.75] },
  longboard: { label: "Longboard", length: [102, 108, 114], width: [21.5, 22, 22.5, 23], thickness: [2.75, 3, 3.25] },
};

export const deckColors = [
  { label: "Seafoam", token: "--sb-sky" },
  { label: "Coral", token: "--sb-coral" },
  { label: "Sun yellow", token: "--sb-sun" },
  { label: "Cream", token: "--sb-cream" },
  { label: "Deep blue", token: "--sb-deep-blue" },
] as const;

export const boardArtwork = {
  solid: "Solid",
  stripe: "Center stripe",
  sunset: "Sunset bands",
};

export type BoardShape = keyof typeof boardShapes;

export interface SurfboardDesign {
  shape: BoardShape;
  length: number;
  width: number;
  thickness: number;
  color: (typeof deckColors)[number]["token"];
  artwork: keyof typeof boardArtwork;
}

export const defaultBoardDesign: SurfboardDesign = {
  shape: "fish",
  length: 68,
  width: 21,
  thickness: 2.5,
  color: "--sb-sky",
  artwork: "solid",
};

export function withBoardShape(design: SurfboardDesign, shape: BoardShape): SurfboardDesign {
  const { length, width, thickness } = boardShapes[shape];
  return {
    ...design,
    shape,
    length: length[Math.floor(length.length / 2)],
    width: width[Math.floor(width.length / 2)],
    thickness: thickness[Math.floor(thickness.length / 2)],
  };
}

export function formatBoardLength(inches: number) {
  return `${Math.floor(inches / 12)}′${inches % 12}″`;
}

const fractions = ["", "¼", "½", "¾"];

export function formatBoardInches(inches: number) {
  const whole = Math.floor(inches);
  return `${whole}${fractions[(inches - whole) * 4]}″`;
}
