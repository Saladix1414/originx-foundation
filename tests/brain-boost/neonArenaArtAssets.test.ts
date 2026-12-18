import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';

const worldPath = 'src/brain-boost/neon-arena/SurvivalWorld.ts';
const worldSource = readFileSync(worldPath, 'utf8');

test('la colonia usa arte industrial animado con pivote físico de suelo', () => {
  assert.match(worldSource, /loadIndustrialArtRig/, 'el mundo debe cargar el rig 2.5D de producción');
  assert.match(worldSource, /sprite\.center\.set\(anchor\.x, anchor\.y\)/, 'cada actor necesita el pivote de suelo escrito en su atlas');
  assert.match(worldSource, /gait\.sample\(p\.x, p\.z, t\)/, 'el ciclo debe avanzar con distancia recorrida y no patinar');
  assert.match(worldSource, /material\.rotation = 0/, 'el personaje no debe rotar la tarjeta y atravesar el piso');
  assert.match(worldSource, /marine-v2\.png/, 'el marine necesita marcha, disparo, impacto y caída en un atlas coherente');
  assert.match(worldSource, /beetle-chitin-v2\.png/, 'el escarabajo necesita un atlas coherente de seis poses');
  const atlas = readFileSync('src/brain-boost/neon-arena/assets/arcade-atlas/beetle-chitin-v2.png');
  assert.equal(atlas.readUInt32BE(16), 384);
  assert.equal(atlas.readUInt32BE(20), 256);
  assert.match(worldSource, /acid-v1\.png/, 'el insecto ácido necesita seis poses articuladas de patas y carga');
});

test('la marcha conserva registro de torso y contacto de pies al estilo arcade', () => {
  assert.match(worldSource, /ArcadeSpriteAnimator/, 'la cadencia debe vivir en una máquina de estados y no en una agitación de tarjeta');
  assert.match(worldSource, /walk_fire/, 'mover y disparar debe ser un estado visual explícito');
  assert.match(worldSource, /spriteDepth/, 'la profundidad debe ordenarse por el punto de contacto con el suelo');
  assert.match(worldSource, /strideByFrame/, 'cada cuadro debe alternar el apoyo físico de los pies');
  assert.match(worldSource, /footContact/, 'el pie elevado debe perder sombra mientras el pie de apoyo permanece pegado al suelo');
  assert.match(worldSource, /softShadowTexture/, 'actores y maquinaria necesitan sombras de contacto suaves');
  const floorSource = readFileSync('src/brain-boost/neon-arena/ColonyFloor.ts', 'utf8');
  assert.match(floorSource, /const foot = colonyPropFootZ\(obstacle\)/);
  assert.match(worldSource, /const footZ = colonyPropFootZ\(obstacle\)/, 'la sombra y el sprite deben compartir la coordenada de apoyo');
  assert.match(worldSource, /shadowProfile/, 'la sombra de los insectos debe responder a la pose de sus patas');
  assert.match(worldSource, /organicSplatTexture/, 'las bajas deben dejar manchas orgánicas y no círculos planos');
});

test('los objetos ambientales conservan arte, animación y colisiones', () => {
  for (const file of ['reactor-amber.webp', 'reactor-cyan.webp', 'coolant.webp', 'cargo-tall.webp', 'cargo-strapped.webp']) {
    const path = `src/brain-boost/neon-arena/assets/industrial-rig/${file}`;
    assert.ok(statSync(path).size > 25_000, `${file} debe ser un activo de producción`);
  }
  assert.match(worldSource, /prop\.kind === 'reactor'/, 'el reactor debe pulsar sin mover su base');
  assert.match(worldSource, /this\.arena\.obstacles\.map/, 'el arte ambiental debe usar los obstáculos físicos existentes');
});

test('el marine GLB contiene cuerpo, rifle y dos piernas independientes', () => {
  const path = 'public/brain-boost/neon-arena/marine-arcade-pop.glb';
  assert.ok(statSync(path).size > 100_000, 'el GLB debe contener geometría y textura de producción');
  const model = readFileSync(path);
  for (const part of ['MarineArmor', 'MarineLeg0', 'MarineLeg1', 'MarineRifle']) {
    assert.ok(model.includes(Buffer.from(part)), `falta la pieza articulada ${part}`);
  }
});

test('la cubierta industrial combina textura, relieve, rugosidad y sectores', () => {
  assert.match(worldSource, /paintColonyFloor/, 'el mapa necesita la cubierta industrial completa');
  assert.match(worldSource, /normalMap/, 'el suelo necesita relieve material');
  assert.match(worldSource, /roughnessMap/, 'el suelo necesita variación de rugosidad');
  assert.match(worldSource, /setMapPhase/, 'los sectores deben evolucionar con la campaña');
});
