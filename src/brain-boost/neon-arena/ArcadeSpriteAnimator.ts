import type { SpriteAtlasManifest } from './SpriteAtlas';

/** Small deterministic state machine: simulation chooses the state; this class
 * owns only visual cadence and never changes gameplay or collision data. */
export class ArcadeSpriteAnimator<State extends string> {
  private state: State;
  private cursor = 0;
  private elapsed = 0;

  constructor(private readonly manifest: SpriteAtlasManifest<State>, initial: State) {
    this.state = initial;
  }

  get currentState() { return this.state; }
  get frame() { return this.manifest.animations[this.state].frames[this.cursor] ?? 0; }

  setState(next: State, restart = false) {
    if (!restart && next === this.state) return false;
    this.state = next;
    this.cursor = 0;
    this.elapsed = 0;
    return true;
  }

  update(delta: number, playbackRate = 1) {
    const clip = this.manifest.animations[this.state];
    if (clip.frames.length < 2 || delta <= 0 || playbackRate <= 0) return this.frame;
    this.elapsed += Math.min(.1, delta) * playbackRate;
    const frameDuration = 1 / clip.fps;
    while (this.elapsed >= frameDuration) {
      this.elapsed -= frameDuration;
      if (this.cursor < clip.frames.length - 1) this.cursor++;
      else if (clip.loop) this.cursor = 0;
      else { this.elapsed = 0; break; }
    }
    return this.frame;
  }
}
