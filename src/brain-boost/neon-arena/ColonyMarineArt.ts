const INK = '#251829';
const ORANGE = '#db632e';
const LIT = '#ffab61';
const SHADE = '#914039';
const SUIT = '#554052';

export const COLONY_MARINE_MUZZLE = [114, 51] as const;

/** Paint the existing 4-by-3 animation grid, with a common waist and muzzle pivot. */
export function paintColonyMarineAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const ctx = context;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const shape = (data: string, fill: string | CanvasGradient, width = 2.8, stroke = INK) => {
    const path = new Path2D(data);
    ctx.fillStyle = fill;
    ctx.fill(path);
    if (!width) return;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(path);
  };
  const stroke = (data: string, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(new Path2D(data));
  };
  const armor = ctx.createLinearGradient(0, 16, 28, 78);
  armor.addColorStop(0, LIT);
  armor.addColorStop(.5, ORANGE);
  armor.addColorStop(1, SHADE);
  const rifle = ctx.createLinearGradient(0, 43, 0, 59);
  rifle.addColorStop(0, '#8692a2');
  rifle.addColorStop(.38, '#596074');
  rifle.addColorStop(1, '#343145');

  const boot = (hip: number, foot: number, lift: number, far: boolean) => {
    const knee = (hip + foot) * .5 + 5;
    const heel = 114 - lift;
    const kneeY = 94 - lift * .42;
    shape(`M${hip - 8} 66 L${hip + 6} 67 L${knee + 7} ${kneeY}
      L${foot + 5} ${heel - 10} Q${foot + 17} ${heel - 5} ${foot + 12} ${heel + 1}
      L${foot - 7} ${heel + 2} Q${foot - 13} ${heel - 2} ${foot - 10} ${heel - 9}
      L${knee - 8} ${kneeY} Z`, SUIT, 3.1);
    shape(`M${hip - 7} 75 L${hip + 6} 74 L${knee + 5} ${kneeY - 6}
      L${knee - 2} ${kneeY - 1} L${knee - 8} ${kneeY - 4} Z`, far ? SHADE : ORANGE, 1.9);
    shape(`M${knee - 7} ${kneeY + 2} Q${knee + 1} ${kneeY - 3} ${knee + 5} ${kneeY + 2}
      L${foot + 5} ${heel - 9} L${foot - 8} ${heel - 10} Z`, far ? ORANGE : '#ee7f3d', 2);
    shape(`M${foot - 8} ${heel - 8} Q${foot + 2} ${heel - 12} ${foot + 11} ${heel - 6}
      Q${foot + 17} ${heel - 1} ${foot + 11} ${heel + 1} H${foot - 7} Z`, far ? '#a74d32' : ORANGE, 2.2);
    stroke(`M${knee - 5} ${kneeY + 2} l5 -1 M${foot - 5} ${heel - 6} l7 -1`, far ? '#d7623f' : LIT, 1.5);
  };

  for (let frame = 0; frame < 12; frame++) {
    ctx.save();
    ctx.translate((frame % 4) * 128, Math.floor(frame / 4) * 128);
    if (frame === 11) {
      ctx.translate(61, 84);
      ctx.rotate(-1.38);
      ctx.scale(.83, .83);
      ctx.translate(-64, -63);
    }
    const phase = frame * Math.PI / 4;
    const step = frame < 8 ? Math.sin(phase) : 0;
    const lift = frame < 8 ? Math.cos(phase) * 11 : 0;
    boot(64, 82 - step * 13, Math.max(0, -lift), true);
    boot(46, 30 + step * 15, Math.max(0, lift), false);

    // Backpack, chest and waist are shared by every pose.
    shape('M29 21 Q29 13 44 10 L58 14 L57 39 L44 60 L29 56 L22 47 L23 30Z', SHADE, 3.5);
    shape('M26 31 Q28 20 40 18 L48 20 L46 32 L39 52 L28 50Z', ORANGE);
    stroke('M28 28 Q32 21 39 21', LIT, 2);
    shape('M37 34 Q47 31 62 35 L75 49 L72 63 L65 76 L47 77 L37 69 L32 51Z', SUIT, 3.2);
    shape('M41 36 L58 33 L70 44 L72 53 L62 64 L46 61 L38 54Z', armor);
    shape('M41 64 L64 64 L68 71 L60 77 H45 L38 72Z', '#70384a', 2.2);
    stroke('M46 70 H59', '#ac5e53', 1.6);
    shape('M61 44 Q72 36 81 43 L88 56 L83 62 L72 57Z', SHADE, 2.2);

    // The cream faceplate stays readable at mobile scale.
    shape('M45 15 Q52 8 63 11 Q73 13 78 24 L79 32 L73 43 L63 45 Q53 42 46 34 Q40 25 45 15Z', armor, 3.2);
    stroke('M47 20 Q52 13 61 14 Q68 15 72 20', '#ffc382', 1.9);
    shape('M60 22 Q65 19 72 20 L79 26 L78 35 L71 41 L63 38 L57 32Z', '#ffe5a7', 2.1);
    shape('M60 29 Q66 27 71 31 L71 35 L65 34Z', '#201e2a', 0);
    shape('M74 28 L78 28 L76 33 L73 33Z', '#302332', 0);
    stroke('M64 37 L70 39 L74 35', '#c89a75', 1.1);

    // Hand, receiver, magazine and muzzle share the same horizontal axis.
    shape('M83 52 Q92 48 99 52 L97 59 L85 63 L78 60Z', '#ae5741', 2);
    shape('M55 46 L66 43 H101 L106 47 L111 47 L114 48 V54 L105 55 L101 59 H79 L76 67 H66 L66 59 L57 56Z', rifle, 3);
    shape('M106 47 H113 L115 49 V53 L113 55 H105Z', '#96888a', 1.8);
    stroke('M64 47 H100 M77 51 H96', '#b0afbc', 1.3);
    stroke('M102 46 V56 M71 59 V65', '#2e293d', 1.5);
    shape('M29 34 Q39 28 48 34 L52 43 L47 54 L34 56 L26 48Z', armor, 2.8);
    shape('M33 40 L39 37 L44 41 L44 46 L38 48 L33 46Z', '#91616d', 1.6);
    stroke('M33 38 Q38 33 43 36', '#ffbc78', 1.45);
    shape('M39 51 L50 52 L56 57 L65 54 Q69 54 70 59 L65 64 L52 65 L42 60Z', ORANGE, 2.5);
    stroke('M44 54 L51 57 L58 58', LIT, 1.5);
    ctx.restore();
  }
  return canvas;
}
