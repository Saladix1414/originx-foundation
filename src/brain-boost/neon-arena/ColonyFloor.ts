import { colonyPropFootZ, type ArenaDefinition } from './ArenaDefinition';
import { COLONY_REACTOR_COLORS } from './ColonySectors';

type Point = readonly [number, number];

// Contacts measured from the opaque foot of each source asset.
const REACTOR = { sole: .016, height: 6.6, halfWidth: 2.38, rear: 2.2, cut: .72, lift: 0 };
const COOLANT = { sole: .045, height: 3.9, halfWidth: 1.66, rear: 1.18, cut: .32, lift: .12 };
const AUX_COOLANT = { ...COOLANT, height: 3.18, halfWidth: 1.36, rear: 1.05 };
const CARGO = { sole: .063, height: 3.42, halfWidth: 2.32, rear: 1.36, cut: .28, lift: 0 };
const STRAPPED = { sole: .032, height: 2.42, halfWidth: 1.65, rear: 1.08, cut: .25, lift: 0 };

export function colonyCoverProfile(kind: ArenaDefinition['obstacles'][number]['kind'], index: number) {
  if (kind === 'reactor') return REACTOR;
  if (kind === 'coolant') return index === 0 ? COOLANT : AUX_COOLANT;
  return index % 2 === 1 ? STRAPPED : CARGO;
}

/** Draw the two freight-bay silhouettes in the same inked style as the deck. */
export function paintColonyCargo(canvas: HTMLCanvasElement, stacked: boolean) {
  canvas.width = 256;
  canvas.height = 168;
  const ctx = canvas.getContext('2d')!;
  ctx.lineJoin = 'round';
  const panel = (points: readonly Point[], fill: string | CanvasGradient, stroke = '#241c29', width = 3) => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const crate = (x: number, y: number, width: number, height: number, orange: boolean) => {
    const bevel = Math.round(width * .09);
    const metal = orange ? '#a9633c' : '#65566e';
    const light = orange ? '#e5a366' : '#a38ca5';
    const front = orange ? '#78452f' : '#43364e';
    ctx.save();
    ctx.translate(x, y);
    panel([[0,bevel],[bevel,0],[width-bevel,0],[width,bevel],[width,height-5],
      [width-5,height],[5,height],[0,height-5]], front, '#241a27', 4);
    panel([[0,bevel],[bevel,0],[width-bevel,0],[width,bevel],[width,bevel*3],[0,bevel*3]], metal);
    // Distinct top, lit left bevel and dark right edge give the load a raised silhouette.
    panel([[0,bevel],[bevel,0],[width-bevel,0],[width,bevel],[width-bevel,bevel*2],[bevel,bevel*2]],
      orange ? '#d4834a' : '#82748c', '#312334', 2.5);
    panel([[0,bevel],[bevel,bevel*2],[bevel,height-8],[4,height-3],[0,height-5]],
      orange ? '#ae663f' : '#6c5974', '#352338', 2);
    panel([[width,bevel],[width-bevel,bevel*2],[width-bevel,height-8],[width-4,height-3],[width,height-5]],
      orange ? '#714332' : '#35293e', '#2b202d', 2);
    panel([[bevel,bevel*3],[width-bevel,bevel*3],[width-bevel,height-8],[bevel,height-8]], front, metal, 2);
    const braceTop = orange ? bevel * 3 + 2 : Math.round(height * .63);
    ctx.strokeStyle = '#2d202f';
    ctx.lineWidth = orange ? 7 : 10;
    for (const side of [-1, 1]) {
      const left = side === 1 ? bevel + 1 : width - bevel - 1;
      ctx.beginPath();
      ctx.moveTo(left, braceTop);
      ctx.lineTo(width - left, height - 9);
      ctx.stroke();
      ctx.strokeStyle = metal;
      ctx.lineWidth -= 3;
      ctx.stroke();
      ctx.strokeStyle = '#2d202f';
      ctx.lineWidth += 3;
    }
    if (!orange) {
      const lid = [[bevel, bevel * 2], [width - bevel, bevel * 2],
        [width - bevel, braceTop - 8], [width - bevel * 2, braceTop - 2],
        [bevel * 2, braceTop - 2], [bevel, braceTop - 8]] as const;
      const shade = ctx.createLinearGradient(0, bevel * 2, 0, braceTop);
      shade.addColorStop(0, '#80718d');
      shade.addColorStop(1, '#5d4c65');
      panel(lid, shade, '#302537', 2);
      ctx.strokeStyle = '#b6a0b7a0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bevel + 4, bevel * 2 + 4);
      ctx.lineTo(width - bevel - 4, bevel * 2 + 4);
      ctx.stroke();
      ctx.fillStyle = '#9a8598';
      ctx.fillRect(bevel + 5, braceTop - 13, 5, 2);
      ctx.fillRect(width - bevel - 10, braceTop - 13, 5, 2);
    }
    for (const corner of [0, width - bevel - 3]) {
      panel([[corner,bevel],[corner+bevel+3,bevel],[corner+bevel+3,bevel*2+2],[corner,bevel*2+2]], light, metal, 2);
      panel([[corner,height-bevel-3],[corner+bevel+3,height-bevel-3],
        [corner+bevel+3,height-4],[corner,height-4]], light, metal, 2);
      ctx.fillStyle = '#473441';
      ctx.fillRect(corner + Math.floor(bevel / 2), bevel + 3, 2, 3);
    }
    ctx.strokeStyle = orange ? '#f1b67880' : '#c2aac880';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bevel + 2, 3);
    ctx.lineTo(width - bevel - 2, 3);
    ctx.stroke();
    ctx.restore();
  };
  if (stacked) {
    crate(139, 17, 68, 99, true);
    crate(159, 76, 66, 74, true);
    crate(31, 37, 130, 120, false);
  } else {
    crate(17, 76, 61, 78, true);
    crate(179, 75, 60, 79, true);
    crate(72, 44, 112, 113, false);
  }
  ctx.fillStyle = '#282031';
  ctx.fillRect(113, 133, 20, 14);
  ctx.fillStyle = '#e9a45c';
  ctx.fillRect(118, 137, 10, 4);
}

/** Fine grains and broad mottling share the same arena-space texture. */
function paintMetalGrain(ctx: CanvasRenderingContext2D, size: number) {
  const side = 384;
  const grain = document.createElement('canvas');
  grain.width = grain.height = side;
  const layer = grain.getContext('2d')!;
  const pixels = layer.createImageData(side, side);
  const noise = (x: number, y: number, salt: number) => {
    let bits = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ salt;
    bits = Math.imul(bits ^ bits >>> 13, 1274126177);
    return ((bits ^ bits >>> 16) >>> 0) / 0xffffffff - .5;
  };
  const valueNoise = (x: number, y: number, span: number) => {
    const ix = Math.floor(x / span), iy = Math.floor(y / span);
    const fx = x / span - ix, fy = y / span - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const north = noise(ix, iy, span) * (1 - u) + noise(ix + 1, iy, span) * u;
    const south = noise(ix, iy + 1, span) * (1 - u) + noise(ix + 1, iy + 1, span) * u;
    return north * (1 - v) + south * v;
  };
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const i = (y * side + x) * 4;
    const value = valueNoise(x, y, 26) * .83 + valueNoise(x, y, 8) * .42 + noise(x, y, 731) * .28;
    pixels.data[i] = value >= 0 ? 172 : 20;
    pixels.data[i + 1] = value >= 0 ? 152 : 16;
    pixels.data[i + 2] = value >= 0 ? 177 : 30;
    pixels.data[i + 3] = Math.abs(value) * 71;
  }
  layer.putImageData(pixels, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(grain, 0, 0, size, size);
  ctx.restore();
}

export function paintColonyFloor(ctx: CanvasRenderingContext2D, arena: ArenaDefinition, size: number, sector = 0) {
  const scale = size / arena.floorSize;
  const edge = arena.halfExtent;
  ctx.setTransform(scale, 0, 0, scale, size / 2, size / 2);
  ctx.lineJoin = 'round';

  const line = (points: readonly Point[], color: string, width: number, closed = false) => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    if (closed) ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };

  const deck = ctx.createLinearGradient(-edge, -edge, edge, edge);
  deck.addColorStop(0, '#443449');
  deck.addColorStop(.48, '#5a3c4f');
  deck.addColorStop(1, '#393345');
  ctx.fillStyle = deck;
  ctx.fillRect(-arena.floorSize / 2, -arena.floorSize / 2, arena.floorSize, arena.floorSize);

  // Fixed plates with shared seams. The offsets continue across the full
  // deck, so following the marine does not reveal a repeated tile pattern.
  const levels = [-29, -24, -20.2, -16.8, -13.4, -9.9, -6.5, -3.2, .05, 3.45, 6.8, 10.1, 13.55, 17, 20.7, 24.3, 29];
  const joints: readonly (readonly number[])[] = [
    [-25,-19,-13,-8,-4,3,9,14,21,25], [-23,-18,-12,-7,-1,4,8,15,19,24],
    [-24,-20,-14,-9,-5,1,6,11,17,23], [-25,-18,-14,-8.5,-2.8,3.5,9,14,21,25],
    [-24,-20,-15.4,-10,-5.4,.8,5.4,12.5,18,24], [-23,-17,-12.4,-7,-2.7,2.3,7.6,13.4,19,25],
    [-24,-18.8,-14.2,-10.3,-5.4,-1.9,2.3,7.6,11.6,16.7,22,25],
    [-25,-20.3,-15.2,-10.3,-5.4,-1.9,2.3,5.7,10.3,14.7,20.2,24.4],
    [-24,-17.7,-13.2,-8.8,-4.4,-.2,3.9,7.6,11.6,16.7,22.6,26],
    [-24,-19.4,-13.2,-8.8,-4.4,.4,4.2,8.7,12.3,17.3,22.6,26],
    [-24,-18.5,-14.2,-9.2,-4.1,.4,4.2,8.7,13.6,18.3,22,26],
    [-26,-21,-16.8,-11.2,-6,-1.6,3.9,9.1,15.1,20,24.7],
    [-24,-18,-14,-9.2,-4,1.5,5.6,10.9,16,20,25],
    [-26,-21,-15.8,-10.7,-6.1,-1,3.8,8.7,14,18,23],
    [-24,-18,-12.4,-8.7,-4,1.6,7,12,16.4,21.2,25],
    [-25,-20,-14.4,-9.8,-4.1,1,6.1,11,17,23],
  ];
  const bendOffsets: Partial<Record<number, readonly Point[]>> = {
    5: [[-17, 0], [-15.9, -.52], [-8.1, -.52], [-7, 0]],
    7: [[-10.3, 0], [-8.8, -.62], [7.6, -.62], [9.1, 0]],
    10: [[-24, 0], [-22.6, .75], [-14.2, .75], [-13.2, 0], [4.2, 0], [5.4, -.47], [8.7, -.47], [10.1, 0]],
    12: [[-8, 0], [-6.8, -.6], [1, -.6], [2.3, 0]],
  };
  const seams = levels.map((z, i): Point[] => [[-29, z],
    ...(bendOffsets[i] ?? []).map(([x, dz]): Point => [x, z + dz]), [29, z]]);
  const slice = (seam: readonly Point[], left: number, right: number): Point[] => {
    const at = (x: number): Point => {
      const end = Math.max(1, seam.findIndex(([sx]) => sx >= x));
      const [ax, az] = seam[end - 1], [bx, bz] = seam[end];
      return [x, az + (bz - az) * (x - ax) / (bx - ax)];
    };
    return [at(left), ...seam.filter(([x]) => x > left && x < right), at(right)];
  };

  let seed = 713;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (const [row, cuts] of joints.entries()) {
    const edges = [-29, ...cuts, 29];
    for (let i = 1; i < edges.length; i++) {
      const left = edges[i - 1], right = edges[i];
      const top = slice(seams[row], left, right);
      const bottom = slice(seams[row + 1], left, right);
      const panel = [...top, ...[...bottom].reverse()];
      const alloy = ctx.createLinearGradient(left, levels[row], right, levels[row + 1]);
      const tint = Math.floor(random() * 14) + 16;
      alloy.addColorStop(0, `#a69bb2${tint.toString(16)}`);
      alloy.addColorStop(1, '#19152312');
      line(panel, '#201c2b55', .042, true);
      ctx.fillStyle = alloy;
      ctx.fill();

      if (i > 1) {
        line([top[0], bottom[0]], '#1c1827a6', .037);
        line([[left + .071, top[0][1] + .065], [left + .071, bottom[0][1] - .06]], '#b4a6bd25', .034);
      }
      for (const [x, z, side] of [[left + .13, top[0][1], 1], [right - .13, bottom.at(-1)![1], -1]]) {
        ctx.fillStyle = '#1d1929a6';
        ctx.beginPath(); ctx.arc(x, z + .16 * side, .048, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#aaa0b073';
        ctx.fillRect(x - .019, z + .16 * side - .028, .037, .019);
      }
    }
  }
  paintMetalGrain(ctx, size);
  // A muted warm center leaves the orange marine and red warnings readable.
  const wash = ctx.createRadialGradient(2, 1, 1, 2, 1, 19);
  wash.addColorStop(0, '#b763594d');
  wash.addColorStop(.58, '#9f535a2b');
  wash.addColorStop(1, '#9f535a00');
  ctx.fillStyle = wash;
  ctx.fillRect(-17, -18, 38, 38);

  for (const seam of seams.slice(1, -1)) {
    line(seam, '#1d1929a6', .039);
    line(seam.map(([x, z]): Point => [x, z + .067]), '#b7a5bc38', .035);
  }

  // Low contrast wear bridges adjacent plates rather than repeating in each cell.
  for (let i = 0; i < 78; i++) {
    const x = -28 + random() * 56, z = -28 + random() * 56;
    const radius = .65 + random() * 2.1;
    const dust = ctx.createRadialGradient(x, z, .08, x, z, radius);
    dust.addColorStop(0, i % 3 ? '#b5a5bc17' : '#18132139');
    dust.addColorStop(1, '#80738900');
    ctx.fillStyle = dust;
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  }
  for (let i = 0; i < 4300; i++) {
    const x = -28.5 + random() * 57, z = -28.5 + random() * 57;
    ctx.fillStyle = i % 2 ? '#bdb0c411' : '#17132215';
    ctx.fillRect(x, z, .022 + random() * .08, .023 + random() * .05);
  }

  // Armored grates sit flush in chamfered wells. The bars cast into the inset.
  const deckModules: readonly Point[] = [[-18.5, -13.2], [-24, .4], [17.7, 4.8], [16.2, 13.9],
    [-19.6, 18.1], [8.4, -20.1], [21.8, -14], [-7.8, 21.6]];
  for (const [index, [x, z]] of deckModules.entries()) {
    const vertical = index % 3 !== 1;
    const w = vertical ? .84 : 1.22, h = vertical ? 1.23 : .83, cut = .27;
    const rim: Point[] = [[x-w+cut,z-h],[x+w-cut,z-h],[x+w,z-h+cut],[x+w,z+h-cut],
      [x+w-cut,z+h],[x-w+cut,z+h],[x-w,z+h-cut],[x-w,z-h+cut]];
    line(rim, '#201b29', .2, true);
    ctx.fillStyle = '#2d2938';
    ctx.fill();
    line(rim, '#77717b9e', .073, true);
    ctx.fillStyle = '#15131d';
    ctx.fillRect(x - w + .2, z - h + .19, (w - .2) * 2, (h - .19) * 2);
    for (let slot = 0; slot < 7; slot++) {
      const offset = -w + .28 + slot * ((2 * w - .56) / 6);
      line([[x + offset, z - h + .25], [x + offset, z + h - .24]], '#484450', .105);
      line([[x + offset - .032, z - h + .27], [x + offset - .032, z + h - .29]], '#89808c54', .038);
    }
  }

  // Frame the combat deck with bolted guideways. These profiles are painted
  // flush on the floor; the player can cross them in every direction.
  const northwest: readonly Point[] = [[-edge, -6.15], [-17.1, -6.15], [-13.2, -10.7],
    [-6.8, -10.7], [-3.1, -14.9], [7.3, -14.9], [10.8, -18.7], [edge, -18.7]];
  const southwest: readonly Point[] = [[-edge, 5.9], [-15.8, 5.9],
    [-11.7, 10.55], [-11.7, 19], [-7.1, 24], [-7.1, edge]];
  const southeast: readonly Point[] = [[-4.35, edge], [-4.35, 16.05], [.5, 11.8],
    [7.45, 11.8], [9.9, 14.45], [13.0, 14.45], [17.1, 9.85], [edge, 9.85]];
  for (const [route, rim, accent] of [
    [northwest, '#7e6077', '#ba734f'],
    [southwest, '#7a5c75', '#bb724e'],
    [southeast, '#79617c', '#995943'],
  ] as const) {
    line(route.map(([x, z]): Point => [x + .12, z + .28]), '#170f22a6', 1.34);
    line(route, '#201727', 1.32);
    line(route, rim, 1.09);
    line(route, '#392b40', .91);
    line(route, '#171421', .65);
    line(route, accent, .31);
    line(route, '#ef9c6466', .08);
    for (const [x, z] of route.slice(1, -1)) {
      ctx.fillStyle = '#39253a';
      ctx.fillRect(x - .16, z - .43, .32, .86);
      ctx.fillStyle = '#bb8a7e';
      ctx.fillRect(x - .095, z - .34, .19, .11);
    }
  }
  const serviceDrop = (points: readonly Point[], color: string) => {
    line(points, '#191522', .64);
    line(points, '#735773', .48);
    line(points, '#302638', .33);
    line(points, color, .13);
    line(points, '#1e1725', .045);
  };
  serviceDrop([[-edge, -8], [-13, -8], [-11, -8]], '#5d9394');
  serviceDrop([[14.2, -edge], [14.2, -9], [14.2, -6.1]], '#c68a65');
  serviceDrop([[15.7, 15.2], [18.6, 15.2], [21, 17.9], [edge, 17.9]], '#5d9394');
  const serviceLamps: readonly Point[] = [[-19, -6.15], [-11.1, -10.7], [14.2, -13.5], [-20, 5.9], [2.7, 11.8], [21, 9.85]];
  for (const [x, z] of serviceLamps) {
    const glow = ctx.createRadialGradient(x, z, .08, x, z, .98);
    glow.addColorStop(0, '#ffae5754');
    glow.addColorStop(1, '#ffae5700');
    ctx.fillStyle = glow;
    ctx.fillRect(x - .98, z - .98, 1.96, 1.96);
    ctx.fillStyle = '#332331';
    ctx.fillRect(x - .38, z - .13, .76, .26);
    ctx.fillStyle = '#ffb458';
    ctx.fillRect(x - .28, z - .055, .56, .11);
  }

  // Restrict printed dots to the edges of the playable composition.
  for (const [cx, cz, width, depth] of [[-19.8, -14.6, 5.7, 3.2], [-14.6, 13.8, 3.1, 7.5],
    [18.8, -15.8, 6.4, 3.45], [19, 15.5, 6.2, 3.75]]) {
    ctx.fillStyle = '#21172c50';
    for (let dz = -depth / 2; dz <= depth / 2; dz += .21) {
      for (let dx = -width / 2; dx <= width / 2; dx += .21) {
        const distance = Math.hypot(2 * dx / width, 2 * dz / depth);
        const radius = .072 * Math.max(0, 1 - distance);
        if (radius < .012) continue;
        ctx.beginPath();
        ctx.arc(cx + dx, cz + dz, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Cross-light falls over plate seams and painted utility channels.
  // Wide pools of reflected color are baked into the same floor texture.
  for (const { x, z, kind } of arena.obstacles) {
    if (kind !== 'reactor' && kind !== 'coolant') continue;
    const radius = kind === 'reactor' ? 5.1 : 3.45;
    const pool = ctx.createRadialGradient(x + .55, z + 1, .6, x + .55, z + 1, radius);
    const reflection = kind === 'reactor' ? COLONY_REACTOR_COLORS[sector] ?? COLONY_REACTOR_COLORS[0] : '#57c3bc';
    pool.addColorStop(0, `${reflection}34`);
    pool.addColorStop(.53, `${reflection}10`);
    pool.addColorStop(1, '#ffffff00');
    ctx.fillStyle = pool;
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  }

  ctx.strokeStyle = '#151424';
  ctx.lineWidth = 1.55;
  ctx.strokeRect(-edge + .8, -edge + .8, 2 * edge - 1.6, 2 * edge - 1.6);
  ctx.strokeStyle = '#6f597d';
  ctx.lineWidth = .13;
  ctx.strokeRect(-edge + 1.48, -edge + 1.48, 2 * edge - 2.96, 2 * edge - 2.96);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 2);
    for (let x = -edge + 3; x < edge - 3; x += 4) {
      ctx.fillStyle = '#a17a58';
      ctx.fillRect(x, -edge + 1, .58, .17);
      ctx.fillStyle = '#3e344b';
      ctx.fillRect(x + .74, -edge + 1, 1.7, .17);
    }
    // Recessed perimeter channel. Raised walls and rails supply the depth.
    ctx.fillStyle = '#1b1523';
    ctx.fillRect(-edge, -edge - 2.3, edge * 2, 1.9);
    line([[-edge + .45, -edge - 1.87], [edge - .45, -edge - 1.87]], '#605169', .16);
    line([[-edge + .45, -edge - 1.58], [edge - .45, -edge - 1.58]], '#3f354a', .1);
    for (const x of [-18, -9, 0, 9, 18]) {
      ctx.fillStyle = '#3c3046';
      ctx.fillRect(x - 1.75, -edge - 1.5, 3.5, .8);
      for (let stripe = -1.5; stripe <= 1.25; stripe += .44) {
        line([[x + stripe, -edge - .79], [x + stripe + .26, -edge - 1.37]], '#be855a', .11);
      }
    }

    // Organic patches cling to the seams. Their highlights are baked into the deck.
    const [shadow, skin, vein] = [
      ['#252336', '#454d31', '#6d7946'],
      ['#183025', '#365643', '#72a069'],
      ['#39253b', '#5b3c58', '#a075a1'],
      ['#192b37', '#2e4250', '#58748a'],
    ][sector] ?? ['#242c29', '#3b493a', '#667858'];
    for (const [j, offset] of [-20, -8.6, 8.9, 19.4].entries()) {
      const x = offset + (i % 2 ? 1.2 : 0);
      const z = -edge + .56;
      const depth = (sector === 1 ? 2.55 : 1.8) + (j % 2) * .38;
      const shape: Point[] = [[x - 1.8, z], [x + 1.65, z], [x + 1.35, z + .64],
        [x + .75, z + .84], [x + .84, z + depth - .35], [x + .25, z + depth],
        [x - .22, z + depth - .48], [x - .85, z + depth - .1], [x - 1.16, z + .8]];
      line(shape, shadow, .24, true);
      ctx.fillStyle = skin;
      ctx.fill();
      line([[x - .7, z + .17], [x - .54, z + .62], [x + .18, z + 1.02], [x + .28, z + depth - .19]], vein, .09);
      line([[x - .53, z + .61], [x - .77, z + 1.14], [x - .86, z + depth - .25]], vein, .055);
      for (let pore = 0; pore < 6; pore++) {
        const px = x + (pore % 3 - 1) * .36, pz = z + .27 + Math.floor(pore / 3) * .42;
        ctx.fillStyle = shadow;
        ctx.fillRect(px, pz, .13, .075);
        ctx.fillStyle = vein;
        ctx.fillRect(px + .018, pz + .09, .07, .032);
      }
    }
    for (const x of [-edge + 6, edge - 6]) {
      ctx.fillStyle = '#191725';
      ctx.fillRect(x - 2, -edge + 1.75, 4, .8);
      ctx.fillStyle = '#62526f';
      for (let bar = -1.8; bar < 1.9; bar += .28) {
        ctx.fillRect(x + bar, -edge + 1.85, .09, .6);
      }
    }
    ctx.restore();
  }

  for (const [index, obstacle] of arena.obstacles.entries()) {
    const { x, z, kind } = obstacle;
    const foot = colonyPropFootZ(obstacle);
    const { halfWidth: half, rear, cut } = colonyCoverProfile(kind, index);
    const contactOutline = (rim: number, shiftX = 0, shiftZ = 0): Point[] => {
      const left = x - half - rim + shiftX, right = x + half + rim + shiftX;
      const back = z - rear - rim + shiftZ, front = foot + rim + shiftZ;
      return [[left + cut, back], [right - cut, back], [right, back + cut], [right, front - cut],
        [right - cut, front], [left + cut, front], [left, front - cut], [left, back + cut]];
    };
    // Directional penumbra crosses the surrounding panels. The darkest band hugs the base.
    for (let penumbra = 6; penumbra > 0; penumbra--) {
      line(contactOutline(.06 + penumbra * .086, -.23, .19), '#100d1b11', .14, true);
      ctx.fillStyle = '#100d1b12';
      ctx.fill();
    }
    if (kind === 'reactor' || kind === 'freight') {
      const outer = contactOutline(kind === 'reactor' ? .63 : .32);
      line(outer.map(([px, pz]): Point => [px, pz + .18]), '#17101fba', .32, true);
      line(outer, '#211725', .22, true);
      ctx.fillStyle = kind === 'reactor' ? '#3b2b42' : '#3d3044';
      ctx.fill();
      line(outer, kind === 'reactor' ? '#ba7a588f' : '#78607c96', .083, true);
      if (kind === 'freight') {
        for (let mark = x - half + cut; mark < x + half - cut; mark += .37) {
          line([[mark, foot + .39], [mark + .22, foot + .18]], '#e69760b6', .1);
        }
      }
    }
    if (kind === 'freight' && index % 2 === 0) {
      // Projected yellow stripes mark the staging space along the cargo bay.
      const edgeX = x - half - .45;
      for (let mark = z - rear; mark < foot + .13; mark += .42) {
        line([[edgeX - .36, mark + .26], [edgeX, mark]], '#d18851af', .15);
      }
    }
    line(contactOutline(.075), '#15111ecc', .14, true);
    ctx.fillStyle = kind === 'coolant' ? '#383543' : '#2a223780';
    ctx.fill();
    if (kind === 'coolant') {
      // Its sheet-metal shoe carries the asset. The reactor already contains its own sill.
      line(contactOutline(.14), '#72667a9e', .067, true);
      line([[x - half + cut, foot + .12], [x + half - cut, foot + .12]], '#8b778e8c', .063);
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#c18950';
        ctx.fillRect(x + side * (half - .42) - .12, foot + .11, .24, .088);
      }
    } else {
      for (const side of [-1, 1]) {
        const corner = x + side * (half + .23);
        line([[corner, foot - .38], [corner, foot + .28], [corner - side * .33, foot + .28]], '#80707875', .061);
      }
    }
  }
  // These marks stay on the deck. Keep them out of the center and below
  // the contrast of enemy attack tells and supply pickups.
  if (sector === 1) {
    for (const { x, z, kind } of arena.obstacles) {
      if (kind !== 'coolant') continue;
      const direction = Math.sign(x);
      for (let i = 0; i < 11; i++) {
        const angle = i * Math.PI * 2 / 11;
        const dx = Math.cos(angle), dz = Math.sin(angle);
        const trunk: Point[] = [[x + dx, z + dz], [x + dx * 3, z + dz * 3],
          [x + dx * 4 + dz * .65, z + dz * 4], [x + dx * 6 + direction * .45, z + dz * 5.5]];
        line(trunk, '#14291f', .48);
        line(trunk, '#608361a6', .13);
        line([trunk[2], [x + dx * 5 + dz * 1.2, z + dz * 5 - dx]], '#60836188', .1);
      }
    }
  } else if (sector === 2) {
    for (const { x, z, radius, kind } of arena.obstacles) {
      if (kind !== 'freight') continue;
      for (let i = 0; i < 15; i++) {
        const angle = i * 2.39996;
        const reach = radius + .55 + random() * 2.6;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(angle) * reach, z + Math.sin(angle) * reach,
          .38 + random() * .5, .25 + random() * .3, angle, 0, Math.PI * 2);
        ctx.fillStyle = '#522b53c2';
        ctx.fill();
        ctx.strokeStyle = '#a5649a80';
        ctx.lineWidth = .1;
        ctx.stroke();
      }
    }
  } else if (sector === 3) {
    ctx.fillStyle = '#080d1d50';
    ctx.fillRect(-edge, -edge, edge * 2, edge * 2);
    for (let side = 0; side < 4; side++) {
      ctx.save();
      ctx.rotate(side * Math.PI / 2);
      for (const x of [-17, -9, 0, 9, 17]) {
        const strip: Point[] = [[x - 1.1, -edge + 2.8], [x - .7, -edge + 2.4], [x + .7, -edge + 2.4], [x + 1.1, -edge + 2.8]];
        line(strip, '#467d9955', .65);
        line(strip, '#83b9d4bd', .15);
      }
      ctx.restore();
    }
    const reactor = arena.obstacles.find(o => o.kind === 'reactor');
    if (reactor) {
      const { x, z } = reactor;
      const fracture: Point[] = [[x + 1, z - 1], [x + 3, z - 2], [x + 4, z - 1.6], [x + 6, z - 3.4],
        [x + 8, z - 3], [x + 9, z - 4.2], [x + 10, z - 4]];
      line(fracture, '#111a2c', .65);
      line(fracture, '#80bbd99c', .16);
    }
  }

}
