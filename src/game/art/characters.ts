import type { PlayerAppearance } from "../../state/playerAppearance";
import { type Ctx, ellipse, makeCanvas, px, rect, shade } from "./canvas";
import { P } from "./palette";

export const CHAR_W = 16;
export const CHAR_H = 32;
export const SEATED_DROP = 4;
export const KNEEL_DROP = 6;
export const DIRS = ["down", "left", "right", "up"] as const;
export type Dir = (typeof DIRS)[number];

const POSES = ["stand", "stepA", "stepB"] as const;
type Pose = (typeof POSES)[number];
type DrawDir = Exclude<Dir, "left">;
/** Standing and walking, seated on furniture, or kneeling on the ground. */
export type Posture = "stand" | "seated" | "kneel";
/** Out on the water: lying on the board to paddle (sitting on it between strokes), or standing up to ride. */
export type WaterPose = "paddle" | "ride";
export const WORK_ITEMS = ["broom", "stock", "placard", "cloth"] as const;
export const CARRY_ITEMS = ["tray", "bag", "skateboard"] as const;
export type CharacterItem = (typeof WORK_ITEMS)[number] | (typeof CARRY_ITEMS)[number];

interface Hat {
  style: "cap" | "backwardCap" | "straw" | "bucket";
  color: string;
  brim: string;
  panel?: string;
  mark?: string;
}

export interface Look {
  skin: string;
  hair: string;
  hairStyle: "short" | "long" | "bun" | "bald" | "curly" | "ponytail";
  shirt: string;
  shorts: string;
  accent?: string;
  hat?: Hat;
  backpack?: string;
  beard?: boolean;
  shirtMark?: string;
  shoes?: string;
  barefoot?: boolean;
  /** Full-length wetsuit in the `shirt` color (legs and sleeves covered). */
  wetsuit?: boolean;
  /** Surfboard carried under the arm, in this color. */
  board?: string;
  /** Work apron over the shirt, in this color. */
  apron?: string;
  /** Guitar in this color: slung on the back while walking, played across the lap when seated. */
  guitar?: string;
}

/** Adds a 1px outline around every opaque pixel in a region. */
export function autoOutline(ctx: Ctx, x0: number, y0: number, w: number, h: number, color: string) {
  const img = ctx.getImageData(x0, y0, w, h);
  const d = img.data;
  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 200;
  const marks: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) marks.push(x, y);
    }
  ctx.fillStyle = color;
  for (let i = 0; i < marks.length; i += 2) ctx.fillRect(x0 + marks[i], y0 + marks[i + 1], 1, 1);
}

function drawWaveMark(ctx: Ctx, x: number, y: number, color: string) {
  rect(ctx, x + 1, y, 2, 1, color);
  px(ctx, x, y + 1, color);
  px(ctx, x + 3, y + 1, color);
  px(ctx, x + 2, y + 2, color);
}

function drawLegs(ctx: Ctx, look: Look, side: boolean, pose: Pose) {
  function drawFoot(x: number, sole: number, near: boolean) {
    const shoeTop = sole - 1;
    const width = side ? 3 : 2;
    rect(ctx, x, 24, 2, shoeTop - 24, look.wetsuit ? look.shirt : look.skin);
    if (look.wetsuit) px(ctx, x + 1, 24, shade(look.shirt, -0.16));
    if (look.barefoot) {
      rect(ctx, x, shoeTop, 2, 1, look.skin);
      rect(ctx, x, sole, width, 1, shade(look.skin, near ? 0.08 : -0.17));
      return;
    }
    rect(ctx, x, shoeTop, 2, 1, near ? look.shoes ?? P.navy : P.ink);
    rect(ctx, x, sole, width, 1, near ? P.cream : P.wallStoneLight);
  }

  // Keep the planted sole one pixel above the frame edge for its outline.
  if (side && pose === "stand") {
    drawFoot(7, 30, true);
  } else if (pose === "stepB") {
    drawFoot(5, 28, false);
    drawFoot(9, 30, true);
  } else if (pose === "stepA") {
    drawFoot(9, 28, false);
    drawFoot(side ? 4 : 5, 30, true);
  } else {
    drawFoot(5, 30, true);
    drawFoot(9, 30, true);
  }
  const shorts = look.wetsuit ? look.shirt : look.shorts;
  rect(ctx, 4, 21, 8, 4, shorts);
  rect(ctx, 5, 24, 6, 1, shade(shorts, -0.25));
  if (!side) px(ctx, 8, 23, shade(shorts, -0.25));
}

function drawSeatedLegs(ctx: Ctx, look: Look, side: boolean) {
  const shorts = look.wetsuit ? look.shirt : look.shorts;
  const legs = look.wetsuit ? look.shirt : look.skin;
  const shoe = look.barefoot ? look.skin : look.shoes ?? P.navy;
  if (side) {
    rect(ctx, 5, 24, 8, 4, shorts);
    rect(ctx, 6, 27, 6, 1, shade(shorts, -0.25));
    rect(ctx, 10, 28, 2, 2, legs);
    rect(ctx, 10, 30, 4, 1, shoe);
    return;
  }
  rect(ctx, 4, 24, 8, 4, shorts);
  for (const x of [5, 9]) {
    rect(ctx, x, 28, 2, 2, legs);
    rect(ctx, x, 30, 3, 1, shoe);
  }
}

/** Drawn after the kneeling drop: knees on the sand with the shins folded under. */
function drawKneelingLegs(ctx: Ctx, look: Look, dir: DrawDir) {
  const shorts = look.wetsuit ? look.shirt : look.shorts;
  const legs = look.wetsuit ? look.shirt : look.skin;
  const sole = look.barefoot ? shade(look.skin, -0.17) : look.shoes ?? P.navy;
  rect(ctx, 4, 21, 8, 3, shorts);
  rect(ctx, 5, 23, 6, 1, shade(shorts, -0.25));
  if (dir === "right") {
    rect(ctx, 9, 22, 3, 2, shorts);
    rect(ctx, 3, 24, 10, 1, legs);
    px(ctx, 2, 24, sole);
    return;
  }
  rect(ctx, 4, 24, 3, 1, dir === "up" ? sole : legs);
  rect(ctx, 9, 24, 3, 1, dir === "up" ? sole : legs);
}

function drawBackpack(ctx: Ctx, color: string, dir: DrawDir, y: number) {
  if (dir === "down") {
    rect(ctx, 5, y + 1, 1, 5, P.woodDark);
    rect(ctx, 10, y + 1, 1, 5, P.woodDark);
    return;
  }
  const x = dir === "up" ? 4 : 2;
  const width = dir === "up" ? 8 : 5;

  rect(ctx, x + 1, y, width - 2, 1, P.woodDark);
  rect(ctx, x, y + 1, width, 6, color);
  rect(ctx, x + 1, y + 2, width - 2, 1, P.woodLight);
  rect(ctx, x + 1, y + 5, width - 2, 1, P.woodDark);
  rect(ctx, x + 1, y + 7, width - 2, 1, P.woodDark);
  if (dir === "right") rect(ctx, 7, y, 1, 5, P.woodDark);
}

/** `reach` swaps the hanging arms for hands working in front of the body, shifted by that many pixels. */
function drawTorso(ctx: Ctx, look: Look, dir: DrawDir, pose: Pose, bob: number, reach?: number) {
  const y = 14 + bob;
  rect(ctx, 5, y, 6, 2, look.shirt);
  rect(ctx, 4, y + 2, 8, 20 - y, look.shirt);
  rect(ctx, 5, 21, 6, 1, look.shirt);
  // Top-left light: shade the far edge and hem, light the near shoulder.
  const shirtShade = shade(look.shirt, -0.16);
  rect(ctx, dir === "right" ? 4 : 11, y + 2, 1, 20 - y - 2, shirtShade);
  rect(ctx, 5, 21, 6, 1, shirtShade);
  px(ctx, 5, y, shade(look.shirt, 0.3));
  if (dir === "down") rect(ctx, 7, y, 2, 1, shirtShade); // collar

  if (dir === "down" && look.shirtMark) drawWaveMark(ctx, 6, y + 3, look.shirtMark);
  if (look.apron) drawApron(ctx, look.apron, dir, y);
  if (look.backpack) drawBackpack(ctx, look.backpack, dir, y + 1);

  // Wetsuits have long sleeves; only the hands show.
  const sleeve = look.wetsuit ? 5 : 3;
  if (reach !== undefined && dir !== "up") {
    drawReachingArms(ctx, look, dir, y, reach);
    return;
  }
  const swing = pose === "stepA" ? -1 : pose === "stepB" ? 1 : 0;
  if (dir === "right") {
    const x = look.board ? 9 : 9 + swing;
    rect(ctx, x, y + 2, 3, sleeve, look.shirt);
    rect(ctx, x + 1, y + 2 + sleeve, 2, 6 - sleeve, look.skin);
  } else {
    rect(ctx, 3, y + 2, 2, sleeve, look.shirt);
    rect(ctx, 2, y + 4, 2, 3 + swing, look.skin);
    if (look.wetsuit) rect(ctx, 2, y + 4, 2, 2 + swing, look.shirt);
    rect(ctx, 11, y + 2, 2, sleeve, look.shirt);
    rect(ctx, 12, y + 4, 2, 3 - swing, look.skin);
    if (look.wetsuit) rect(ctx, 12, y + 4, 2, 2 - swing, look.shirt);
  }
}

function drawReachingArms(ctx: Ctx, look: Look, dir: Exclude<DrawDir, "up">, y: number, reach: number) {
  const forearm = look.wetsuit ? look.shirt : look.skin;
  if (dir === "right") {
    rect(ctx, 9, y + 2, 3, 3, look.shirt);
    rect(ctx, 11, y + 4, 2, 2, forearm);
    rect(ctx, 12 + reach, y + 6, 2, 2, look.skin);
    return;
  }
  rect(ctx, 3, y + 2, 2, 3, look.shirt);
  rect(ctx, 11, y + 2, 2, 3, look.shirt);
  rect(ctx, 4 + reach, y + 5, 2, 3, forearm);
  rect(ctx, 10 - reach, y + 5, 2, 3, forearm);
  rect(ctx, 4 + reach, y + 7, 2, 1, look.skin);
  rect(ctx, 10 - reach, y + 7, 2, 1, look.skin);
}

/** On the back for walking: the neck shows over a shoulder, the body behind the torso. */
function drawSlungGuitar(ctx: Ctx, color: string, dir: DrawDir, bob: number, front: boolean) {
  const neck = P.woodDeep;
  if (dir === "up") {
    if (!front) return;
    rect(ctx, 8, 9 + bob, 1, 9, neck);
    ellipse(ctx, 8, 20 + bob, 3, 3, color);
    rect(ctx, 6, 19 + bob, 4, 1, shade(color, 0.25));
    px(ctx, 8, 21 + bob, P.woodDeep);
    return;
  }
  if (dir === "right") {
    if (front) return;
    rect(ctx, 3, 6 + bob, 1, 12, neck);
    ellipse(ctx, 3, 19 + bob, 2, 3, color);
    return;
  }
  if (!front) {
    rect(ctx, 12, 8 + bob, 1, 7, neck);
    return;
  }
  for (let i = 0; i < 6; i++) px(ctx, 5 + i, 15 + bob + i, P.woodDark); // strap across the chest
}

/** Across the lap with the neck to the right; `strum` moves the picking hand. */
function drawPlayedGuitar(ctx: Ctx, look: Look, color: string, dir: DrawDir, strum: number) {
  if (dir === "up") {
    rect(ctx, 0, 15, 3, 1, P.woodDeep);
    return;
  }
  const side = dir === "right";
  const cx = side ? 9 : 6;
  // A dark rim keeps the body readable against any shirt.
  ellipse(ctx, cx, 19, 4, 3, P.woodDark);
  ellipse(ctx, cx, 19, 3, 2, color);
  rect(ctx, cx - 2, 18, 3, 1, shade(color, 0.25));
  px(ctx, cx, 19, P.woodDeep);
  for (let i = 0; i < 5; i++) px(ctx, cx + 3 + i, 18 - Math.floor(i / 2), P.woodDeep);
  rect(ctx, Math.min(cx + 6, 13), 15, 2, 2, look.skin);
  rect(ctx, cx - 1, 17 + [0, 2, 1][strum], 2, 2, look.skin);
}

function drawApron(ctx: Ctx, color: string, dir: DrawDir, y: number) {
  const dark = shade(color, -0.25);
  if (dir === "up") {
    rect(ctx, 5, y, 1, 7, color);
    rect(ctx, 10, y, 1, 7, color);
    rect(ctx, 4, y + 6, 8, 1, color);
    return;
  }
  if (dir === "right") {
    rect(ctx, 9, y + 2, 2, 22 - y, color);
    rect(ctx, 10, y + 2, 1, 22 - y, dark);
    rect(ctx, 5, y + 6, 5, 1, color);
    return;
  }
  rect(ctx, 5, y, 1, 2, color);
  rect(ctx, 10, y, 1, 2, color);
  rect(ctx, 5, y + 2, 6, 23 - y, color);
  rect(ctx, 10, y + 2, 1, 23 - y, dark);
  rect(ctx, 6, y + 6, 4, 2, dark);
  px(ctx, 6, y + 6, shade(color, 0.2));
}

/** Board under the arm: upright at the side when seen front or back, level across the body in profile. */
function drawCarriedBoard(ctx: Ctx, look: Look, dir: DrawDir, bob: number) {
  const color = look.board;
  if (!color) return;
  const light = shade(color, 0.3);
  if (dir === "right") {
    const y = 18 + bob;
    rect(ctx, 1, y, 14, 3, color);
    rect(ctx, 0, y + 1, 1, 1, color);
    rect(ctx, 15, y + 1, 1, 1, color);
    rect(ctx, 1, y, 13, 1, light);
    rect(ctx, 3, y + 2, 11, 1, shade(color, -0.12));
    rect(ctx, 10, y - 1, 2, 3, look.skin); // hand over the rail
    return;
  }
  const x = dir === "down" ? 12 : 1;
  const top = 9 + bob;
  rect(ctx, x + 1, top, 1, 1, color);
  rect(ctx, x, top + 1, 3, 20, color);
  rect(ctx, x + 1, top + 21, 1, 1, color);
  rect(ctx, x, top + 1, 1, 20, light);
  rect(ctx, x + 1, top + 3, 1, 17, shade(color, -0.12)); // stringer
  if (dir === "down") rect(ctx, 12, 19 + bob, 2, 2, look.skin);
}

function drawHair(ctx: Ctx, look: Look, dir: DrawDir, y: number) {
  if (look.hairStyle === "bald") return;

  const { hair, hairStyle, accent } = look;
  rect(ctx, 5, y, 6, 1, hair);
  rect(ctx, 3, y + 1, 10, 3, hair);
  const sideLength = hairStyle === "long" ? 8 : 4;
  rect(ctx, 3, y + 4, 2, sideLength, hair);

  if (dir === "up") {
    rect(ctx, 4, y + 4, 8, hairStyle === "long" ? 8 : 5, hair);
    rect(ctx, 11, y + 4, 2, sideLength, hair);
  } else if (dir === "down") {
    rect(ctx, 11, y + 4, 2, sideLength, hair);
    if (!look.hat) rect(ctx, 5, y + 4, 3, 1, hair);
  } else {
    rect(ctx, 5, y + 4, 2, hairStyle === "long" ? 7 : 4, hair);
    px(ctx, 6, y + 6, look.skin);
  }

  if (hairStyle === "curly") {
    rect(ctx, 2, y + 5, 2, 2, hair);
    rect(ctx, 3, y + 7, 2, 3, hair);
    px(ctx, 2, y + 9, hair);
    if (dir !== "right") {
      rect(ctx, 12, y + 5, 2, 2, hair);
      rect(ctx, 11, y + 7, 2, 3, hair);
      px(ctx, 13, y + 9, hair);
    }
  }
  const hairShade = shade(hair, -0.22);
  const hairLight = shade(hair, 0.28);
  rect(ctx, 3, y + 4 + sideLength - 2, 2, 2, hairShade);
  if (dir !== "right") rect(ctx, 11, y + 4 + sideLength - 2, 2, 2, hairShade);
  if (dir === "up") {
    rect(ctx, 5, y + 1, 4, 1, hairLight);
    rect(ctx, 4, y + 3, 1, 3, hairLight);
    rect(ctx, 8, y + 4, 1, 4, hairShade); // parting of the strands
  } else if (!look.hat) {
    rect(ctx, 5, y + 1, 3, 1, hairLight);
    px(ctx, 4, y + 2, hairLight);
  }
  if (hairStyle === "bun") {
    if (!look.hat) {
      rect(ctx, 6, y - 2, 4, 3, hair);
    } else if (dir !== "down") {
      // A hat leaves room for a low bun at the nape.
      const bunX = dir === "right" ? 3 : 8;
      const bunY = y + 7;
      ellipse(ctx, bunX, bunY, 2, 2, hair);
      px(ctx, bunX - 1, bunY - 1, hairLight);
      px(ctx, bunX + 1, bunY + 1, hairShade);
    }
  }
  if (accent) {
    rect(ctx, 5, y + 1, 3, 1, accent);
    if (dir === "up" && hairStyle === "ponytail") rect(ctx, 10, y + 6, 1, 4, accent);
    if (hairStyle === "curly") px(ctx, 3, y + 6, accent);
  }
}

function drawCap(ctx: Ctx, hat: Hat, dir: DrawDir, y: number) {
  const backward = hat.style === "backwardCap";
  rect(ctx, 5, y, 6, 1, hat.color);
  rect(ctx, 4, y + 1, 8, 2, hat.color);
  rect(ctx, 3, y + 3, 10, 2, hat.color);
  rect(ctx, 5, y + 1, 2, 1, shade(hat.color, 0.3));
  rect(ctx, 11, y + 2, 1, 3, shade(hat.color, -0.2));

  if (dir === "right") {
    const panelX = backward ? 4 : 8;
    rect(ctx, panelX, y + 1, 4, 3, hat.panel ?? hat.color);
    rect(ctx, backward ? 1 : 9, y + 4, 6, 1, hat.brim);
    rect(ctx, backward ? 2 : 10, y + 5, 4, 1, hat.brim);
  } else if (backward === (dir === "up")) {
    rect(ctx, 5, y + 1, 6, 4, hat.panel ?? hat.color);
    rect(ctx, 3, y + 5, 10, 1, hat.brim);
    if (hat.mark) drawWaveMark(ctx, 6, y + 2, hat.mark);
  } else {
    rect(ctx, 6, y + 4, 4, 1, P.outline);
    rect(ctx, 6, y + 5, 4, 1, hat.brim);
  }
}

function drawHat(ctx: Ctx, hat: Hat, dir: DrawDir, y: number) {
  if (hat.style === "cap" || hat.style === "backwardCap") {
    drawCap(ctx, hat, dir, y);
    return;
  }

  const straw = hat.style === "straw";
  rect(ctx, 5, y, 6, 1, hat.color);
  rect(ctx, 4, y + 1, 8, 3, hat.color);
  rect(ctx, 3, y + 4, 10, 1, hat.brim);
  rect(ctx, 2, y + 5, 12, 1, straw ? hat.color : hat.brim);
  if (straw) {
    rect(ctx, 1, y + 4, 14, 1, hat.color);
    rect(ctx, 4, y + 3, 8, 1, hat.brim);
  } else if (hat.mark && dir === "down") {
    drawWaveMark(ctx, 6, y + 1, hat.mark);
  }
}

function drawHead(ctx: Ctx, look: Look, dir: DrawDir, bob: number) {
  const y = 4 + bob;
  if (look.hairStyle === "ponytail" && dir !== "down") {
    const x = dir === "up" ? 9 : 2;
    rect(ctx, x + 1, y + 5, 3, 2, P.woodDark);
    rect(ctx, x, y + 7, 4, 5, look.hair);
    rect(ctx, x, y + 12, 3, 2, look.hair);
    if (look.accent) rect(ctx, x + 1, y + 8, 1, 3, look.accent);
  }

  rect(ctx, 4, y, 8, 10, look.skin);
  rect(ctx, 5, y + 10, 6, 1, look.skin);
  const skinShade = shade(look.skin, -0.14);
  if (dir !== "right") rect(ctx, 11, y + 4, 1, 6, skinShade);
  rect(ctx, 5, y + 10, 6, 1, skinShade);
  // Round the jaw so the head isn't a box.
  ctx.clearRect(4, y + 9, 1, 1);
  if (dir !== "right") ctx.clearRect(11, y + 9, 1, 1);
  if (dir === "right") {
    rect(ctx, 10, y + 3, 3, 6, look.skin);
    px(ctx, 13, y + 6, look.skin);
    rect(ctx, 11, y + 4, 1, 2, P.outline);
    px(ctx, 11, y + 4, P.cream);
    px(ctx, 10, y + 7, P.pink);
    if (look.beard) rect(ctx, 8, y + 8, 4, 2, look.hair);
  } else if (dir === "down") {
    rect(ctx, 6, y + 5, 1, 2, P.outline);
    rect(ctx, 9, y + 5, 1, 2, P.outline);
    // A glint keeps the eyes readable on every skin tone.
    px(ctx, 6, y + 5, P.cream);
    px(ctx, 9, y + 5, P.cream);
    px(ctx, 5, y + 7, P.pink);
    px(ctx, 10, y + 7, P.pink);
    if (look.beard) {
      rect(ctx, 4, y + 8, 8, 2, look.hair);
      rect(ctx, 5, y + 10, 6, 1, look.hair);
    }
    rect(ctx, 7, y + 9, 2, 1, look.beard ? look.skin : P.woodDark);
  }
  drawHair(ctx, look, dir, y);
  if (look.hat) drawHat(ctx, look.hat, dir, y - 2);
}

function drawItem(ctx: Ctx, item: CharacterItem, dir: DrawDir, column: number) {
  const reach = [0, 1, -1][column];
  const side = dir === "right";
  switch (item) {
    case "broom":
      limb(ctx, [12, 14 + reach], [11 + reach * 2, 28], P.woodDark);
      rect(ctx, 9 + reach * 2, 27, 5, 3, P.thatch);
      rect(ctx, 9 + reach * 2, 29, 5, 1, P.thatchDark);
      break;
    case "stock": {
      const y = 19 - Math.abs(reach) * 3;
      rect(ctx, side ? 10 : 5, y, 5, 3, P.productTeal);
      rect(ctx, side ? 10 : 5, y + 3, 5, 1, P.tealDark);
      rect(ctx, side ? 11 : 6, y, 3, 1, P.cream);
      break;
    }
    case "placard":
      rect(ctx, side ? 11 : 5, 15 + reach, side ? 4 : 7, 4, P.woodLight);
      rect(ctx, side ? 12 : 6, 16 + reach, side ? 2 : 5, 2, column === 2 ? P.coralDark : P.signTeal);
      break;
    case "cloth":
      rect(ctx, (side ? 11 : 5) + reach, 18, 3, 2, P.sky);
      rect(ctx, (side ? 11 : 5) + reach, 20, 3, 1, P.cream);
      break;
    case "tray": {
      const x = side ? 8 : 4;
      ellipse(ctx, x + 3, 21, 4, 2, P.woodDark);
      rect(ctx, x + 1, 17, 3, 4, P.cream);
      rect(ctx, x + 1, 17, 3, 1, P.woodDeep);
      px(ctx, x + 4, 18, P.cream);
      px(ctx, x + 6, 20, P.thatch);
      break;
    }
    case "bag": {
      const x = side ? 10 : 9;
      const y = 22 + reach;
      rect(ctx, x + 1, y - 2, 3, 2, P.woodDark);
      rect(ctx, x, y, 5, 6, P.parchment);
      rect(ctx, x + 4, y, 1, 6, P.thatchDark);
      px(ctx, x + 2, y + 2, P.signTeal);
      break;
    }
    case "skateboard": {
      const x = side ? 2 : 4;
      const width = side ? 12 : 8;
      rect(ctx, x, 28, width, 2, P.coralDark);
      rect(ctx, x + 1, 28, width - 2, 1, P.cream);
      px(ctx, x + 2, 30, P.ironDark);
      px(ctx, x + width - 3, 30, P.ironDark);
      break;
    }
  }
}

function drawFrame(
  ctx: Ctx, ox: number, oy: number, look: Look, dir: Dir, pose: Pose, posture: Posture, column: number, item?: CharacterItem,
) {
  const facing = dir === "left" ? "right" : dir;
  const bob = pose === "stand" ? 0 : 1;

  ctx.save();
  ctx.translate(ox, oy);
  if (dir === "left") {
    ctx.translate(CHAR_W, 0);
    ctx.scale(-1, 1);
  }

  // A board set down to wax is drawn on the sand, not under the arm.
  const figure = posture === "kneel" ? { ...look, board: undefined } : look;
  if (posture === "seated") {
    drawSeatedLegs(ctx, look, facing === "right");
    ctx.translate(0, SEATED_DROP);
  } else if (posture === "kneel") {
    ctx.translate(0, KNEEL_DROP);
    drawKneelingLegs(ctx, look, facing);
  } else {
    ctx.save();
    if (item === "skateboard") ctx.translate(0, -3);
    drawLegs(ctx, look, facing === "right", pose);
    ctx.restore();
  }
  const played = posture === "seated" ? look.guitar : undefined;
  const working = item && WORK_ITEMS.some((tool) => tool === item);
  if (look.guitar && !played) drawSlungGuitar(ctx, look.guitar, facing, bob, false);
  if (facing === "up") drawCarriedBoard(ctx, figure, facing, bob);
  drawTorso(ctx, figure, facing, pose, bob, posture === "kneel" || working || item === "tray" ? [0, 1, -1][column] : undefined);
  if (look.guitar && !played) drawSlungGuitar(ctx, look.guitar, facing, bob, true);
  if (played) drawPlayedGuitar(ctx, look, played, facing, column);
  if (facing !== "up") drawCarriedBoard(ctx, figure, facing, bob);
  if (item) drawItem(ctx, item, facing, column);
  drawHead(ctx, figure, facing, bob);
  ctx.restore();
}

/**
 * Columns are stand, stepA and stepB. Rows follow DIRS. Seated and kneeling
 * sheets hold still, except for the hands: strumming a guitar or waxing a board.
 */
export function buildCharacterSheet(look: Look, posture: Posture = "stand", item?: CharacterItem): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(CHAR_W * POSES.length, CHAR_H * DIRS.length);
  const planted = posture !== "stand" || WORK_ITEMS.some((tool) => tool === item);
  DIRS.forEach((dir, row) => {
    POSES.forEach((pose, col) => {
      const ox = col * CHAR_W;
      const oy = row * CHAR_H;
      drawFrame(ctx, ox, oy, look, dir, planted ? "stand" : pose, posture, col, item);
      autoOutline(ctx, ox, oy, CHAR_W, CHAR_H, P.outline);
    });
  });
  return canvas;
}

/** Board on the water: level in profile, pointing at the viewer or away otherwise. */
function drawFloatingBoard(ctx: Ctx, color: string, dir: DrawDir, top: number) {
  const light = shade(color, 0.3);
  const dark = shade(color, -0.12);
  if (dir === "right") {
    rect(ctx, 1, top, 13, 3, color);
    px(ctx, 0, top + 1, color);
    rect(ctx, 14, top + 1, 2, 1, color);
    rect(ctx, 1, top, 13, 1, light);
    rect(ctx, 2, top + 2, 12, 1, dark);
    return;
  }
  rect(ctx, 6, top, 4, 30 - top, color);
  rect(ctx, 7, 30, 2, 1, color);
  rect(ctx, 6, top, 1, 30 - top, light);
  rect(ctx, 8, top + 1, 1, 29 - top, dark);
}

function drawWaterFrame(ctx: Ctx, look: Look, board: string, dir: DrawDir, mode: WaterPose, column: number) {
  if (mode === "ride") {
    // Low stance with the arms out for balance; the crouch deepens on the other frames.
    const crouch = column === 0 ? 0 : 1;
    if (dir !== "right") drawFloatingBoard(ctx, board, dir, 22);
    ctx.save();
    ctx.translate(0, crouch);
    drawLegs(ctx, look, dir === "right", dir === "right" ? "stepA" : "stand");
    ctx.translate(0, -2);
    drawTorso(ctx, look, dir, "stand", 0);
    const sleeve = look.wetsuit ? look.shirt : look.skin;
    if (dir === "right") {
      rect(ctx, 10, 17, 4, 2, sleeve);
      rect(ctx, 14, 17 - crouch, 2, 2, look.skin);
      rect(ctx, 1, 17, 3, 2, sleeve);
      rect(ctx, 0, 18 + crouch, 2, 2, look.skin);
    } else {
      rect(ctx, 0, 16, 3, 2, look.skin);
      rect(ctx, 13, 16, 3, 2, look.skin);
    }
    drawHead(ctx, look, dir, 0);
    ctx.restore();
    if (dir === "right") drawFloatingBoard(ctx, board, dir, 28);
    return;
  }
  if (column === 0) {
    // Sitting astride the board between waves, legs down in the water.
    if (dir !== "right") drawFloatingBoard(ctx, board, dir, 24);
    ctx.save();
    ctx.translate(dir === "right" ? -2 : 0, 6);
    drawTorso(ctx, look, dir, "stand", 0);
    drawHead(ctx, look, dir, 0);
    ctx.restore();
    if (dir === "right") drawFloatingBoard(ctx, board, dir, 26);
    return;
  }

  // Lying on the board, one arm reaching forward while the other pulls back.
  const forward = column === 1;
  const arm = look.wetsuit ? look.shirt : look.skin;
  const legs = look.wetsuit ? look.shirt : look.skin;
  if (dir === "right") {
    drawFloatingBoard(ctx, board, dir, 25);
    rect(ctx, 0, 23, 4, 2, legs);
    rect(ctx, 2, 21, 7, 4, look.shirt);
    rect(ctx, 2, 24, 7, 1, shade(look.shirt, -0.16));
    ctx.save();
    ctx.translate(2, 11);
    drawHead(ctx, look, dir, 0);
    ctx.restore();
    if (forward) rect(ctx, 12, 25, 2, 3, arm);
    else rect(ctx, 5, 25, 2, 3, arm);
    return;
  }
  drawFloatingBoard(ctx, board, dir, 16);
  if (dir === "up") {
    rect(ctx, 6, 25, 4, 4, legs);
    rect(ctx, 5, 18, 6, 7, look.shirt);
  } else {
    rect(ctx, 3, 19, 10, 3, look.shirt);
  }
  const [left, right] = forward === (dir === "down") ? [22, 17] : [17, 22];
  rect(ctx, 2, left, 2, 5, arm);
  rect(ctx, 12, right, 2, 5, arm);
  ctx.save();
  ctx.translate(0, dir === "down" ? 12 : 6);
  drawHead(ctx, look, dir, 0);
  ctx.restore();
}

/**
 * A surfer out on the water, with the usual 16 × 32 frames. `paddle` sheets
 * sit on the board in the first column and paddle in the others; `ride`
 * sheets stand on the board and crouch. Ripples are added after the outline
 * so the water around the board stays soft.
 */
export function buildWaterSheet(look: Look, mode: WaterPose): HTMLCanvasElement {
  const surfer: Look = { ...look, board: undefined, backpack: undefined, guitar: undefined, barefoot: true };
  const board = look.board ?? P.cream;
  const [canvas, ctx] = makeCanvas(CHAR_W * POSES.length, CHAR_H * DIRS.length);
  DIRS.forEach((dir, row) => {
    POSES.forEach((_, col) => {
      const ox = col * CHAR_W;
      const oy = row * CHAR_H;
      const facing = dir === "left" ? "right" : dir;
      ctx.save();
      ctx.translate(ox, oy);
      if (dir === "left") {
        ctx.translate(CHAR_W, 0);
        ctx.scale(-1, 1);
      }
      drawWaterFrame(ctx, surfer, board, facing, mode, col);
      ctx.restore();
      autoOutline(ctx, ox, oy, CHAR_W, CHAR_H, P.outline);
      const ripple = mode === "ride" && col > 0 ? P.foam : P.foamShade;
      rect(ctx, ox + 1, oy + 31, 3, 1, ripple);
      rect(ctx, ox + 12, oy + 31, 3, 1, ripple);
      px(ctx, ox + (col === 2 ? 6 : 9), oy + 31, P.foam);
    });
  });
  return canvas;
}

/** The surf session rider's frames, side-on facing the way they ride. */
export const SURF_STANCES = ["ride", "pump", "climb", "drop", "stall"] as const;
export type SurfStance = (typeof SURF_STANCES)[number];
export const SURFER_W = 24;

/** Crouch depth, how far the upper body leans toward the nose, and where each hand reaches. */
const STANCE: Record<SurfStance, { crouch: number; lean: number; front: [number, number]; back: [number, number] }> = {
  ride: { crouch: 2, lean: 0, front: [20, 17], back: [3, 18] },
  pump: { crouch: 4, lean: 0, front: [20, 20], back: [3, 21] },
  climb: { crouch: 1, lean: -1, front: [21, 12], back: [3, 22] },
  drop: { crouch: 4, lean: 1, front: [21, 21], back: [7, 12] },
  stall: { crouch: 1, lean: -2, front: [21, 15], back: [2, 17] },
};

/** A 2 px stroke between two points, for bent knees and outstretched arms. */
function limb(ctx: Ctx, [x0, y0]: [number, number], [x1, y1]: [number, number], color: string) {
  const steps = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    rect(ctx, Math.round(x0 + (x1 - x0) * i / steps), Math.round(y0 + (y1 - y0) * i / steps), 2, 2, color);
  }
}

function drawSurfStance(ctx: Ctx, look: Look, stance: SurfStance) {
  const { crouch, lean, front, back } = STANCE[stance];
  const legs = look.wetsuit ? look.shirt : look.skin;
  const sleeve = look.wetsuit ? look.shirt : look.skin;
  const hip: [number, number] = [11 + lean, 21 + crouch];
  const knee = 26 - Math.floor(crouch / 3);
  // Far arm and leg first: the back of the body, toward the tail.
  limb(ctx, [hip[0] - 2, hip[1] - 7], back, sleeve);
  rect(ctx, back[0], back[1], 2, 2, look.skin);
  limb(ctx, hip, [7, knee], look.wetsuit ? legs : look.shorts);
  limb(ctx, [7, knee], [6, 28], legs);
  rect(ctx, 5, 29, 3, 1, shade(look.skin, 0.08));
  rect(ctx, 5, 30, 4, 1, shade(look.skin, -0.17));
  limb(ctx, [hip[0] + 1, hip[1]], [16, knee], look.wetsuit ? legs : look.shorts);
  limb(ctx, [16, knee], [16, 28], legs);
  rect(ctx, 16, 29, 3, 1, shade(look.skin, 0.08));
  rect(ctx, 16, 30, 4, 1, shade(look.skin, -0.17));
  const shorts = look.wetsuit ? look.shirt : look.shorts;
  rect(ctx, hip[0] - 3, hip[1] - 2, 7, 3, shorts);
  rect(ctx, hip[0] - 3, hip[1], 7, 1, shade(shorts, -0.25));
  // Torso, leaning with the stance.
  const top = hip[1] - 9;
  const tx = hip[0] - 3 + lean;
  rect(ctx, tx, top + 1, 7, 7, look.shirt);
  rect(ctx, tx + 1, top, 5, 1, look.shirt);
  rect(ctx, tx, top + 2, 1, 6, shade(look.shirt, -0.16));
  px(ctx, tx + 5, top + 1, shade(look.shirt, 0.3));
  ctx.save();
  ctx.translate(tx - 1, top - 14);
  drawHead(ctx, look, "right", 0);
  ctx.restore();
  limb(ctx, [tx + 5, top + 2], front, sleeve);
  rect(ctx, front[0], front[1], 2, 2, look.skin);
}

/**
 * The surf session rider: one 24 × 32 frame per stance, facing right. The
 * board is a separate sprite; feet stand on the bottom rows.
 */
export function buildSurfStanceSheet(look: Look): HTMLCanvasElement {
  const rider: Look = { ...look, board: undefined, backpack: undefined, guitar: undefined, barefoot: true };
  const [canvas, ctx] = makeCanvas(SURFER_W * SURF_STANCES.length, CHAR_H);
  SURF_STANCES.forEach((stance, index) => {
    ctx.save();
    ctx.translate(index * SURFER_W, 0);
    drawSurfStance(ctx, rider, stance);
    ctx.restore();
    autoOutline(ctx, index * SURFER_W, 0, SURFER_W, CHAR_H, P.outline);
  });
  return canvas;
}

export function buildShadow(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(14, 5);
  ellipse(ctx, 7, 2, 6, 2, P.shadow);
  return canvas;
}

export const PLAYER_LOOK: Look = {
  skin: P.skin2,
  hair: P.woodDeep,
  hairStyle: "short",
  shirt: P.white,
  shorts: P.deepBlue,
  hat: { style: "cap", color: P.flagBlue, brim: P.navyDark, panel: P.white },
  backpack: P.wood,
  shoes: P.coralDark,
};

const playerSkin = { light: P.skin1, tan: P.skin2, brown: P.skin3, deep: P.skin4 };
const playerShirts = { white: P.white, coral: P.coral, teal: P.teal, navy: P.navy };
const playerHats: Record<PlayerAppearance["headwear"], Look["hat"]> = {
  trucker: PLAYER_LOOK.hat,
  bucket: { style: "bucket", color: P.cream, brim: P.sandDark, mark: P.navy },
  none: undefined,
};

export function playerLook({ skin, shirt, headwear }: PlayerAppearance): Look {
  return { ...PLAYER_LOOK, skin: playerSkin[skin], shirt: playerShirts[shirt], hat: playerHats[headwear] };
}

/** The player's look for the surf session: barefoot, with the backpack left on the beach. */
export function surferLook(appearance: PlayerAppearance): Look {
  return { ...playerLook(appearance), backpack: undefined, barefoot: true };
}

export const BOARDS_SHOPKEEPER_LOOK: Look = {
  skin: P.skin3,
  hair: P.woodDeep,
  hairStyle: "short",
  beard: true,
  shirt: P.white,
  shorts: P.signTealDark,
  hat: { style: "cap", color: P.cream, brim: P.signTeal, mark: P.signTeal },
  shirtMark: P.signTeal,
};

export const WEAR_SHOPKEEPER_LOOK: Look = {
  skin: P.skin2,
  hair: P.woodDark,
  hairStyle: "curly",
  accent: P.wood,
  shirt: P.cream,
  shorts: P.navy,
  hat: { style: "cap", color: P.white, brim: P.deepBlue, mark: P.deepBlue },
  shirtMark: P.teal,
};

export const GEAR_SHOPKEEPER_LOOK: Look = {
  skin: P.skin4,
  hair: P.ink,
  hairStyle: "ponytail",
  accent: P.ink,
  shirt: P.sun,
  shorts: P.navyDark,
};

export const GOODS_SHOPKEEPER_LOOK: Look = {
  skin: P.skin3,
  hair: P.ink,
  hairStyle: "bun",
  shirt: P.navy,
  shorts: P.cream,
  hat: { style: "bucket", color: P.cream, brim: P.parchment, mark: P.navy },
  shirtMark: P.cream,
};

export const WORKSHOP_SHOPKEEPER_LOOK: Look = {
  skin: P.skin2,
  hair: P.ink,
  hairStyle: "short",
  beard: true,
  shirt: P.bagSilver,
  shorts: P.navy,
  hat: { style: "backwardCap", color: P.deepBlue, brim: P.navyDark },
  apron: P.woodDark,
};

export const BEACH_CLUB_HOST_LOOK: Look = {
  skin: P.skin4,
  hair: P.ink,
  hairStyle: "curly",
  accent: P.sun,
  shirt: P.hibiscus,
  shorts: P.cream,
};

export const BEACH_CLUB_COACH_LOOK: Look = {
  skin: P.skin3,
  hair: P.woodDeep,
  hairStyle: "short",
  shirt: P.teal,
  shorts: P.tealDark,
  wetsuit: true,
  barefoot: true,
};

export const SURFER_LOOK: Look = {
  skin: P.skin2,
  hair: P.wood,
  hairStyle: "short",
  shirt: P.navy,
  shorts: P.navy,
  wetsuit: true,
  board: P.cream,
  shoes: P.skin2,
};
