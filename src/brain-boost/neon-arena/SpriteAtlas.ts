import * as THREE from 'three';

export type ArcadeClip = Readonly<{
  frames: readonly number[];
  fps: number;
  loop: boolean;
}>;

export type SpriteAtlasManifest<State extends string = string> = Readonly<{
  id: string;
  columns: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  anchor: Readonly<{ x: number; y: number }>;
  animations: Readonly<Record<State, ArcadeClip>>;
}>;

export type SpriteAtlas<State extends string = string> = Readonly<{
  manifest: SpriteAtlasManifest<State>;
  frames: readonly THREE.Texture[];
  aspect: number;
}>;

/**
 * Splits one GPU image into lightweight texture views. Every frame retains
 * nearest-neighbour sampling and no mipmaps, so authored pixels do not blur
 * when the orthographic camera or a mobile DPR changes.
 */
export function buildSpriteAtlas<State extends string>(
  source: THREE.Texture,
  manifest: SpriteAtlasManifest<State>,
): SpriteAtlas<State> {
  const count = manifest.columns * manifest.rows;
  const frames = Array.from({ length: count }, (_, index) => {
    const column = index % manifest.columns;
    const row = Math.floor(index / manifest.columns);
    const texture = source.clone();
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.repeat.set(1 / manifest.columns, 1 / manifest.rows);
    texture.offset.set(column / manifest.columns, 1 - (row + 1) / manifest.rows);
    texture.needsUpdate = true;
    return texture;
  });
  return { manifest, frames, aspect: manifest.frameWidth / manifest.frameHeight };
}

export function validateSpriteAtlasManifest<State extends string>(manifest: SpriteAtlasManifest<State>) {
  const frameCount = manifest.columns * manifest.rows;
  if (!manifest.id || manifest.columns < 1 || manifest.rows < 1 || manifest.frameWidth < 1 || manifest.frameHeight < 1) {
    throw new Error('Atlas de sprites inválido: grilla o dimensiones incompletas.');
  }
  if (manifest.anchor.x < 0 || manifest.anchor.x > 1 || manifest.anchor.y < 0 || manifest.anchor.y > 1) {
    throw new Error(`Atlas ${manifest.id}: el pivote debe estar dentro del cuadro.`);
  }
  for (const [state, clip] of Object.entries<ArcadeClip>(manifest.animations)) {
    if (!clip.frames.length || clip.fps <= 0 || clip.frames.some(frame => frame < 0 || frame >= frameCount)) {
      throw new Error(`Atlas ${manifest.id}: clip ${state} inválido.`);
    }
  }
  return manifest;
}
