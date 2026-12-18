/** Hand-drawn 128px cells for the shared colony animation sheets. */
export function paintColonyInsectAtlas(kind: 'beetle' | 'spitter') {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const ink = '#1a1422';
  const lime = kind === 'spitter';

  function shape(d: string, fill: string | CanvasGradient, stroke = ink, width = 3) {
    const path = new Path2D(d);
    ctx!.fillStyle = fill;
    ctx!.fill(path);
    ctx!.strokeStyle = stroke;
    ctx!.lineWidth = width;
    if (width > 0) ctx!.stroke(path);
  }

  function line(d: string, paint: string, width: number) {
    ctx!.strokeStyle = paint;
    ctx!.lineWidth = width;
    ctx!.stroke(new Path2D(d));
  }

  function drawBeetleTripods(phase: number, stride: number) {
    // Separate armor plates expose the hinge at each knee.
    const legs = [
      [35, 69, 15, 63, 16, 90], [55, 69, 75, 57, 86, 82], [82, 72, 103, 67, 111, 92],
      [32, 77, 12, 84, 17, 107], [51, 79, 29, 98, 30, 119], [70, 82, 66, 98, 75, 120],
    ];
    const armorSegment = (ax: number, ay: number, bx: number, by: number,
      width: number, tip: number, fill: string) => {
      const length = Math.hypot(bx - ax, by - ay);
      const nx = (ay - by) / length, ny = (bx - ax) / length;
      shape('M' + (ax + nx * width) + ' ' + (ay + ny * width)
        + 'L' + (bx + nx * tip) + ' ' + (by + ny * tip)
        + 'L' + (bx - nx * tip) + ' ' + (by - ny * tip)
        + 'L' + (ax - nx * width) + ' ' + (ay - ny * width) + 'Z', fill, ink, 2.2);
      line('M' + (ax + nx * width * .48) + ' ' + (ay + ny * width * .48)
        + 'L' + (bx + nx * tip * .48) + ' ' + (by + ny * tip * .48), '#c0848e', 1.2);
    };
    legs.forEach(([hx, hy, kx, ky, fx, fy], i) => {
      const far = i < 3;
      const step = (phase / (2 * Math.PI) + (i % 2) * .5) % 1;
      const planted = step < .56;
      const t = planted ? step / .56 : (step - .56) / .44;
      const sweep = planted ? 1 - 2 * t : -Math.cos(Math.PI * t);
      const lift = planted ? 0 : Math.sin(Math.PI * t) * (far ? 9 : 14);
      const toeX = fx + sweep * (far ? 8 : 11);
      const toeY = fy - lift;
      const kneeX = kx + sweep * 4;
      const kneeY = ky - lift * .55;
      armorSegment(hx, hy + stride, kneeX, kneeY, far ? 3.9 : 5.4,
        far ? 2.8 : 3.5, far ? '#684252' : '#a54c58');
      armorSegment(kneeX, kneeY, toeX, toeY - 2, far ? 3.4 : 4.5, 1.5,
        far ? '#493749' : '#694355');
      const claw = toeX + (i === 3 ? -4 : 5);
      shape('M' + (toeX - 2) + ' ' + (toeY - 5) + 'Q' + (claw + 1) + ' ' + (toeY - 5)
        + ' ' + claw + ' ' + (toeY + 2) + 'L' + (toeX - 3) + ' ' + toeY + 'Z',
        '#332431', ink, 1.6);
    });
  }

  function drawReferenceSpitter(ctx: CanvasRenderingContext2D, phase: number) {
    ctx.save();
    ctx.translate(128, 0);
    ctx.scale(-1, 1);

    const shade = (x: number, y: number, x2: number, y2: number, light: string, mid: string, dark: string) => {
      const g = ctx.createLinearGradient(x, y, x2, y2);
      g.addColorStop(0, light);
      g.addColorStop(.58, mid);
      g.addColorStop(1, dark);
      return g;
    };
    const edge = '#211d20';
    const chitin = shade(27, 58, 43, 86, '#eff18c', '#acb953', '#59613f');
    const membrane = shade(64, 19, 84, 57, '#f0f591', '#c7d96b', '#839d45');
    const abdomen = ctx.createRadialGradient(71, 67, 1, 76, 75, 17);
    abdomen.addColorStop(0, '#dbff9b');
    abdomen.addColorStop(.48, '#a3e55f');
    abdomen.addColorStop(.78, '#64a343');
    abdomen.addColorStop(1, '#304b33');

    // Six jointed legs, in two alternating tripods.
    const legs = [[38, 76, 24, 89, 17, 101], [54, 78, 50, 91, 42, 103],
      [79, 73, 94, 70, 105, 91], [46, 79, 43, 91, 34, 107],
      [57, 83, 63, 101, 57, 119], [76, 84, 88, 97, 89, 112]];
    legs.forEach(([x, y, kx, ky, fx, fy], i) => {
      const cycle = phase + i * Math.PI;
      const footX = fx + Math.sin(cycle) * 3;
      const footY = fy - Math.max(0, Math.cos(cycle)) * 3;
      const p = 'M' + x + ' ' + y + ' Q' + (kx + 4) + ' ' + (ky - 6) + ' ' + kx + ' ' + ky
        + ' Q' + (footX + 3) + ' ' + (footY - 6) + ' ' + footX + ' ' + footY;
      line(p, edge, i < 3 ? 6 : 7);
      line(p, i < 3 ? '#777a49' : '#a9aa68', i < 3 ? 2.6 : 3.2);
    });

    shape('M46 64 Q53 52 70 57 L84 75 Q74 94 52 89 L42 77Z', '#454735', edge, 3.5);
    shape('M48 65 Q54 57 65 61 L67 71 Q62 81 50 78Z', chitin, edge, 1.8);
    shape('M65 61 Q76 53 86 61 Q98 70 92 83 Q86 97 73 92 Q61 87 62 73Z', abdomen, edge, 3.2);
    line('M68 64 Q81 56 88 66 M72 85 Q78 90 85 85', '#c8fa94', 1.7);

    // Both wings spring from the thorax, ahead of the abdomen.
    for (let side = 0; side < 2; side++) {
      ctx.save();
      ctx.translate(48, 57);
      ctx.rotate(Math.sin(phase * 2 + side) * .055);
      if (side === 0) {
        shape('M0 0 Q1 -31 38 -51 Q31 -24 0 0Z', membrane, edge, 3.2);
        line('M2 -4 Q11 -22 34 -46 M10 -18 Q9 -26 15 -32 M18 -28 Q27 -29 30 -34', '#718d41', 1.35);
        line('M3 -7 Q11 -32 33 -46', '#f5f5a4', 1.35);
      } else {
        shape('M2 3 Q23 -27 64 -25 Q46 -2 2 3Z', membrane, edge, 3.2);
        line('M5 1 Q26 -14 57 -23 M23 -9 Q30 -8 39 -9 M37 -16 Q40 -20 45 -21', '#718d41', 1.35);
        line('M9 -1 Q29 -22 58 -23', '#f1f5a2', 1.35);
      }
      ctx.restore();
    }

    line('M33 66 Q25 52 19 58 Q14 59 10 67 M44 65 Q41 55 35 54', edge, 4);
    line('M32 64 Q24 54 19 59 L13 64', '#d5d489', 1.8);
    shape('M23 75 Q26 62 38 59 Q50 57 54 69 Q57 77 49 85 L40 89 Q31 88 23 81Z', chitin, edge, 3.2);
    line('M28 72 Q34 61 43 62', '#f6f1a1', 1.7);
    shape('M33 75 Q35 70 40 71 Q43 74 39 78 L34 79Z', '#292d25', edge, 1.1);
    shape('M36 73 L39 73 L39 75 L36 76Z', '#f9f9bf', edge, 0);
    shape('M23 77 Q35 74 41 82 Q41 91 29 94 Q22 90 20 84Z', '#201f23', edge, 2);
    shape('M26 78 Q19 78 18 87 L23 85 L28 82Z', chitin, edge, 1.9);
    shape('M37 82 Q41 89 31 94 L27 94 L32 89 L34 83Z', chitin, edge, 2);
    ctx.restore();
  }

  for (let frame = 0; frame < 6; frame++) {
    ctx.save();
    ctx.translate((frame % 3) * 128, Math.floor(frame / 3) * 128);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const phase = frame * Math.PI / 3;
    const stride = Math.sin(phase) * 1.25;
    if (lime) {
      drawReferenceSpitter(ctx, phase);
      ctx.restore();
      continue;
    }
    drawBeetleTripods(phase, stride);
    ctx.translate(0, stride - 8);
    // Escarabajo en tres cuartos
    const armor = ctx.createLinearGradient(39, 36, 62, 103);
    armor.addColorStop(0, '#ffaaa0');
    armor.addColorStop(.25, '#d85160');
    armor.addColorStop(.62, '#aa2f4d');
    armor.addColorStop(1, '#4e2b43');

    shape('M20 67 Q39 55 84 70 Q106 80 98 95 Q81 108 52 99 Q34 97 20 79Z', '#32283f', ink, 3.4);
    shape('M14 57 Q29 37 54 38 Q81 37 99 60 L94 82 Q79 95 53 91 Q31 86 14 57Z', armor, ink, 4);
    shape('M19 63 Q36 64 49 80 L57 90 Q36 89 27 78Z', '#593b5b', ink, 2);
    line('M35 43 Q31 58 48 79 L54 89 M59 39 Q54 54 68 69 Q75 77 75 89 M78 46 Q77 56 86 66 M21 55 Q47 46 72 57 Q83 62 91 68', '#462439', 2.8);
    line('M19 55 Q25 47 34 45 M39 43 Q47 40 56 42 M62 42 Q76 43 85 51 M52 60 Q60 59 67 62', '#ffb2a4', 1.5);
    shape('M95 73 Q111 76 118 90 Q125 101 118 112 Q117 99 109 95 L99 92Z', armor, ink, 3);
    shape('M69 85 Q68 72 79 65 Q91 61 101 69 Q112 78 109 91 L102 104 Q88 100 77 94Z', armor, ink, 3.5);
    shape('M72 82 Q83 84 90 95 L80 96 Q73 91 72 82Z', '#43374e', ink, 1.8);
    line('M80 69 Q93 65 103 77', '#ec9794', 1.6);
    shape('M99 85 Q102 80 106 82 Q108 86 104 89Z', '#fff0d4', ink, 1.4);
    shape('M87 91 Q79 90 77 99 Q77 108 89 115 Q97 119 106 119 Q95 112 90 104 Q86 99 91 95Z', armor, ink, 3);
    shape('M80 107 Q91 111 106 119 Q98 122 88 117Z', '#43374e', ink, 1.5);
    line('M81 97 Q80 103 87 109 M110 83 Q116 90 118 97', '#f38f92', 1.6);
    ctx.restore();
  }
  return canvas;
}

export function paintAcidProjectile() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const halo = ctx.createRadialGradient(33, 24, 2, 33, 24, 27);
  halo.addColorStop(0, '#b7ff8dd4');
  halo.addColorStop(.57, '#65f85d66');
  halo.addColorStop(1, '#65f85d00');
  ctx.fillStyle = halo;
  ctx.fillRect(4, 0, 56, 53);

  const drop = new Path2D('M32 9 C53 11 55 29 42 39 Q31 47 26 60 Q24 46 17 36 C8 23 17 9 32 9Z');
  const liquid = ctx.createLinearGradient(14, 12, 51, 48);
  liquid.addColorStop(0, '#deff9f');
  liquid.addColorStop(.48, '#8aee60');
  liquid.addColorStop(1, '#3cad4a');
  ctx.fillStyle = liquid;
  ctx.fill(drop);
  ctx.strokeStyle = '#347846';
  ctx.lineWidth = 2.5;
  ctx.stroke(drop);
  ctx.fillStyle = '#efffb9';
  ctx.beginPath();
  ctx.ellipse(27, 19, 8, 4.5, -.32, 0, 2 * Math.PI);
  ctx.fill();
  for (const [x, y, w, h, alpha] of [[29, 66, 6, 10, .91], [39, 85, 4, 7, .72], [26, 102, 3.5, 5, .54], [35, 118, 2.5, 3, .38]]) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#acfd78';
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, .23, 0, 2 * Math.PI);
    ctx.fill();
  }
  return canvas;
}
