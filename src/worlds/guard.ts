/** What a frame may take, and how often in a row it may take longer. A theme never holds up the work. */
const SLOW = 120;
const OFTEN = 10;
const COARSE = 0.4;

/** Watches how fast a scene is drawn. One that is too slow gets a coarser picture, and then stands still. */
export class Guard {
  /** How many points it draws, against those of the screen. */
  scale = 0.75;
  tired = false;
  private late = 0;
  /** `gap` is the time since the frame before, in ms. */
  saw(gap: number) {
    this.late = gap > SLOW ? this.late + 1 : 0;
    if (this.late < OFTEN) return;
    this.late = 0;
    if (this.scale > COARSE) this.scale = COARSE;
    else this.tired = true;
  }
}
