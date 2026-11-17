import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';

const worldPath = 'src/brain-boost/neon-arena/SurvivalWorld.ts';
const worldSource = readFileSync(worldPath, 'utf8');

test('la colonia renderiza actores y maquinaria como volúmenes 3D animables', () => {
  assert.doesNotMatch(worldSource, /THREE\.(?:Sprite|SpriteMaterial)/, 'las entidades no deben volver a ser tarjetas de cámara');
  assert.doesNotMatch(worldSource, /assets\/(?:marine|skitter|spitter|reactor|coolant|cargo)-industrial/, 'el mundo no debe sustituir volúmenes por recortes WebP');
  assert.match(worldSource, /loadMarineArmor/, 'el marine debe cargar su modelo articulado');
  assert.match(worldSource, /colonyLegSegment/, 'los insectos deben conservar patas segmentadas');
  assert.match(worldSource, /buildColonyCover/, 'la maquinaria debe conservar profundidad y coincidir con sus colisiones');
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
