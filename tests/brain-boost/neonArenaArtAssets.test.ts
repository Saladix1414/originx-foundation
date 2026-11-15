import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';

const assets = [
  'marine-industrial-v2.webp',
  'skitter-armored-v2.webp',
  'spitter-acid-v2.webp',
  'colony-deck-v2.webp',
  'reactor-industrial-v2.webp',
  'coolant-industrial-v2.webp',
  'cargo-industrial-v2.webp',
];

test('el paquete visual industrial contiene WebP válidos y no placeholders', () => {
  for (const asset of assets) {
    const path = `src/brain-boost/neon-arena/assets/${asset}`;
    assert.ok(statSync(path).size > 10_000, `${asset} debe contener arte de producción`);
    const header = readFileSync(path).subarray(0, 12);
    assert.equal(header.subarray(0, 4).toString(), 'RIFF', `${asset} necesita cabecera RIFF`);
    assert.equal(header.subarray(8, 12).toString(), 'WEBP', `${asset} necesita formato WebP`);
  }
});
