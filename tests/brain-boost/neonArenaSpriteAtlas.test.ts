import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';

const root = 'src/brain-boost/neon-arena';
const atlasRoot = `${root}/assets/arcade-atlas`;
const readManifest = (name: string) => JSON.parse(readFileSync(`${atlasRoot}/${name}.json`, 'utf8')) as {
  id: string; columns: number; rows: number; frameWidth: number; frameHeight: number;
  anchor: { x: number; y: number };
  animations: Record<string, { frames: number[]; fps: number; loop: boolean }>;
};
const pngSize = (path: string) => {
  const png = readFileSync(path);
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
};

test('los atlas coinciden exactamente con su grilla y clips declarados', () => {
  for (const name of ['marine-v1', 'beetle-v1']) {
    const manifest = readManifest(name);
    const path = `${atlasRoot}/${name}.png`;
    const size = pngSize(path);
    const count = manifest.columns * manifest.rows;
    assert.deepEqual(size, {
      width: manifest.columns * manifest.frameWidth,
      height: manifest.rows * manifest.frameHeight,
    });
    assert.ok(statSync(path).size > 75_000, `${name} debe conservar detalle de producción`);
    assert.ok(manifest.anchor.y > 0 && manifest.anchor.y < .15, `${name} debe apoyar pies o patas sobre el suelo`);
    for (const clip of Object.values(manifest.animations)) {
      assert.ok(clip.frames.length > 0 && clip.fps > 0);
      assert.ok(clip.frames.every(frame => frame >= 0 && frame < count));
    }
  }
});

test('el marine y el escarabajo tienen estados arcade completos', () => {
  assert.deepEqual(Object.keys(readManifest('marine-v1').animations),
    ['idle', 'walk', 'fire', 'walk_fire', 'hit', 'death']);
  assert.deepEqual(Object.keys(readManifest('beetle-v1').animations),
    ['idle', 'crawl', 'attack', 'hit', 'death']);
});

test('el renderer conserva píxeles y separa animación de simulación', () => {
  const atlas = readFileSync(`${root}/SpriteAtlas.ts`, 'utf8');
  const animator = readFileSync(`${root}/ArcadeSpriteAnimator.ts`, 'utf8');
  const world = readFileSync(`${root}/SurvivalWorld.ts`, 'utf8');
  const css = readFileSync(`${root}/NeonArenaGame.css`, 'utf8');
  assert.match(atlas, /THREE\.NearestFilter/);
  assert.match(atlas, /generateMipmaps = false/);
  assert.match(animator, /setState\(next/);
  assert.match(world, /p\.input\.firing/);
  assert.match(world, /attackWindup \? 'attack'/);
  assert.match(css, /image-rendering:pixelated/);
});
