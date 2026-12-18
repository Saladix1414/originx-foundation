/** Sample authoritative positions only when simulation time advances. */
export class ArcadeGait {
  private time = -1;
  private x = 0;
  private z = 0;
  private distance = 0;
  moving = false;
  flipped = false;

  reset(x: number, z: number, time: number) {
    this.x = x;
    this.z = z;
    this.time = time;
    this.distance = 0;
    this.moving = false;
    this.flipped = false;
  }

  sample(x: number, z: number, time: number) {
    if (this.time < 0 || time < this.time) {
      this.reset(x, z, time);
      return;
    }
    if (time === this.time) return;
    const dx = x - this.x;
    const distance = Math.hypot(dx, z - this.z);
    this.x = x;
    this.z = z;
    this.time = time;
    // Spawn placement and abrupt repositioning are not footsteps.
    this.moving = distance > .001 && distance < 3;
    if (!this.moving) return;
    this.distance += distance;
    this.face(dx / distance);
  }

  face(horizontal: number) {
    // Keep the last side on near-vertical movement or aim.
    if (Math.abs(horizontal) > .20) this.flipped = horizontal < 0;
  }

  frame(frames: readonly number[], cycleLength: number) {
    return frames[Math.floor(this.phase(cycleLength) * frames.length)];
  }

  phase(cycleLength: number) {
    return (this.distance % cycleLength) / cycleLength;
  }
}
