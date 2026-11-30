import type Phaser from "phaser";
import { DIRS, type Dir } from "../art/characters";

function addWalkAnimations(scene: Phaser.Scene, texture: string) {
  for (const [row, direction] of DIRS.entries()) {
    const key = `${texture}-walk-${direction}`;
    if (scene.anims.exists(key)) continue;
    const stand = row * 3;
    scene.anims.create({
      key,
      frames: [stand, stand + 1, stand, stand + 2].map((frame) => ({ key: texture, frame })),
      frameRate: 8,
      repeat: -1,
    });
  }
}

export class Character {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Image;
  /** The sheet on show; seated, kneeling and water sheets share the walking layout. */
  private sheet: string;

  constructor(scene: Phaser.Scene, x: number, y: number, texture: string, protected facing: Dir) {
    addWalkAnimations(scene, texture);
    this.sheet = texture;
    this.shadow = scene.add.image(x, y, "shadow").setDepth(y);
    this.sprite = scene.add.sprite(x, y, texture, DIRS.indexOf(facing) * 3)
      .setOrigin(0.5, 1).setDepth(y);
  }

  get direction(): Dir {
    return this.facing;
  }

  protected face(dx: number, dy: number) {
    if (dx === 0 && dy === 0) return;
    this.facing = Math.abs(dx) > Math.abs(dy)
      ? (dx < 0 ? "left" : "right")
      : (dy < 0 ? "up" : "down");
  }

  protected place(x: number, y: number) {
    this.shadow.setPosition(x, y).setDepth(y);
    this.sprite.setPosition(x, y).setDepth(y);
  }

  protected setVisible(visible: boolean) {
    this.sprite.setVisible(visible);
    this.shadow.setVisible(visible);
  }

  /** Nothing casts a shadow on the water. */
  protected setShadowVisible(visible: boolean) {
    this.shadow.setVisible(visible);
  }

  /** Swaps to another sheet with the same frame layout, such as a seated one. */
  protected useSheet(texture: string) {
    this.sprite.stop();
    addWalkAnimations(this.sprite.scene, texture);
    this.sheet = texture;
    this.sprite.setTexture(texture, DIRS.indexOf(this.facing) * 3);
  }

  protected walk(x: number, y: number, animationRate = 1) {
    this.place(x, y);
    this.animate(animationRate);
  }

  /** Cycles the current sheet's frames in place: steps, paddle strokes, or busy hands. */
  protected animate(animationRate = 1) {
    this.sprite.play(`${this.sheet}-walk-${this.facing}`, true);
    this.sprite.anims.timeScale = animationRate;
  }

  protected stand() {
    if (this.sprite.anims.isPlaying) this.sprite.stop();
    const frame = DIRS.indexOf(this.facing) * 3;
    if (Number(this.sprite.frame.name) !== frame) this.sprite.setFrame(frame);
  }
}
