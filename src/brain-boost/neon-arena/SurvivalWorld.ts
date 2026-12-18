import { COLONY_MARINE_MUZZLE, paintColonyMarineAtlas } from './ColonyMarineArt';
import reactorCyan from './assets/industrial-rig/reactor-cyan.webp';
import reactorAmber from './assets/industrial-rig/reactor-amber.webp';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BURROW_RADIUS, CONFIG, WEB_RADIUS, type GameSimulation } from './GameSimulation';
import { paintAcidProjectile, paintColonyInsectAtlas } from './ColonyInsectArt';
import { firstBlockTime, WEAPONS } from './SurvivalRules';
import { splitViewports, type Viewport } from './LocalControls';
import { colonyPropFootZ, LEGACY_ARENA, type ArenaDefinition } from './ArenaDefinition';
import { colonyCoverProfile, paintColonyCargo, paintColonyFloor } from './ColonyFloor';
import { COLONY_REACTOR_COLORS, COLONY_SECTORS } from './ColonySectors';
import { ColonyLighting } from './ColonyLighting';
import { ArcadeSpriteAnimator } from './ArcadeSpriteAnimator';
import { buildSpriteAtlas, validateSpriteAtlasManifest, type SpriteAtlasManifest } from './SpriteAtlas';
import { ArcadeGait } from './ArcadeGait';
import marineAtlasUrl from './assets/arcade-atlas/marine-v2.png';
import marineAtlasData from './assets/arcade-atlas/marine-v2.json';
import beetleAtlasUrl from './assets/arcade-atlas/beetle-chitin-v2.png';
import beetleAtlasData from './assets/arcade-atlas/beetle-v1.json';
import acidAtlasUrl from './assets/arcade-atlas/acid-v1.png';
import acidAtlasData from './assets/arcade-atlas/acid-v1.json';
import coolantArt from './assets/industrial-rig/coolant.webp';
import cargoTallArt from './assets/industrial-rig/cargo-tall.webp';
import cargoStrappedArt from './assets/industrial-rig/cargo-strapped.webp';
import colonyReactorArt from './assets/industrial-rig/colony-reactor-illustrated.webp';
import colonyCargoArt from './assets/industrial-rig/colony-cargo-illustrated.webp';

function amberReactorCanvas(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const rgba = pixels.data;
  for (let i = 0; i < rgba.length; i += 4) {
    const green = rgba[i + 1];
    // Preserve the purple casing and the orange warning paint.
    const strength = Math.min(1, Math.max(0, (green - Math.max(rgba[i], rgba[i + 2]) - 8) / 27));
    if (strength === 0 || rgba[i + 3] === 0) continue;
    rgba[i] += (Math.min(255, green * 1.12) - rgba[i]) * strength;
    rgba[i + 1] += (green * .69 - green) * strength;
    rgba[i + 2] += (rgba[i + 2] * .48 - rgba[i + 2]) * strength;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}


const ARCADE_MARINE_URL = '/brain-boost/neon-arena/marine-arcade-pop.glb';

const COLONY_CAMERA = { rise: 39, setback: 34 };
const LEGACY_CAMERA = { rise: 48, setback: 8 };

type MarineSpriteState = keyof typeof marineAtlasData.animations;
type BeetleSpriteState = keyof typeof beetleAtlasData.animations;
type AcidSpriteState = keyof typeof acidAtlasData.animations;
const MARINE_ATLAS_MANIFEST = validateSpriteAtlasManifest(
  marineAtlasData as SpriteAtlasManifest<MarineSpriteState>,
);
const BEETLE_ATLAS_MANIFEST = validateSpriteAtlasManifest(
  beetleAtlasData as SpriteAtlasManifest<BeetleSpriteState>,
);
const ACID_ATLAS_MANIFEST = validateSpriteAtlasManifest(
  acidAtlasData as SpriteAtlasManifest<AcidSpriteState>,
);

type MarineArmor = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
type MarineView = {
  body: THREE.Group; gun: THREE.Group; boots: THREE.Mesh[]; suit: THREE.MeshStandardMaterial;
  armor?: MarineArmor; legs?: MarineArmor[]; visor?: THREE.Mesh; muzzle?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  torch: THREE.PointLight; flash: THREE.PointLight; shock: THREE.Mesh;
};
type AnimatedArt = {
  sprite: THREE.Sprite; material: THREE.SpriteMaterial; frame: number;
  x: number; z: number; gait: ArcadeGait; aspect?: number;
  marineAnimator?: ArcadeSpriteAnimator<MarineSpriteState>;
  beetleAnimator?: ArcadeSpriteAnimator<BeetleSpriteState>;
  acidAnimator?: ArcadeSpriteAnimator<AcidSpriteState>;
  wings?: THREE.InstancedMesh;
};
type MarineArt = AnimatedArt & { torso: THREE.Sprite };
type PropArt = AnimatedArt & { kind: 'reactor' | 'coolant' | 'freight'; alternate?: THREE.Texture; primary: THREE.Texture };
const MARINE_ART_HEIGHT = 2.62;
const MARINE_FEET = .10;
const MARINE_WAIST = .43;
// Muzzle pixel of each 128×128 cell, measured from the top left in the unmirrored atlas.
const MARINE_MUZZLES = [[112, 44], [111, 47], [111, 47], [112, 45],
  [112, 45], [112, 47], [112, 47], [112, 45], [112, 47], [100, 39], [96, 31], [115, 106]] as const;
const BEETLE_CONTACT = [11, 12, 12, 13, 10, 11];
const ACID_CONTACT = [19, 19, 19, 25, 26, 25];
const BEETLE_SHADOW_PROFILE = [1, .96, .9, .94, .98, .93];
const ACID_SHADOW_PROFILE = [1, .95, .89, .93, .97, .88];

/** Leaf-shaped wing with an inked outline and veins over a green membrane. */
function spitterWingGeometry() {
  const contour = [[0, 0], [-.27, -.24], [-.33, -.61], [-.18, -.9], [0, -1], [.18, -.9], [.33, -.61], [.27, -.24]];
  const positions: number[] = [], colors: number[] = [], faces: number[] = [];
  const ink = new THREE.Color(0x22282a);
  const membrane = new THREE.Color(0x96b854);
  const vein = new THREE.Color(0x526734);
  const surface = (z: number) => .028 - z * .48;
  for (const [x, z] of contour) {
    positions.push(x, -z * .48, z);
    colors.push(ink.r, ink.g, ink.b);
  }
  for (const [x, z] of contour) {
    const innerZ = -.48 + (z + .48) * .87;
    positions.push(x * .8, surface(innerZ), innerZ);
    colors.push(membrane.r, membrane.g, membrane.b);
  }
  positions.push(0, surface(-.47), -.47);
  colors.push(membrane.r * .9, membrane.g * .9, membrane.b * .9);
  for (let i = 0; i < contour.length; i++) {
    const j = (i + 1) % contour.length, inner = i + contour.length, nextInner = j + contour.length;
    faces.push(i, j, inner, j, nextInner, inner, inner, nextInner, 2 * contour.length);
  }
  const addVein = (x0: number, z0: number, x1: number, z1: number, width: number) => {
    const start = positions.length / 3;
    const length = Math.hypot(x1 - x0, z1 - z0);
    const dx = (z1 - z0) * width / length, dz = (x0 - x1) * width / length;
    for (const [x, z] of [[x0 + dx, z0 + dz], [x0 - dx, z0 - dz], [x1 - dx, z1 - dz], [x1 + dx, z1 + dz]]) {
      positions.push(x, surface(z) + .012, z);
      colors.push(vein.r, vein.g, vein.b);
    }
    faces.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  addVein(0, -.13, 0, -.88, .018);
  for (const side of [-1, 1]) {
    addVein(0, -.28, side * .20, -.51, .014);
    addVein(0, -.5, side * .17, -.7, .013);
  }
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  wing.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  wing.setIndex(faces);
  return wing;
}

/** Five detached bars communicate a locked attack lane without implying area damage. */
function directionalWarningGeometry() {
  const pieces = Array.from({ length: 5 }, (_, index) => {
    const depth = .09 + index * .012;
    const piece = new THREE.BoxGeometry(1, .018, depth);
    piece.translate(0, 0, .16 + index * .18);
    return piece;
  });
  const warning = mergeGeometries(pieces);
  pieces.forEach(piece => piece.dispose());
  return warning;
}

/** The only expanding area ring represents the marine's real Shockwave radius. */
function segmentedShockGeometry() {
  const pieces = Array.from({ length: 12 }, (_, index) => {
    const arc = new THREE.TorusGeometry(1, .045, 4, 5, Math.PI / 9);
    arc.rotateZ(index * Math.PI / 6);
    return arc;
  });
  const ring = mergeGeometries(pieces);
  pieces.forEach(piece => piece.dispose());
  return ring;
}

/** Baked once from the existing hand-drawn textures. Preserve ink and alpha. */
function copperCarapaceTexture(source: THREE.Texture) {
  const image = source.image as HTMLImageElement;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const rgba = pixels.data;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) continue;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    if (r > 68 && r - Math.max(g, b) > 22) {
      const shell = (r - Math.max(g, b)) * .58;
      rgba[i + 1] = g + shell;
      rgba[i + 2] = Math.min(b, g + shell * .27);
    }

  }
  ctx.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = source.minFilter;
  texture.magFilter = source.magFilter;
  texture.generateMipmaps = source.generateMipmaps;
  return texture;
}

function floorRing(inner: number, outer: number, segments: number) {
  const pieces = Array.from({ length: segments }, (_, index) =>
    new THREE.RingGeometry(inner, outer, 5, 1, index * 2 * Math.PI / segments, 2 * Math.PI / segments * .69));
  const ring = mergeGeometries(pieces).rotateX(-Math.PI / 2);
  pieces.forEach(piece => piece.dispose());
  return ring;
}

function burrowRingGeometry() {
  const outer = floorRing(.95, 1, 14);
  const inner = floorRing(.87, .90, 10).rotateY(Math.PI / 12);
  const geometry = mergeGeometries([outer, inner])!;
  outer.dispose();
  inner.dispose();
  return geometry;
}

function warningIconGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -.44, -.4, 0, .26, .4, 0, .26,
    -.047, .004, -.20, -.033, .004, .035, .033, .004, .035,
    -.047, .004, -.20, .033, .004, .035, .047, .004, -.20,
    -.031, .004, .1, -.031, .004, .163, .031, .004, .163,
    -.031, .004, .1, .031, .004, .163, .031, .004, .1,
  ], 3));
  const panel = new THREE.Color(0xff6256), ink = new THREE.Color(0x4f2133);
  const colors = Array.from({ length: 15 }, (_, vertex) => (vertex < 3 ? panel : ink).toArray()).flat();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/** Camera-facing burst. The white center stays on the barrel, with orange rays extending forwards. */
function muzzleFlashGeometry() {
  const outline = [[-.03, 0], [.09, -.19], [.48, -.38], [.31, -.16], [.76, -.23],
    [.51, -.067], [1.7, 0], [.51, .067], [.76, .23], [.31, .16], [.48, .38], [.09, .19]];
  const positions: number[] = [], colors: number[] = [];
  const hot = new THREE.Color(0xffffec), edge = new THREE.Color(0xffcc73);
  for (let i = 0; i < outline.length; i++) {
    positions.push(.08, 0, 0, ...outline[i], 0, ...outline[(i + 1) % outline.length], 0);
    colors.push(hot.r, hot.g, hot.b, edge.r, edge.g, edge.b, edge.r, edge.g, edge.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/** All world geometry is shared or instanced; combat is read-only here. */
export class SurvivalWorld {
  private colonyLighting?: ColonyLighting;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-22, 22, 22, -22, .1, 130);
  readonly cameras = [this.camera, this.camera.clone()];
  viewports: Viewport[] = [{ x: 0, y: 0, width: 1, height: 1 }];
  private geometries = new Set<THREE.BufferGeometry>(); private materials = new Set<THREE.Material>(); private textures = new Set<THREE.Texture>();
  private dummy = new THREE.Object3D(); private color = new THREE.Color(); private marine = new THREE.Group();
  private floorMaterial!: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; private mapPhase = -1;
  private sectorLamps?: THREE.InstancedMesh;
  private reactorCore?: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private landmarkLights: THREE.PointLight[] = [];
  private disposed = false;
  private industrialArtReady = false;
  private marineArt: MarineArt[] = [];
  private paintedMarine = false;
  private paintedSpitter = false;
  private readonly marineAimRoll = [0, 0];
  private readonly barrelAngles = [0, 0];
  private readonly barrelPoints = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly shotOrigins = new Map<number, { x: number; y: number; z: number; dx: number; dz: number }>();
  private marineLayers!: { lower: THREE.Texture[][]; upper: THREE.Texture[][] };
  private readonly enemyArt = new Map<number, AnimatedArt>();
  private freeEnemyArt: AnimatedArt[] = [];
  private readonly visibleEnemyIds = new Set<number>();
  private propArt: PropArt[] = [];
  private marineAtlas!: ReturnType<typeof buildSpriteAtlas<MarineSpriteState>>;
  private burrowerAtlas!: ReturnType<typeof buildSpriteAtlas<BeetleSpriteState>>;
  private beetleAtlas!: ReturnType<typeof buildSpriteAtlas<BeetleSpriteState>>;
  private acidAtlas!: ReturnType<typeof buildSpriteAtlas<AcidSpriteState>>;
  private readonly cameraOffset: typeof COLONY_CAMERA;
  readonly groundProjection: number;
  private gun = new THREE.Group(); private boots: THREE.Mesh[] = []; private suit!: THREE.MeshStandardMaterial;
  private body!: THREE.InstancedMesh; private heads!: THREE.InstancedMesh; private legs!: THREE.InstancedMesh; private plates!: THREE.InstancedMesh;
  private bossParts!: THREE.InstancedMesh;
  private spitterWings?: THREE.InstancedMesh;
  private sortedWingMaterial?: THREE.MeshBasicMaterial;
  private shellSeams?: THREE.InstancedMesh;
  private thoraxes!: THREE.InstancedMesh; private feelers!: THREE.InstancedMesh; private eyes!: THREE.InstancedMesh; private elytra!: THREE.InstancedMesh; private cores!: THREE.InstancedMesh; private fangs!: THREE.InstancedMesh; private spines!: THREE.InstancedMesh; private sacs!: THREE.InstancedMesh; private reticles!: THREE.InstancedMesh; private fragments!: THREE.InstancedMesh;
  private items!: THREE.InstancedMesh; private crosses!: THREE.InstancedMesh; private supplyRings?: THREE.InstancedMesh; private dropMedkits!: THREE.InstancedMesh; private dropArmor!: THREE.InstancedMesh; private dropAmmo!: THREE.InstancedMesh; private dropGrenades!: THREE.InstancedMesh; private bullets!: THREE.InstancedMesh; private acidDrops?: THREE.InstancedMesh; private insectPaths!: THREE.InstancedMesh; private insectMarkers!: THREE.InstancedMesh; private warnings!: THREE.InstancedMesh; private impactSparks!: THREE.InstancedMesh;
  private marineRings?: THREE.InstancedMesh;
  private burrowWarning?: { ring: THREE.InstancedMesh; field: THREE.InstancedMesh; icon: THREE.InstancedMesh };
  private stains!: THREE.InstancedMesh; private enemyShadows!: THREE.InstancedMesh; private blasts!: THREE.InstancedMesh; private trails!: THREE.LineSegments; private flamePuffs!: THREE.InstancedMesh; private shock!: THREE.Mesh;
  private torch = new THREE.PointLight(0xbde9cf, 12, 14, 1.8); private flash = new THREE.PointLight(0xff9c35, 0, 9, 2);
  private lastTime = 0; private steam!: THREE.Points; private contact!: THREE.InstancedMesh;
  private contamination!: THREE.InstancedMesh; private roots!: THREE.InstancedMesh; private eggs!: THREE.InstancedMesh;
  private frames = Array.from({ length: 2 }, () => ({ width: 44, height: 44, follow: new THREE.Vector2(), gait: new ArcadeGait() }));
  private marineViews: MarineView[] = [];
  private corpses: { x: number; z: number; born: number; id: number }[] = []; private lastEvent = 0;
  private remains = true; private followTarget = new THREE.Vector2();
  private up = new THREE.Vector3(0, 1, 0); private legAxis = new THREE.Vector3();
  constructor(private reduced: boolean, private arena: ArenaDefinition = LEGACY_ARENA, invalidate?: () => void) {
    this.cameraOffset = arena.id === 'colony' ? COLONY_CAMERA : LEGACY_CAMERA;
    this.groundProjection = this.cameraOffset.rise / Math.hypot(this.cameraOffset.rise, this.cameraOffset.setback);
    this.build();
    if (arena.id === 'colony') {
      void this.loadMarineArmor(invalidate);
      void this.loadIndustrialArtRig(invalidate);
    }
  }
  private async loadIndustrialArtRig(invalidate?: () => void) {
    const loader = new THREE.TextureLoader();
    const urls = [
      marineAtlasUrl, beetleAtlasUrl, acidAtlasUrl,
      coolantArt, cargoTallArt, cargoStrappedArt, reactorCyan, reactorAmber,
    ];
    try {
      const [loaded, illustratedReactor, illustratedCargo] = await Promise.all([
        Promise.all(urls.map(url => loader.loadAsync(url))),
        loader.loadAsync(colonyReactorArt).catch(() => null),
        loader.loadAsync(colonyCargoArt).catch(() => null),
      ]);
      const textures = [...loaded, illustratedReactor, illustratedCargo];
      if (this.disposed) {
        textures.forEach(texture => { if (texture) this.releaseTexture(texture); });
        return;
      }
      textures.forEach((texture, index) => {
        if (!texture) return;
        texture.colorSpace = THREE.SRGBColorSpace;
        const actorArt = index < 3;
        texture.minFilter = actorArt ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter;
        texture.magFilter = actorArt ? THREE.NearestFilter : THREE.LinearFilter;
        texture.generateMipmaps = !actorArt;
        texture.needsUpdate = true;
        this.textures.add(texture);
      });
      const paintedMarine = paintColonyMarineAtlas();
      this.paintedMarine = paintedMarine !== null;
      const marinePaint = paintedMarine ? new THREE.CanvasTexture(paintedMarine) : loaded[0];
      this.textures.add(marinePaint);
      const marineAtlas = buildSpriteAtlas(marinePaint, MARINE_ATLAS_MANIFEST, THREE.LinearFilter);
      const paintedBeetle = paintColonyInsectAtlas('beetle');
      const paintedSpitter = paintColonyInsectAtlas('spitter');
      this.paintedSpitter = paintedSpitter !== null;
      const beetlePaint = paintedBeetle ? new THREE.CanvasTexture(paintedBeetle) : loaded[1];
      const spitterPaint = paintedSpitter ? new THREE.CanvasTexture(paintedSpitter) : loaded[2];
      this.textures.add(beetlePaint);
      this.textures.add(spitterPaint);
      const beetleAtlas = buildSpriteAtlas(beetlePaint, BEETLE_ATLAS_MANIFEST, THREE.LinearFilter);
      const acidAtlas = buildSpriteAtlas(spitterPaint, ACID_ATLAS_MANIFEST, THREE.LinearFilter);
      const burrowerPaint = copperCarapaceTexture(loaded[1]);
      const canvasTexture = (canvas: HTMLCanvasElement) => {
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        this.textures.add(texture);
        return texture;
      };
      const greenReactor = illustratedReactor ?? loaded[6];
      const amberArt = illustratedReactor ? amberReactorCanvas(illustratedReactor.image) : null;
      const amberReactor = amberArt ? canvasTexture(amberArt) : loaded[7];
      this.textures.add(burrowerPaint);
      this.burrowerAtlas = buildSpriteAtlas(burrowerPaint, BEETLE_ATLAS_MANIFEST, THREE.LinearFilter);
      this.marineAtlas = marineAtlas;
      this.beetleAtlas = beetleAtlas;
      this.acidAtlas = acidAtlas;
      for (const atlas of [marineAtlas, beetleAtlas, acidAtlas, this.burrowerAtlas]) {
        for (const texture of [...atlas.frames, ...atlas.mirroredFrames]) this.textures.add(texture);
      }
      const make = (texture: THREE.Texture, order: number, anchor = { x: .5, y: 0 }, aspect?: number): AnimatedArt => {
        const material = this.mat(new THREE.SpriteMaterial({
          map: texture, color: 0xffffff, transparent: true, alphaTest: .035,
          depthTest: true, depthWrite: false, toneMapped: false,
        }));
        const sprite = new THREE.Sprite(material);
        sprite.visible = false;
        // The authored anchor is the exact point where feet or legs touch the
        // deck. Transparent padding may extend below it without sinking art.
        sprite.center.set(anchor.x, anchor.y);
        sprite.renderOrder = order;
        this.scene.add(sprite);
        return { sprite, material, frame: -1, x: 0, z: 0, gait: new ArcadeGait(), aspect } satisfies AnimatedArt;
      };
      const crop = (frame: THREE.Texture, bottom: number, top: number) => {
        const layer = frame.clone();
        layer.offset.y += bottom * layer.repeat.y;
        layer.repeat.y *= top - bottom;
        layer.needsUpdate = true;
        this.textures.add(layer);
        return layer;
      };
      const sides = [marineAtlas.frames, marineAtlas.mirroredFrames];
      this.marineLayers = {
        lower: sides.map(frames => frames.map(frame => crop(frame, 0, MARINE_WAIST + .025))),
        upper: sides.map(frames => frames.map(frame => crop(frame, MARINE_WAIST, 1))),
      };
      const flashGeometry = this.geo(muzzleFlashGeometry());
      this.marineArt = this.marineViews.map((view, index) => {
        const art = make(marineAtlas.frames[0], 9 + index, { x: .5, y: MARINE_FEET }, marineAtlas.aspect);
        const torso = make(marineAtlas.frames[0], 10 + index).sprite;
        if (view.muzzle) {
          this.scene.add(view.muzzle);
          view.muzzle.geometry = flashGeometry;
          view.muzzle.material.transparent = true;
          view.muzzle.material.depthWrite = false;
          view.muzzle.material.vertexColors = true;
          view.muzzle.material.side = THREE.DoubleSide;
          view.muzzle.material.blending = THREE.AdditiveBlending;
          view.muzzle.material.needsUpdate = true;
        }
        art.marineAnimator = new ArcadeSpriteAnimator<MarineSpriteState>(MARINE_ATLAS_MANIFEST, 'idle');
        return { ...art, torso };
      });
      this.freeEnemyArt = Array.from({ length: CONFIG.maxEnemies }, (_, index) => {
        const art = make(beetleAtlas.frames[index % beetleAtlas.frames.length], 7,
          BEETLE_ATLAS_MANIFEST.anchor, beetleAtlas.aspect);
        art.beetleAnimator = new ArcadeSpriteAnimator<BeetleSpriteState>(BEETLE_ATLAS_MANIFEST, 'crawl');
        art.acidAnimator = new ArcadeSpriteAnimator<AcidSpriteState>(ACID_ATLAS_MANIFEST, 'crawl');
        return art;
      });
      const cargoBays = [false, true].map(stacked => {
        if (illustratedCargo) {
          if (stacked) return illustratedCargo;
          const mirrored = illustratedCargo.clone();
          mirrored.repeat.x = -1;
          mirrored.offset.x = 1;
          mirrored.needsUpdate = true;
          this.textures.add(mirrored);
          return mirrored;
        }
        const canvas = document.createElement('canvas');
        paintColonyCargo(canvas, stacked);
        return canvasTexture(canvas);
      });
      const propTextures = { reactor: greenReactor, coolant: loaded[3], freight: loaded[4] };
      this.propArt = this.arena.obstacles.map((obstacle, index) => {
        const kind = obstacle.kind ?? 'freight';
        const strapped = kind === 'freight' && index % 2 === 1;
        const placement = colonyCoverProfile(kind, index);
        const texture = kind === 'freight' && !strapped ? cargoBays[index === 4 ? 1 : 0]
          : strapped ? loaded[5] : propTextures[kind];
        const hasIllustratedArt = kind === 'reactor' ? !!illustratedReactor
          : kind === 'freight' && !strapped && !!illustratedCargo;
        const art = make(texture, 4, { x: .5, y: hasIllustratedArt ? .022 : placement.sole },
          kind === 'reactor' ? (texture.image.width / texture.image.height) * (hasIllustratedArt ? 1.1 : 1.16) : undefined) as PropArt;
        art.kind = kind;
        const footZ = colonyPropFootZ(obstacle);
        art.primary = texture;
        art.alternate = kind === 'reactor' ? amberReactor : undefined;
        art.x = obstacle.x; art.z = obstacle.z;
        art.sprite.position.set(art.x, placement.lift + .024, footZ);
        art.sprite.renderOrder = this.spriteDepth(footZ);
        const height = hasIllustratedArt
          ? placement.height * (kind === 'reactor' ? 1.17 : index === 4 ? 1.16 : 1)
          : placement.height;
        this.sizeArt(art, texture, height);
        return art;
      });
      // The procedural meshes remain a reliable loading fallback, then hand
      // rendering over to the authored animated art once every texture exists.
      this.scene.traverse(node => { if (node.name === 'colony-cover' || node.name.startsWith('colony-')) node.visible = false; });
      if (this.reactorCore) this.reactorCore.visible = false;
      this.industrialArtReady = true;
      invalidate?.();
    } catch (error) {
      console.warn('[Neon Arena] No se pudo cargar el rig industrial animado.', error);
    }
  }
  private sizeArt(art: AnimatedArt, texture: THREE.Texture, height: number) {
    const image = texture.image as { width?: number; height?: number };
    const aspect = art.aspect ?? (image.width ?? 1) / Math.max(1, image.height ?? 1);
    art.sprite.scale.set(height * aspect, height, 1);
  }
  private spriteDepth(z: number, bias = 0) {
    return 1000 + Math.round((z + this.arena.halfExtent + 2) * 32) + bias;
  }
  private setArtFrame(art: AnimatedArt, frames: readonly THREE.Texture[], frame: number, height: number) {
    const texture = frames[frame];
    if (art.material.map !== texture) art.material.map = texture;
    art.frame = frame;
    this.sizeArt(art, texture, height);
  }
  private async loadMarineArmor(invalidate?: () => void) {
    try {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      if (this.disposed) return;
      const { scene } = await new GLTFLoader().loadAsync(ARCADE_MARINE_URL);
      const resources = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
      scene.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        resources.add(node.geometry);
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
          resources.add(material);
          if (material.map instanceof THREE.Texture) resources.add(material.map);
        }
      });
      const parts = ['MarineArmor', 'MarineLeg0', 'MarineLeg1', 'MarineRifle'].map(name => scene.getObjectByName(name));
      const isPaintedPart = (part: THREE.Object3D | undefined): part is MarineArmor =>
        part instanceof THREE.Mesh && part.material instanceof THREE.MeshBasicMaterial;
      if (this.disposed || !parts.every(isPaintedPart)) {
        resources.forEach(resource => {
          if (resource instanceof THREE.Texture) this.releaseTexture(resource);
          else resource.dispose();
        });
        return;
      }
      resources.forEach(resource => {
        if (resource instanceof THREE.Texture) this.textures.add(resource);
        else if (resource instanceof THREE.Material) this.materials.add(resource);
        else this.geometries.add(resource);
      });
      const visorGeometry = this.geo(new THREE.BoxGeometry(1, 1, 1));
      const helmetGeometry = this.geo(new THREE.SphereGeometry(1, 12, 8));
      const visorPaint = this.mat(new THREE.MeshBasicMaterial({ color: 0x7ff5ff, toneMapped: false }));
      this.marineViews.forEach((view, player) => {
        const paint = this.mat(parts[0].material.clone());
        paint.toneMapped = false;
        const armorPaint = this.mat(new THREE.MeshBasicMaterial({ color: player ? 0xdca064 : 0xf47b2a, toneMapped: false }));
        const shadowPaint = this.mat(new THREE.MeshBasicMaterial({ color: 0x352b3d, toneMapped: false }));
        const trimPaint = this.mat(new THREE.MeshBasicMaterial({ color: player ? 0xffd39b : 0xffb45e, toneMapped: false }));
        const [armor, leftLeg, rightLeg, rifle] = parts.map(part => {
          const model = part.clone();
          model.material = paint;
          return model;
        });
        view.body.getObjectByName('fallback-armor')!.visible = false;
        for (const boot of view.boots) boot.visible = false;
        for (const piece of view.gun.children) if (piece !== view.muzzle) piece.visible = false;
        view.body.add(armor, leftLeg, rightLeg);
        view.gun.add(rifle);
        view.armor = armor;
        view.legs = [leftLeg, rightLeg];
        // The painted GLB remains the authored base. These low-cost volumes split
        // helmet, shoulders, chest and backpack into a readable firing silhouette.
        this.mesh(helmetGeometry, armorPaint, armor, 0, 1.58, .29, .3, .22, .27);
        this.mesh(visorGeometry, shadowPaint, armor, 0, 1.54, -.18, .29, .2, .1);
        for (const side of [-1, 1]) {
          this.mesh(helmetGeometry, armorPaint, armor, side * .43, 1.08, .09, .18, .13, .2);
        }
        this.mesh(visorGeometry, armorPaint, armor, 0, 1.05, .19, .31, .29, .11);
        this.mesh(visorGeometry, trimPaint, armor, 0, 1.09, .34, .23, .16, .035);
        this.mesh(visorGeometry, shadowPaint, armor, 0, 1.07, -.27, .25, .3, .11);
        view.visor = this.mesh(visorGeometry, visorPaint, armor, 0, 1.76, .45, .31, .105, .055);
        this.mesh(visorGeometry, shadowPaint, view.gun, .13, 1.28, .8, .19, .16, .67);
        this.mesh(visorGeometry, trimPaint, view.gun, .13, 1.31, 1.31, .14, .1, .35);
        view.muzzle?.position.set(.13, 1.28, 1.55);
      });
      invalidate?.();
    } catch {
      // Keep the procedural marine playable if the asset cannot be loaded.
    }
  }
  private releaseTexture(texture: THREE.Texture) {
    const image = texture.source.data;
    if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close();
    texture.dispose();
  }
  private geo<T extends THREE.BufferGeometry>(g: T) { this.geometries.add(g); return g; }
  private mat<T extends THREE.Material>(m: T) { this.materials.add(m); return m; }
  private standard(color: number, emissive = 0, intensity = 0) { return this.mat(new THREE.MeshStandardMaterial({ color, roughness: .8, metalness: .12, emissive, emissiveIntensity: intensity })); }
  private mesh<M extends THREE.Material>(g: THREE.BufferGeometry, m: M, parent: THREE.Object3D, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); parent.add(mesh); return mesh;
  }
  private pool<M extends THREE.Material>(g: THREE.BufferGeometry, m: M, count: number) { const pool = new THREE.InstancedMesh(g, m, count); pool.instanceMatrix.setUsage(THREE.DynamicDrawUsage); pool.frustumCulled = false; pool.count = 0; this.scene.add(pool); return pool; }
  private instance(pool: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, angle = 0, tilt = 0) {
    this.dummy.position.set(x, y, z); this.dummy.rotation.set(tilt, angle, 0); this.dummy.scale.set(sx, sy, sz); this.dummy.updateMatrix(); pool.setMatrixAt(i, this.dummy.matrix);
  }
  private colonyLegSegment(index: number, x: number, z: number, cos: number, sin: number,
    lx: number, y: number, lz: number, dx: number, dy: number, dz: number, width: number) {
    this.dummy.position.set(x + cos * lx + sin * lz, y, z - sin * lx + cos * lz);
    this.legAxis.set(cos * dx + sin * dz, dy, cos * dz - sin * dx);
    this.dummy.scale.set(width, this.legAxis.length(), width);
    this.dummy.quaternion.setFromUnitVectors(this.up, this.legAxis.normalize());
    this.dummy.updateMatrix();
    this.legs.setMatrixAt(index, this.dummy.matrix);
  }
  private groundTextures() {
    const size = 512, canvas = document.createElement('canvas'); canvas.width = canvas.height = size; const ctx = canvas.getContext('2d')!;
    let seed = 8192; const random = () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return (seed >>> 0) / 4294967296; };
    ctx.fillStyle = '#273338'; ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
      const x = col * 128, y = row * 128, shade = 34 + Math.floor(random() * 9);
      ctx.fillStyle = `rgb(${shade},${shade + 10},${shade + 13})`; ctx.fillRect(x + 3, y + 3, 122, 122);
      ctx.strokeStyle = '#142025'; ctx.lineWidth = 3; ctx.strokeRect(x + 2, y + 2, 124, 124);
      ctx.strokeStyle = '#4a595b'; ctx.lineWidth = 1; ctx.strokeRect(x + 5, y + 5, 118, 118);
      for (const dx of [11, 117]) for (const dy of [11, 117]) { ctx.fillStyle = '#10191d'; ctx.beginPath(); ctx.arc(x + dx, y + dy, 2, 0, 7); ctx.fill(); ctx.fillStyle = '#67716c'; ctx.fillRect(x + dx, y + dy - 1, 1, 1); }
      if ((row + col) % 3 === 0) { ctx.fillStyle = '#5c5938'; ctx.fillRect(x + 18, y + 17, 35, 3); ctx.fillStyle = '#171e20'; for (let i = 0; i < 7; i++) ctx.fillRect(x + 20 + i * 5, y + 17, 2, 3); }
    }
    for (let i = 0; i < 22000; i++) { const v = Math.floor(random() * 40); ctx.fillStyle = `rgba(${65 + v},${61 + v},${50 + v},.09)`; ctx.fillRect(random() * size, random() * size, 1, 1 + random() * 3); }
    ctx.strokeStyle = '#69634b33'; ctx.lineWidth = .5;
    for (let i = 0; i < 180; i++) { const x = random() * size, y = random() * size; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + random() * 24, y + random() * 8); ctx.stroke(); }
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const normals = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4, seamX = x % 128, seamY = y % 128;
      normals[i] = seamX < 4 ? 90 : seamX > 123 ? 165 : 127 + Math.floor(random() * 4);
      normals[i + 1] = seamY < 4 ? 90 : seamY > 123 ? 165 : 127 + Math.floor(random() * 4); normals[i + 2] = 248; normals[i + 3] = 255;
      rough[i] = rough[i + 1] = rough[i + 2] = seamX < 6 || seamY < 6 ? 235 : 155 + Math.floor(random() * 50); rough[i + 3] = 255;
    }
    const normalMap = new THREE.DataTexture(normals, size, size), roughnessMap = new THREE.DataTexture(rough, size, size);
    for (const texture of [map, normalMap, roughnessMap]) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(7, 7); texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true; this.textures.add(texture); }
    return { map, normalMap, roughnessMap };
  }
  private softShadowTexture() {
    const size = 128, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,.94)');
    gradient.addColorStop(.42, 'rgba(255,255,255,.72)');
    gradient.addColorStop(.74, 'rgba(255,255,255,.22)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    this.textures.add(texture);
    return texture;
  }
  private organicSplatTexture() {
    const size = 128, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    const lobes = [
      [64, 65, 30, 22], [39, 62, 18, 13], [84, 50, 20, 15], [83, 76, 17, 12],
      [52, 43, 14, 10], [28, 85, 8, 6], [103, 88, 6, 5], [99, 35, 4, 4],
    ] as const;
    for (const [x, y, rx, ry] of lobes) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (x + y) * .013, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = .24;
    for (const [x, y, radius] of [[57, 59, 7], [72, 72, 5], [44, 69, 3]] as const) {
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    this.textures.add(texture);
    return texture;
  }
  private colonyFloor() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2048;
    paintColonyFloor(canvas.getContext('2d')!, this.arena, canvas.width);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const detailSize = 512;
    const normals = new Uint8Array(detailSize * detailSize * 4);
    const roughness = new Uint8Array(detailSize * detailSize * 4);
    let seed = 0x4f524758;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let y = 0; y < detailSize; y++) for (let x = 0; x < detailSize; x++) {
      const offset = (y * detailSize + x) * 4;
      const grit = Math.floor(random() * 34);
      const brushed = Math.sin(y * .9) * 5;
      normals[offset] = 128 + (grit - 17) * .5;
      normals[offset + 1] = 128 + brushed;
      normals[offset + 2] = 255;
      normals[offset + 3] = 255;
      const value = 165 + grit + brushed;
      roughness[offset] = roughness[offset + 1] = roughness[offset + 2] = value;
      roughness[offset + 3] = 255;
    }
    const normalMap = new THREE.DataTexture(normals, detailSize, detailSize);
    const roughnessMap = new THREE.DataTexture(roughness, detailSize, detailSize);
    for (const detail of [normalMap, roughnessMap]) {
      detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
      detail.repeat.set(7, 7);
      detail.minFilter = THREE.LinearMipmapLinearFilter;
      detail.magFilter = THREE.LinearFilter;
      detail.generateMipmaps = true;
      detail.needsUpdate = true;
    }
    this.textures.add(map).add(normalMap).add(roughnessMap);
    return this.mat(new THREE.MeshStandardMaterial({
      map, normalMap, roughnessMap, normalScale: new THREE.Vector2(.14, .14),
      color: 0xe9e5f1, roughness: .87, metalness: .09,
      emissiveMap: map, emissive: 0xe9ddef, emissiveIntensity: .58,
    }));
  }
  private buildColonyCover(box: THREE.BoxGeometry, coil: THREE.TorusGeometry, dark: THREE.Material) {
    const copper = this.standard(0xc47a45), violet = this.standard(0x5c506e), steel = this.standard(0x555b69);
    const cargo = this.standard(0x4b4859), cargoTop = this.standard(0x696276);
    const glassFrame = this.standard(0x333244);
    const tube = this.geo(new THREE.CylinderGeometry(1, 1, 1, 12));
    const casing = this.geo(new THREE.CylinderGeometry(.88, 1, 1, 8));
    // Stretch an octagonal prism into a square plate with clipped corners.
    const octagon = new THREE.CylinderGeometry(1, 1, 1, 8).rotateY(Math.PI / 8);
    const plate = this.geo(octagon.toNonIndexed());
    octagon.dispose();
    const platePositions = plate.getAttribute('position');
    const clipped = (value: number) => Math.abs(value) > .7 ? Math.sign(value) * .5 : value / Math.sin(Math.PI / 8) * .34;
    for (let i = 0; i < platePositions.count; i++) {
      platePositions.setXYZ(i, clipped(platePositions.getX(i)), platePositions.getY(i), clipped(platePositions.getZ(i)));
    }
    plate.computeVertexNormals();

    // Bake highlights into the energy cylinders so low graphics get the same readable core.
    const chamber = this.geo(new THREE.CylinderGeometry(1, 1, 1, 24, 12));
    const positions = chamber.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const height = positions.getY(i) + .5, angle = Math.atan2(positions.getZ(i), positions.getX(i));
      const band = .5 + .5 * Math.sin(height * 26 + Math.sin(angle * 5 + height * 9) * 2.3);
      const cells = .5 + .5 * Math.sin(angle * 13 - height * 21) * Math.cos(angle * 17 + height * 45);
      const reflection = Math.pow(Math.max(0, Math.cos(angle - .9)), 8);
      const intensity = .31 + .25 * band + .16 * cells + .28 * reflection;
      colors.set([intensity, intensity, intensity], i * 3);
    }
    chamber.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const light = (color: THREE.ColorRepresentation, vertexColors = false) => this.mat(new THREE.MeshBasicMaterial({ color, vertexColors, toneMapped: false }));
    const coolant = light(0x68ffe9, true), orchid = light(0xb49ac8), gold = light(0xffb662);
    const scenery = new Map<THREE.Material, THREE.Mesh[]>();
    for (const { x, z, radius: r, kind } of this.arena.obstacles) {
      const machine = new THREE.Group();
      machine.name = `colony-${kind}`;
      machine.position.set(x, 0, z);
      this.scene.add(machine);
      if (kind === 'reactor') {
        machine.scale.y = 1.52;
        this.mesh(casing, dark, machine, 0, .16, 0, r, .32, r);
        this.mesh(casing, steel, machine, 0, .4, 0, r * .89, .3, r * .89);
        const core = this.mesh(chamber, light(COLONY_REACTOR_COLORS[0], true), machine, 0, 1.37, 0, r * .62, 1.75, r * .62);
        this.reactorCore = core;
        this.mesh(casing, dark, machine, 0, 2.25, 0, r * .74, .35, r * .74);
        this.mesh(casing, steel, machine, 0, 2.49, 0, r * .56, .23, r * .56);
        this.mesh(casing, dark, machine, 0, 2.64, 0, r * .35, .14, r * .35);
        for (const [height, size] of [[.55, .76], [.71, .68], [2.06, .69], [2.58, .43]]) {
          this.mesh(coil, height === .71 || height === 2.06 ? gold : copper, machine, 0, height, 0, r * size, r * size, r * size).rotation.x = Math.PI / 2;
        }
        for (let i = 0; i < 6; i++) {
          const angle = Math.PI * i / 3, dx = Math.cos(angle), dz = Math.sin(angle);
          this.mesh(box, glassFrame, machine, dx * r * .67, 1.38, dz * r * .67, r * .19, 1.58, r * .13).rotation.y = -angle;
          this.mesh(box, steel, machine, dx * r * .77, .6, dz * r * .77, r * .21, .46, r * .18).rotation.y = -angle;
          this.mesh(box, copper, machine, dx * r * .76, 1.89, dz * r * .76, r * .13, .28, r * .14).rotation.y = -angle;
          const bay = this.mesh(box, dark, machine, dx * r * .93, .39, dz * r * .93, r * .07, .23, r * .29);
          bay.rotation.y = -angle;
          for (const offset of [-.075, 0, .075]) {
            this.mesh(box, gold, machine, r * (dx * .977 - dz * offset), .4,
              r * (dz * .977 + dx * offset), r * .016, .108, r * .048).rotation.y = -angle;
          }
          this.mesh(box, copper, machine, dx * r * .7, 2.21, dz * r * .7, r * .08, .08, r * .12).rotation.y = -angle;
        }
        const glow = new THREE.PointLight(0x55e9df, this.reduced ? 10 : 16, 13, 1.75);
        glow.position.set(x, 3.4, z); this.landmarkLights.push(glow); this.scene.add(glow);
      } else if (kind === 'coolant') {
        machine.scale.y = 1.55;
        this.mesh(plate, dark, machine, 0, .12, 0, r * 1.57, .24, r * 1.15);
        this.mesh(plate, steel, machine, 0, .34, 0, r * 1.43, .27, r * .98);
        this.mesh(box, dark, machine, 0, 1.93, 0, r * .9, .19, r * .24);
        for (const side of [-1, 1]) {
          const offset = side * r * .36;
          this.mesh(chamber, coolant, machine, offset, 1.13, 0, r * .24, 1.28, r * .24);
          for (const height of [.58, 1.72]) {
            this.mesh(casing, dark, machine, offset, height, 0, r * .3, .24, r * .3);
            this.mesh(tube, steel, machine, offset, height + .08, 0, r * .28, .09, r * .28);
          }
          this.mesh(tube, steel, machine, offset, 2.02, 0, r * .15, .46, r * .15);
          this.mesh(tube, glassFrame, machine, offset, 2.22, -.19, r * .145, .44, r * .145).rotation.x = Math.PI / 2;
          this.mesh(tube, steel, machine, offset, 2.22, -.4, r * .18, .09, r * .18).rotation.x = Math.PI / 2;
          for (const brace of [-1, 1]) {
            this.mesh(box, steel, machine, offset + brace * r * .17, 1.15, r * .15, r * .045, 1.1, r * .08);
          }
          this.mesh(box, copper, machine, side * r * .52, .29, r * .51, r * .15, .12, .09);
        }
        this.mesh(box, dark, machine, 0, .39, r * .49, r * .57, .25, r * .15);
        this.mesh(box, coolant, machine, 0, .4, r * .566, r * .34, .06, .025);
        this.mesh(box, gold, machine, 0, .18, r * .578, r * .19, .044, .025);
        const glow = new THREE.PointLight(0x55e9df, this.reduced ? 7 : 11, 10, 1.8);
        glow.position.set(x, 2.6, z); this.landmarkLights.push(glow); this.scene.add(glow);
      } else {
        machine.rotation.y = x > 0 ? -.16 : .16;
        this.mesh(plate, dark, machine, 0, .13, 0, r * 1.62, .26, r * 1.22);
        this.mesh(box, dark, machine, 0, .69, 0, r * 1.48, 1.06, r * .91);
        this.mesh(box, cargo, machine, 0, .73, 0, r * 1.34, .91, r * .78);
        this.mesh(box, cargoTop, machine, 0, 1.22, 0, r * 1.37, .12, r * .81);
        for (const end of [-1, 1]) {
          this.mesh(box, dark, machine, 0, .73, end * r * .8, r * 1.22, .7, .055);
          this.mesh(box, violet, machine, 0, .73, end * r * .84, r * .92, .46, .035);
          for (const side of [-1, 1]) {
            this.mesh(box, copper, machine, side * r * .62, .75, end * r * .68, r * .13, 1.12, r * .13);
            this.mesh(box, steel, machine, side * r * .62, 1.34, end * r * .67, r * .23, .08, r * .22);
            this.mesh(box, dark, machine, side * r * .64, 1.39, end * r * .68, .06, .035, .06);
          }
          this.mesh(box, gold, machine, 0, .35, end * r * .86, r * .22, .07, .025);
          for (const offset of [-.39, -.25, -.11, .11, .25, .39]) {
            this.mesh(box, copper, machine, offset * r, .29, end * r * .87, r * .055, .18, .022).rotation.z = end * -.4;
          }
        }
        for (const stripe of [-1, 0, 1]) {
          this.mesh(box, orchid, machine, stripe * r * .22, 1.305, 0, r * .075, .018, r * .38).rotation.y = .55;
        }
      }
      machine.updateMatrixWorld(true);
      for (const part of machine.children) {
        if (!(part instanceof THREE.Mesh) || part === this.reactorCore) continue;
        const batch = scenery.get(part.material);
        if (batch) batch.push(part);
        else scenery.set(part.material, [part]);
      }
    }
    // Static pieces share one draw per paint, while the reactor can still pulse.
    for (const [material, parts] of scenery) {
      const pieces = parts.map(part => {
        const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
        // Only the energy paint reads vertex colors. Solid paints can then batch
        // clipped plates and ordinary meshes without mismatched attributes.
        if (!(material instanceof THREE.MeshBasicMaterial && material.vertexColors)) geometry.deleteAttribute('color');
        else if (!geometry.hasAttribute('color')) {
          geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3));
        }
        return geometry.applyMatrix4(part.matrixWorld);
      });
      const merged = mergeGeometries(pieces);
      pieces.forEach(piece => piece.dispose());
      if (!merged) continue;
      this.mesh(this.geo(merged), material, this.scene).name = 'colony-cover';
      parts.forEach(part => part.removeFromParent());
    }
  }
  private build() {
    const arcade = this.arena.id === 'colony';
    this.scene.background = new THREE.Color(arcade ? 0x1d1828 : 0x03090f);
    this.scene.fog = new THREE.FogExp2(arcade ? 0x272033 : 0x06111a, arcade ? .004 : .008);
    this.scene.add(new THREE.HemisphereLight(arcade ? 0xffe7d9 : 0xa9c9d7, arcade ? 0x46394f : 0x202a24, arcade ? 1.04 : 1.6));
    const key = new THREE.DirectionalLight(arcade ? 0xffebda : 0xc2e4f5, arcade ? 1.95 : 2.6); key.position.set(-12, 30, 9); this.scene.add(key, this.torch, this.flash);
    const box = this.geo(new THREE.BoxGeometry(1, 1, 1)), sphere = this.geo(new THREE.SphereGeometry(1, 10, 7));
    const shell = this.standard(0xffffff), olive = this.standard(arcade ? 0x62515a : 0x5d6733), metal = this.standard(arcade ? 0x575064 : 0x3b4c49), dark = this.standard(arcade ? 0x2a2238 : 0x17221b);
    const cyan = this.standard(0x88e7ff, 0x00bfff, .8), amber = this.standard(0xffc86c, 0xff6313, 1);
    const floor = arcade ? this.colonyFloor() : this.mat(new THREE.MeshStandardMaterial({
      ...this.groundTextures(), color: 0x98acb0, roughness: .92, metalness: .22, normalScale: new THREE.Vector2(.45, .45),
    }));
    this.floorMaterial = floor;
    const ground = this.mesh(this.geo(new THREE.PlaneGeometry(this.arena.floorSize, this.arena.floorSize)), floor, this.scene); ground.rotation.x = -Math.PI / 2;
    if (arcade) this.colonyLighting = new ColonyLighting(this.scene, this.arena.obstacles.length, this.reduced);
    const rubbleCount = arcade ? 36 : 420;
    const rubble = this.pool(this.geo(new THREE.IcosahedronGeometry(1, 0)), olive, rubbleCount);
    for (let i = 0; i < rubbleCount; i++) {
      const a = i * 2.39996;
      const boundary = !arcade && i < 240, side = i % 4, along = (Math.floor(i / 4) / 59 * 2 - 1) * this.arena.wall;
      const o = this.arena.obstacles[i % this.arena.obstacles.length];
      const distance = arcade ? o.radius + .22 + i % 4 * .12 : 1.9 + i % 4 * .12;
      const x = boundary ? side === 0 || side === 2 ? along : (side === 1 ? 1 : -1) * (this.arena.wall + .6) : o.x + Math.cos(a) * distance;
      const z = boundary ? side === 1 || side === 3 ? along : (side === 2 ? 1 : -1) * (this.arena.wall + .6) : o.z + Math.sin(a) * distance;
      const scale = boundary ? .5 + i % 7 * .14 : .08 + i % 5 * .035;
      this.instance(rubble, i, x, boundary ? .4 : .04, z, scale, boundary ? scale : .08, scale, a);
    }
    this.finish(rubble, rubbleCount);
    const ribs = this.pool(box, this.standard(0x42535d), 80), lamps = this.pool(box, this.standard(0xffffff, 0x589cac, .7), 80);
    const wallDistance = this.arena.wall;
    for (let i = 0; i < 4; i++) {
      const wall = new THREE.Group(); wall.rotation.y = i * Math.PI / 2; this.scene.add(wall);
      const wallHeight = arcade ? .65 : 1.8;
      this.mesh(box, metal, wall, 0, wallHeight / 2, -wallDistance, wallDistance * 2, wallHeight, this.arena.wallThickness);
      const pipePaint = arcade && (i === 0 || i === 3) ? cyan : dark;
      const pipe = this.mesh(this.geo(new THREE.CylinderGeometry(.18, .18, wallDistance * 2, 8)), pipePaint, wall, 0, arcade ? .56 : 1.3, -wallDistance + .65); pipe.rotation.z = Math.PI / 2;
      if (arcade && (i === 0 || i === 3)) {
        const returnPipe = this.mesh(this.geo(new THREE.CylinderGeometry(.11, .11, wallDistance * 2, 8)), dark, wall, 0, .31, -wallDistance + .92);
        returnPipe.rotation.z = Math.PI / 2;
      }
      for (let j = 0; j < 20; j++) {
        const x = -wallDistance + 1.2 + j * (wallDistance * 2 - 2.4) / 19, n = i * 20 + j, angle = i * Math.PI / 2;
        const wx = Math.cos(angle) * x - Math.sin(angle) * wallDistance, wz = -Math.sin(angle) * x - Math.cos(angle) * wallDistance;
        const postHeight = arcade ? .86 : 2.7;
        this.instance(ribs, n, wx, postHeight / 2, wz, .28, postHeight, 1.05, angle);
        this.instance(lamps, n, wx, postHeight, wz, .15, .12, .7, angle); lamps.setColorAt(n, this.color.setHex(j % 5 ? 0x62b8cc : 0xe8a64f));
      }
    }
    this.finish(ribs, 80); this.finish(lamps, 80, true);
    if (arcade) this.sectorLamps = lamps;
    const vents = this.pool(box, this.standard(0x445158), 48), slots = this.pool(box, this.standard(0x0b161a), 192);
    for (let i = 0; i < 48; i++) {
      const side = i % 4, a = side * Math.PI / 2, offset = (Math.floor(i / 4) - 5.5) * 4.1;
      const x = Math.cos(a) * offset - Math.sin(a) * (wallDistance + 1), z = -Math.sin(a) * offset - Math.cos(a) * (wallDistance + 1);
      this.instance(vents, i, x, .8, z, 2.3, 1.6, 1.2, a);
      for (let j = 0; j < 4; j++) this.instance(slots, i * 4 + j, x + Math.cos(a) * (j - 1.5) * .4, 1.62, z - Math.sin(a) * (j - 1.5) * .4, .17, .025, .8, a);
    }
    this.finish(vents, 48); this.finish(slots, 192);
    if (!arcade) {
      const membrane = this.pool(sphere, this.standard(0x435533, 0x1d300d, .15), 90);
      for (let i = 0; i < 90; i++) {
        const side = i % 4, a = side * Math.PI / 2, along = Math.sin(i * 12.7) * (wallDistance - 1), inward = 1.3 + i % 4 * .3;
        const x = Math.cos(a) * along - Math.sin(a) * (wallDistance - inward), z = -Math.sin(a) * along - Math.cos(a) * (wallDistance - inward);
        this.instance(membrane, i, x, .035, z, .5 + i % 4 * .4, .06, .4 + i % 5 * .3, i);
      }
      this.finish(membrane, 90);
    }
    // Organic sectors stay low and peripheral so they add material variety
    // without hiding advancing enemies or changing the logical arena.
    const organicSplat = this.organicSplatTexture();
    const contamination = this.pool(this.geo(new THREE.CircleGeometry(1, 18)), this.mat(new THREE.MeshBasicMaterial({
      map: organicSplat, color: 0x18351f, transparent: true, opacity: .42, alphaTest: .025, depthWrite: false,
    })), 18);
    const roots = this.pool(box, this.standard(0x263a25, 0x153f25, .16), 48);
    const eggs = this.pool(this.geo(new THREE.SphereGeometry(1, 8, 5)), this.standard(0x526d3b, 0x2a521f, .28), 24);
    for (let i = 0; i < 18; i++) {
      const side = i % 4, a = side * Math.PI / 2, along = (Math.floor(i / 4) - 1.5) * 5.1;
      const x = Math.cos(a) * along - Math.sin(a) * (wallDistance - 2.1), z = -Math.sin(a) * along - Math.cos(a) * (wallDistance - 2.1);
      this.instance(contamination, i, x, .022, z, 1.2 + i % 3 * .35, 1.2 + i % 3 * .35, 1, a + .2, -Math.PI / 2);
      for (let j = 0; j < 2; j++) {
        const n = i * 2 + j, offset = (j ? 1 : -1) * (.28 + i % 3 * .08);
        this.instance(roots, n, x + Math.cos(a) * offset, .1, z - Math.sin(a) * offset, .11 + i % 2 * .04, .16 + j * .1, .72 + i % 3 * .15, a + (j ? .5 : -.5), j ? -.18 : .18);
      }
    }
    for (let i = 0; i < 24; i++) {
      const o = this.arena.obstacles[i % this.arena.obstacles.length], a = i * 2.39996, radius = o.radius + 1.8 + (i % 3) * .25;
      this.instance(eggs, i, o.x + Math.cos(a) * radius, .16 + i % 2 * .04, o.z + Math.sin(a) * radius, .16 + i % 3 * .05, .22 + i % 2 * .06, .16 + i % 3 * .04, a);
      eggs.setColorAt(i, this.color.setHex(i % 4 === 0 ? 0x7a9b48 : 0x4b6739));
    }
    this.finish(contamination, 18); this.finish(roots, 48); this.finish(eggs, 24, true);
    this.contamination = contamination; this.roots = roots; this.eggs = eggs;
    const softShadow = this.softShadowTexture();
    // Bake the floor orientation into the geometry so instance yaw stays on XZ.
    const shadowDisc = this.geo(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2));
    this.contact = this.pool(shadowDisc, this.mat(new THREE.MeshBasicMaterial({
      map: softShadow, color: 0x010205, transparent: true, opacity: arcade ? .73 : .56, alphaTest: .008, depthWrite: false,
    })), this.arena.obstacles.length + 6 + (arcade ? CONFIG.maxPickups : 0));
    const steamGeometry = this.geo(new THREE.BufferGeometry()); steamGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
    this.steam = new THREE.Points(steamGeometry, this.mat(new THREE.PointsMaterial({ color: 0x92c1c7, size: .55, transparent: true, opacity: .12, depthWrite: false, sizeAttenuation: true }))); this.steam.frustumCulled = false; this.scene.add(this.steam);
    const coil = this.geo(new THREE.TorusGeometry(1, .045, 5, 28));
    if (arcade) {
      this.buildColonyCover(box, coil, dark);
      let contactCount = 0;
      for (const o of this.arena.obstacles) {
        this.instance(this.contact, contactCount++, o.x + .16, .012, o.z + .28, o.radius * 1.34, o.radius * .82, o.radius * 1.34, 0, -Math.PI / 2);
      }
      this.finish(this.contact, contactCount);
    } else {
      const pedestal = this.geo(new THREE.CylinderGeometry(1, 1, 1, 16));
      const casing = this.standard(0x67777b), machinery = this.standard(0x28383c), wiring = this.standard(0x7eb9ac, 0x187d75, .35);
      for (const o of this.arena.obstacles) {
        this.mesh(pedestal, machinery, this.scene, o.x, .35, o.z, o.radius, .7, o.radius);
        this.mesh(pedestal, casing, this.scene, o.x, .76, o.z, o.radius * .87, .15, o.radius * .87);
        this.mesh(box, metal, this.scene, o.x, .98, o.z, o.radius * 1.05, .35, o.radius * 1.05).rotation.y = .3;
        const ring = this.mesh(coil, wiring, this.scene, o.x, .86, o.z, o.radius * .8, o.radius * .8, o.radius * .8); ring.rotation.x = Math.PI / 2;
        for (let j = 0; j < 3; j++) this.mesh(box, dark, this.scene, o.x - o.radius * .3 + j * o.radius * .3, 1.17, o.z, .09, .04, o.radius * .7);
      }
      const markings = this.pool(box, this.standard(0x8e9865), 56);
      for (let i = 0; i < 56; i++) {
        const side = i % 4, a = side * Math.PI / 2, along = (Math.floor(i / 4) - 6.5) * 2.7;
        const x = Math.cos(a) * along - Math.sin(a) * 18.5, z = -Math.sin(a) * along - Math.cos(a) * 18.5;
        this.instance(markings, i, x, .018, z, .65, .012, .085, a + .45);
      }
      this.finish(markings, 56);
    }
    this.gun.name = 'weapon';
    this.suit = this.standard(0xb6c8ad); this.scene.add(this.marine); this.marine.add(this.gun);
    this.marine.scale.setScalar(arcade ? 1.24 : 1.15);
    if (arcade) this.suit.color.setHex(0xf87a27);
    const fallbackArmor = new THREE.Group();
    fallbackArmor.name = 'fallback-armor';
    this.marine.add(fallbackArmor);
    this.mesh(box, this.suit, fallbackArmor, 0, .7, 0, .65, .8, .45);
    this.mesh(box, metal, fallbackArmor, 0, .95, -.35, .5, .5, .3);
    this.mesh(sphere, metal, fallbackArmor, 0, 1.3, .2, .36, .33, .34);
    this.mesh(box, arcade ? amber : cyan, fallbackArmor, 0, 1.44, .47, .43, .12, .12);
    for (const sign of [-1, 1]) {
      this.mesh(sphere, this.suit, fallbackArmor, sign * .48, .97, 0, .25, .24, .3);
      this.boots.push(this.mesh(box, dark, this.marine, sign * .2, .18, 0, .25, .35, .5));
      this.mesh(box, this.suit, this.gun, sign * .27, .85, .38, .18, .2, .55);
    }
    this.mesh(box, metal, this.gun, .15, .91, .75, arcade ? .31 : .22, .24, .95);
    this.mesh(box, arcade ? cyan : amber, this.gun, .15, .93, 1.25, arcade ? .18 : .12, .13, .12);
    this.boots.forEach((boot, i) => { boot.name = `boot-${i}`; });
    let insectShell: THREE.Material = shell;
    if (arcade) {
      const ramp = new THREE.DataTexture(new Uint8Array([66, 133, 192]), 3, 1, THREE.RedFormat);
      ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
      ramp.needsUpdate = true;
      this.textures.add(ramp);
      insectShell = this.mat(new THREE.MeshToonMaterial({ gradientMap: ramp, toneMapped: false }));
      this.spitterWings = this.pool(this.geo(spitterWingGeometry()),
        this.mat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })), CONFIG.maxEnemies * 2);
      this.sortedWingMaterial = this.mat(new THREE.MeshBasicMaterial({
        vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      }));
      this.shellSeams = this.pool(this.geo(new THREE.SphereGeometry(1, 6, 3)),
        this.mat(new THREE.MeshBasicMaterial({ color: 0x3d1c2f })), CONFIG.maxEnemies * 4);
    }
    this.body = this.pool(sphere, insectShell, CONFIG.maxEnemies);
    this.heads = this.pool(sphere, insectShell, CONFIG.maxEnemies);
    this.legs = this.pool(box, this.standard(arcade ? 0x452a3e : 0xa39a68), CONFIG.maxEnemies * 12);
    this.thoraxes = this.pool(sphere, insectShell, CONFIG.maxEnemies);
    this.feelers = this.pool(box, this.standard(arcade ? 0x765060 : 0xd9c695), CONFIG.maxEnemies * 6);
    this.eyes = this.pool(sphere, this.mat(new THREE.MeshBasicMaterial({ color: 0xffffff })), CONFIG.maxEnemies * 4);
    this.elytra = this.pool(sphere, arcade ? insectShell : this.mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .38, metalness: .25 })), CONFIG.maxEnemies * 2);
    this.cores = this.pool(sphere, this.mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .28, metalness: .08, emissive: 0xffffff, emissiveIntensity: .85 })), CONFIG.maxEnemies);
    this.fangs = this.pool(this.geo(new THREE.ConeGeometry(1, 1, 5)), this.mat(new THREE.MeshStandardMaterial({ color: 0xe6d9b1, roughness: .45, metalness: .05 })), CONFIG.maxEnemies * 2);
    this.spines = this.pool(this.geo(new THREE.ConeGeometry(1, 1, 6)), this.mat(new THREE.MeshStandardMaterial({ color: 0x422a2d, roughness: .72, metalness: .08 })), CONFIG.maxEnemies * 4);
    this.sacs = this.pool(sphere, this.mat(new THREE.MeshStandardMaterial({ color: 0x80d34d, roughness: .42, metalness: .05, emissive: 0x214d16, emissiveIntensity: .55 })), CONFIG.maxEnemies);
    this.reticles = this.pool(this.geo(new THREE.RingGeometry(.85, 1, 24)), this.mat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false })), 2);
    this.fragments = this.pool(this.geo(new THREE.TetrahedronGeometry(1)), this.mat(new THREE.MeshBasicMaterial({ color: 0xffffff })), CONFIG.maxEvents * 6);
    this.plates = this.pool(this.geo(new THREE.ConeGeometry(1, 1, 5)), metal, CONFIG.maxEnemies * 3);
    this.bossParts = this.pool(sphere, this.standard(0xffffff, 0x4b1d08, .3), CONFIG.maxEnemies * 6);
    if (arcade) {
      this.supplyRings = this.pool(this.geo(new THREE.RingGeometry(.83, 1, 20)),
        this.mat(new THREE.MeshBasicMaterial({ toneMapped: false })), CONFIG.maxPickups);
    }
    this.items = this.pool(box, this.standard(0xffffff, 0x334422, .3), CONFIG.maxPickups);
    this.dropMedkits = this.pool(box, this.standard(arcade ? 0xffdfc3 : 0xf06d69, arcade ? 0 : 0x8d1717, .45), CONFIG.maxPickups);
    this.dropArmor = this.pool(arcade ? this.geo(new THREE.CylinderGeometry(.5, .5, 1, 8)) : box, this.standard(0x63dfff, 0x116b86, .55), CONFIG.maxPickups);
    this.dropAmmo = this.pool(box, this.standard(0xe5c95b, 0x765316, .45), CONFIG.maxPickups);
    this.dropGrenades = this.pool(this.geo(new THREE.SphereGeometry(1, 10, 7)), this.standard(0xff9138, 0x8b250b, .65), CONFIG.maxPickups);
    this.crosses = this.pool(box, arcade
      ? this.mat(new THREE.MeshBasicMaterial({ toneMapped: false }))
      : this.standard(0xc6ff87, 0x559922, 1), CONFIG.maxPickups * (arcade ? 4 : 2));
    if (arcade) {
      const texture = new THREE.CanvasTexture(paintAcidProjectile());
      texture.colorSpace = THREE.SRGBColorSpace;
      this.textures.add(texture);
      const drop = this.geo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, -.3125));
      this.acidDrops = this.pool(drop, this.mat(new THREE.MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false, alphaTest: .025, toneMapped: false,
      })), CONFIG.maxProjectiles);
    }
    this.bullets = this.pool(sphere, this.mat(new THREE.MeshBasicMaterial({ color: 0xffffff })), CONFIG.maxProjectiles);
    this.warnings = this.pool(this.geo(directionalWarningGeometry()), this.mat(new THREE.MeshBasicMaterial({ color: 0xff334f, transparent: true, opacity: .86, depthWrite: false, toneMapped: false })), CONFIG.maxEnemies);
    const tell = this.mat(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true,
      opacity: .68, depthWrite: false, toneMapped: false }));
    this.insectPaths = this.pool(box, tell, CONFIG.maxEnemies * 7);
    this.insectMarkers = this.pool(this.geo(new THREE.RingGeometry(.88, 1, 32)), tell, CONFIG.maxEnemies * 2);
    this.impactSparks = this.pool(this.geo(new THREE.TetrahedronGeometry(1)), this.mat(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), (CONFIG.maxEnemies + CONFIG.maxEvents) * 4);
    if (arcade) {
      const flatPaint = { transparent: true, depthWrite: false, toneMapped: false };
      this.marineRings = this.pool(this.geo(floorRing(.88, 1, 10)),
        this.mat(new THREE.MeshBasicMaterial({ ...flatPaint, opacity: .83 })), 2);
      this.burrowWarning = {
        ring: this.pool(this.geo(burrowRingGeometry()),
          this.mat(new THREE.MeshBasicMaterial({ ...flatPaint, color: 0xff5247, opacity: .88 })), CONFIG.maxEnemies),
        field: this.pool(this.geo(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2)),
          this.mat(new THREE.MeshBasicMaterial({ ...flatPaint, color: 0xe62a44, opacity: .23 })), CONFIG.maxEnemies),
        icon: this.pool(this.geo(warningIconGeometry()),
          this.mat(new THREE.MeshBasicMaterial({ ...flatPaint, vertexColors: true, side: THREE.DoubleSide })), CONFIG.maxEnemies),
      };
    }
    this.stains = this.pool(this.geo(new THREE.CircleGeometry(1, 18)), this.mat(new THREE.MeshBasicMaterial({
      map: organicSplat, color: 0x5e1728, transparent: true, opacity: .58, alphaTest: .025, depthWrite: false,
    })), 80);
    this.enemyShadows = this.pool(shadowDisc, this.mat(new THREE.MeshBasicMaterial({
      map: softShadow, color: 0x010205, transparent: true, opacity: arcade ? .69 : .5, alphaTest: .008, depthWrite: false,
    })), CONFIG.maxEnemies);
    this.blasts = this.pool(sphere, this.mat(new THREE.MeshBasicMaterial({ color: 0xff9922, transparent: true, opacity: .4, depthWrite: false, blending: THREE.AdditiveBlending })), CONFIG.maxEvents);
    this.shock = this.mesh(this.geo(segmentedShockGeometry()), cyan, this.scene); this.shock.rotation.x = Math.PI / 2;
    this.flamePuffs = this.pool(this.geo(new THREE.PlaneGeometry(1, 1)), this.mat(new THREE.MeshBasicMaterial({
      map: softShadow, transparent: true, opacity: .69, alphaTest: .02, depthWrite: false, toneMapped: false,
    })), 28);
    this.flamePuffs.name = 'flamethrower-fire';
    const lineGeo = this.geo(new THREE.BufferGeometry());
    const lineCapacity = (CONFIG.maxProjectiles + CONFIG.maxEnemies + 2) * 6;
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lineCapacity), 3));
    lineGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(lineCapacity), 3));
    this.trails = new THREE.LineSegments(lineGeo, this.mat(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .78 }))); this.trails.frustumCulled = false; this.scene.add(this.trails);
    this.marineViews.push({ body: this.marine, gun: this.gun, boots: this.boots, suit: this.suit, torch: this.torch, flash: this.flash, shock: this.shock });
    const second = this.marine.clone(true), secondSuit = this.mat(this.suit.clone()); secondSuit.color.setHex(0xd49e61);
    second.traverse(node => { if (node instanceof THREE.Mesh) { if (node.material === this.suit) node.material = secondSuit; else if (node.material === cyan) node.material = amber; } });
    const torch = this.torch.clone(), flash = this.flash.clone(), shock = this.shock.clone();
    torch.color.setHex(0xffd59b); shock.material = this.standard(0xffda98, 0xff9019, .8);
    this.scene.add(second, torch, flash, shock);
    this.marineViews.push({ body: second, gun: second.getObjectByName('weapon') as THREE.Group, boots: [second.getObjectByName('boot-0') as THREE.Mesh, second.getObjectByName('boot-1') as THREE.Mesh], suit: secondSuit, torch, flash, shock });
    if (arcade) {
      const burst = this.geo(new THREE.OctahedronGeometry(1));
      for (const view of this.marineViews) {
        const flashPaint = this.mat(new THREE.MeshBasicMaterial({ color: 0xffda86, toneMapped: false }));
        view.muzzle = this.mesh(burst, flashPaint, view.gun, .15, .93, 1.28, .23, .23, .55);
        view.muzzle.visible = false;
      }
    }
  }
  resize(width: number, height: number, count = 1) {
    this.viewports = splitViewports(width, height, count);
    this.viewports.forEach((rect, i) => {
      if (!rect.width || !rect.height) return;
      const aspect = rect.width / rect.height, frame = this.frames[i], camera = this.cameras[i];
      if (this.arena.id === 'colony') {
        const maxWidth = count === 2 ? 29 : 40;
        // Preserve the open 16:9 composition, but do not use the same world
        // width for a near-square mobile viewport.  A narrower portrait frame
        // keeps the marine, attacks and pickups legible instead of revealing
        // almost the entire 50x50 arena at once.
        const desiredWidth = count === 2
          ? Math.max(19, aspect * 23)
          : Math.max(22, aspect * 20.5);
        const maxHeight = this.arena.floorSize * this.groundProjection;
        frame.width = Math.min(desiredWidth, maxWidth, maxHeight * aspect);
      } else {
        frame.width = count === 2 ? Math.min(32, Math.max(20, 28 * aspect)) : Math.min(46, Math.max(27, 42 * aspect));
      }
      frame.height = frame.width / aspect;
      const maxX = Math.max(0, this.arena.wall - frame.width / 2), maxZ = this.cameraTravelZ(frame.height);
      frame.follow.x = Math.max(-maxX, Math.min(maxX, frame.follow.x)); frame.follow.y = Math.max(-maxZ, Math.min(maxZ, frame.follow.y));
      camera.left = -frame.width / 2; camera.right = frame.width / 2; camera.top = frame.height / 2; camera.bottom = -frame.height / 2; camera.updateProjectionMatrix();
    });
  }
  private cameraTravelZ(height: number) {
    if (this.arena.id === 'colony') {
      // Keep a strip of deck beyond the wall so the HUD leaves room for a marine at the edge.
      return Math.max(0, (this.arena.floorSize - height / this.groundProjection) / 2);
    }
    return Math.max(0, this.arena.wall - height / 2);
  }
  setRemains(enabled: boolean) { this.remains = enabled; }
  setMapPhase(phase: number) {
    const next = Math.max(0, Math.floor(Number.isFinite(phase) ? phase : 0));
    if (next === this.mapPhase) return;
    const sector = next % COLONY_SECTORS.length;
    const previousSector = Math.max(0, this.mapPhase) % COLONY_SECTORS.length;
    this.mapPhase = next;
    if (this.sectorLamps && sector !== previousSector) {
      const map = this.floorMaterial.map;
      if (map instanceof THREE.CanvasTexture) {
        const canvas = map.image as HTMLCanvasElement;
        paintColonyFloor(canvas.getContext('2d')!, this.arena, canvas.width, sector);
        map.needsUpdate = true;
      }
      const palette = [[0x62b8cc, 0xe8a64f], [0x669477, 0xbbcc79], [0x885f97, 0xe287c4], [0x3c5470, 0x9bd7f5]][sector];
      for (let i = 0; i < this.sectorLamps.count; i++) {
        this.sectorLamps.setColorAt(i, this.color.setHex(palette[i % 5 ? 0 : 1]));
      }
      this.sectorLamps.instanceColor!.needsUpdate = true;
    }
    const arcadePalette = [
      { floor: 0xe9e5f1, bg: 0x180e24, fog: 0x271731, torch: 0xffdfbb },
      { floor: 0xffedf2, bg: 0x210d24, fog: 0x33142f, torch: 0xffc38f },
      { floor: 0xf5ddf6, bg: 0x240b2d, fog: 0x361339, torch: 0xf8c4f1 },
      { floor: 0xe2f0ff, bg: 0x16162d, fog: 0x202543, torch: 0x9ee5ff },
    ];
    const legacyPalette = [
      { floor: 0x98acb0, glow: 0x0b2026, bg: 0x03090f, fog: 0x06111a, torch: 0xbde9cf },
      { floor: 0x829a8f, glow: 0x183d25, bg: 0x07130f, fog: 0x0d2417, torch: 0x8dff9d },
      { floor: 0x887e9a, glow: 0x32164c, bg: 0x100716, fog: 0x21102a, torch: 0xd1a3ff },
      { floor: 0x707983, glow: 0x102b42, bg: 0x030711, fog: 0x0a1524, torch: 0x83d8ff },
    ];
    const palette = (this.arena.id === 'colony' ? arcadePalette : legacyPalette)[next % 4];
    this.floorMaterial.color.setHex(palette.floor);
    if (this.arena.id !== 'colony' && this.floorMaterial instanceof THREE.MeshStandardMaterial) {
      this.floorMaterial.emissive.setHex(legacyPalette[next % 4].glow);
      this.floorMaterial.emissiveIntensity = next === 0 ? .08 : .12 + (next % 3) * .025;
    }
    this.scene.background = new THREE.Color(palette.bg); this.scene.fog = new THREE.FogExp2(palette.fog, .008); this.torch.color.setHex(palette.torch);
    this.contamination.visible = next > 0; this.roots.visible = next > 0; this.eggs.visible = next > 0;
    const contaminationMaterial = this.contamination.material as THREE.MeshBasicMaterial;
    const rootsMaterial = this.roots.material as THREE.MeshStandardMaterial;
    const eggsMaterial = this.eggs.material as THREE.MeshStandardMaterial;
    const organicPalette = [
      { stain: 0x18351f, root: 0x263a25, egg: 0x526d3b, emissive: 0x153f25 },
      { stain: 0x234c2c, root: 0x31542e, egg: 0x7a9b48, emissive: 0x2d6a2b },
      { stain: 0x442246, root: 0x4f2854, egg: 0xa356c0, emissive: 0x6b1f73 },
      { stain: 0x183b58, root: 0x244b60, egg: 0x55a7c2, emissive: 0x1b6680 },
    ][next % 4];
    contaminationMaterial.color.setHex(organicPalette.stain);
    rootsMaterial.color.setHex(organicPalette.root); rootsMaterial.emissive.setHex(organicPalette.emissive);
    eggsMaterial.color.setHex(organicPalette.egg); eggsMaterial.emissive.setHex(organicPalette.emissive);
  }
  draw(s: GameSimulation) {
    this.setMapPhase(s.mapPhase);
    this.colonyLighting?.draw(s);
    const arcade = this.arena.id === 'colony';
    const t = s.elapsed, dt = Math.max(0, Math.min(.1, t - this.lastTime)); this.lastTime = t;
    if (this.reactorCore) {
      const pulse = this.reduced ? 0 : (1 + Math.sin(t * 3.2)) * (s.mapPhase < 2 ? .075 : .17);
      const base = COLONY_REACTOR_COLORS[s.mapPhase % COLONY_REACTOR_COLORS.length];
      this.reactorCore.material.color.set(base).lerp(this.color.setHex(0xffb4c6), pulse);
    }
    if (this.industrialArtReady) for (const prop of this.propArt) {
      prop.material.map = prop.alternate && s.mapPhase % 2 === 1 ? prop.alternate : prop.primary;
      if (prop.kind === 'reactor' && !this.reduced) prop.material.color.setScalar(.955 + Math.sin(t * 3.1) * .045);
      prop.sprite.visible = true;
    }
    const living = s.players.filter(p => p.health > 0);
    const critical = living.length > 0 && living.some(p => p.health < 32);
    const fog = this.scene.fog;
    if (fog instanceof THREE.FogExp2) {
      const tension = critical ? .0019 : s.phase === 'GAME_OVER' ? .0012 : 0;
      fog.density = (arcade ? .004 : .008) + tension + (!this.reduced ? Math.sin(t * .7) * .00035 : 0);
    }
    this.marineViews.forEach((view, i) => {
      const p = s.players[i]; view.body.visible = !!p && !this.industrialArtReady; view.torch.visible = !!p; view.flash.visible = !!p;
      const art = this.marineArt[i];
      if (!p) { if (art) art.sprite.visible = art.torso.visible = false; view.shock.visible = false; if (view.muzzle) view.muzzle.visible = false; return; }
      const follow = p.health > 0 ? p : s.nearestPlayer(p.x, p.z), frame = this.frames[i], camera = this.cameras[i];
      const maxX = Math.max(0, this.arena.wall - frame.width / 2), maxZ = this.cameraTravelZ(frame.height);
      const compositionX = arcade && s.players.length === 1 ? follow.x * .88 : follow.x;
      // Lead the solo frame toward the reactor/coolant horizon. The marine still
      // remains inside the safe projection at both arena edges.
      const compositionZ = arcade && s.players.length === 1 ? follow.z * .84 - 2.3 : follow.z;
      const targetX = Math.max(-maxX, Math.min(maxX, compositionX)), targetZ = Math.max(-maxZ, Math.min(maxZ, compositionZ));
      frame.follow.lerp(this.followTarget.set(targetX, targetZ), this.reduced ? 1 : 1 - Math.exp(-dt * 9));
      const shake = !this.reduced && p.invulnerable > .45 ? Math.sin(t * 91) * .06 : 0;
      camera.position.set(frame.follow.x + shake, this.cameraOffset.rise, frame.follow.y + this.cameraOffset.setback);
      camera.lookAt(frame.follow.x + (arcade ? shake : 0), 0, frame.follow.y);
      camera.updateMatrixWorld();
      view.body.rotation.set(p.health > 0 ? 0 : Math.PI / 2, Math.PI / 2 - p.heading, 0); view.gun.rotation.y = p.heading - p.fireAngle;
      view.suit.emissive.setHex(p.health <= 0 ? 0 : p.invulnerable > 0 ? 0x993311 : p.shield > 0 ? 0x116677 : 0); view.suit.emissiveIntensity = .5;
      if (view.armor) {
        const armorTint = i === 0 ? 0xffffff : 0xffc5aa;
        view.armor.material.color.setHex(p.health <= 0 ? 0x83728b : p.invulnerable > 0 ? 0xff9880 : p.shield > 0 ? 0x9dffff : armorTint);
        view.armor.rotation.y = view.gun.rotation.y;
        if (view.visor) view.visor.visible = p.health > 0;
      }
      const gait = frame.gait;
      gait.sample(p.x, p.z, t);
      const moving = p.health > 0 && gait.moving;
      const walk = MARINE_ATLAS_MANIFEST.animations.walk;
      const cycleLength = CONFIG.playerSpeed * walk.frames.length / walk.fps;
      const stride = this.reduced || !moving ? 0 : Math.sin(gait.phase(cycleLength) * Math.PI * 2);
      const stepLift = Math.abs(stride) * .035;
      view.body.position.set(p.x, p.health > 0 ? stepLift : -.1, p.z);
      if (art && this.industrialArtReady) {
        const firing = p.health > 0 && p.input.firing;
        if (firing) {
          const shot = s.events.find(e => e.playerId === p.id && e.kind === 'shot' && e.age < .06);
          const horizontal = Math.cos(shot?.angle ?? p.fireAngle);
          if (Math.abs(horizontal) > .12) gait.flipped = horizontal < 0;
        }
        const state: MarineSpriteState = p.health <= 0 ? 'death'
          : p.invulnerable > .48 ? 'hit'
            : moving && firing ? 'walk_fire' : moving ? 'walk' : firing ? 'fire' : 'idle';
        const animator = art.marineAnimator!;
        const walking = state === 'walk' || state === 'walk_fire';
        animator.setState(this.reduced && walking ? (firing ? 'fire' : 'idle') : state);
        const animationFrame = state === 'fire' || (this.reduced && walking)
          ? MARINE_ATLAS_MANIFEST.animations.idle.frames[0]
          : walking
          ? gait.frame(MARINE_ATLAS_MANIFEST.animations[state].frames, cycleLength)
          : animator.update(dt);
        const side = gait.flipped ? 1 : 0;
        const split = state !== 'death' && state !== 'hit' && (firing || !this.reduced);
        const height = p.health > 0 ? MARINE_ART_HEIGHT : 2.45;
        const lower = MARINE_WAIST + .025;
        const feet = state === 'death' && animationFrame === 11 ? .105 : MARINE_FEET;
        art.sprite.center.y = split ? feet / lower : feet;
        this.setArtFrame(art, split ? this.marineLayers.lower[side]
          : gait.flipped ? this.marineAtlas.mirroredFrames : this.marineAtlas.frames,
        animationFrame, split ? height * lower : height);
        if (split) art.sprite.scale.x = height;
        art.sprite.position.set(p.x, .032, p.z);
        art.sprite.renderOrder = this.spriteDepth(p.z, 2);
        art.sprite.visible = true;
        art.material.rotation = 0;
        art.material.opacity = p.health > 0 ? 1 : .5;
        art.material.color.setHex(p.invulnerable > 0 ? 0xffb39f : p.shield > 0 ? 0xc8ffff : i ? 0xffd2bd : 0xffffff);
        art.torso.visible = split;
        if (split) {
          const shot = s.events.find(e => e.playerId === p.id && e.kind === 'shot' && e.age < .09);
          const facing = gait.flipped ? -1 : 1;
          const angle = shot?.angle ?? (firing ? p.fireAngle : p.heading);
          const aim = Math.atan2(-Math.sin(angle) * this.groundProjection, Math.abs(Math.cos(angle)));
          const slopeCorrection = !this.paintedMarine && firing ? .13 : 0;
          const desiredRoll = facing * THREE.MathUtils.clamp(aim + slopeCorrection, -.78, .78) * (firing ? 1 : .38);
          const blend = firing ? 1 : 1 - Math.exp(-dt * 19);
          this.marineAimRoll[i] = THREE.MathUtils.lerp(this.marineAimRoll[i], desiredRoll, blend);
          const kick = shot ? (1 - shot.age / .09) : 0;
          const upper = 1 - MARINE_WAIST;
          art.torso.material.map = this.marineLayers.upper[side][animationFrame];
          art.torso.material.color.copy(art.material.color);
          art.torso.position.copy(art.sprite.position);
          art.torso.scale.set(height, height * upper, 1);
          const basis = camera.matrixWorld.elements;
          const waistLift = (MARINE_WAIST - MARINE_FEET + Math.abs(stride) * .009) * height;
          art.torso.position.x += basis[4] * waistLift;
          art.torso.position.y += basis[5] * waistLift;
          art.torso.position.z += basis[6] * waistLift;
          art.torso.center.set(.5 - stride * .014 + facing * kick * .033, 0);
          art.torso.material.rotation = this.marineAimRoll[i] + stride * .022 + facing * kick * .045;
          art.torso.renderOrder = art.sprite.renderOrder + .1;
        }
        const [pixelX, pixelY] = this.paintedMarine ? COLONY_MARINE_MUZZLE
          : MARINE_MUZZLES[animationFrame] ?? MARINE_MUZZLES[8];
        const sprite = split ? art.torso : art.sprite;
        const u = gait.flipped ? 1 - pixelX / 128 : pixelX / 128;
        const v = split ? (1 - pixelY / 128 - MARINE_WAIST) / (1 - MARINE_WAIST) : 1 - pixelY / 128;
        const localX = (u - sprite.center.x) * sprite.scale.x;
        const localY = (v - sprite.center.y) * sprite.scale.y;
        const roll = sprite.material.rotation;
        // Match the authored rifle's downward slope and mirror it with the sprite.
        const barrelSlope = this.paintedMarine ? 0 : .13;
        this.barrelAngles[i] = gait.flipped ? Math.PI + roll + barrelSlope : roll - barrelSlope;
        const right = localX * Math.cos(roll) - localY * Math.sin(roll);
        const up = localX * Math.sin(roll) + localY * Math.cos(roll);
        const basis = camera.matrixWorld.elements;
        this.barrelPoints[i].set(sprite.position.x + basis[0] * right + basis[4] * up,
          sprite.position.y + basis[1] * right + basis[5] * up,
          sprite.position.z + basis[2] * right + basis[6] * up);
      }
      if (view.legs) {
        view.legs.forEach((leg, j) => {
          leg.rotation.x = stride * (j ? -.43 : .43);
          leg.position.y = .84 + Math.max(0, stride * (j ? 1 : -1)) * .055;
        });
      } else {
        view.boots.forEach((boot, j) => {
          const phase = stride * (j ? -1 : 1);
          boot.position.z = phase * .19;
          boot.position.y = .18 + Math.max(0, phase) * .09;
        });
      }
      const flicker = this.reduced ? 1 : 1 + Math.sin(t * 17 + i * 2.7) * .045 + Math.sin(t * 31 + i) * .025;
      view.torch.position.set(follow.x, 4, follow.z);
      view.torch.intensity = (critical ? 15 : 11) * flicker;
      view.torch.distance = critical ? 11.5 : 14;
    });
    let shadows = 0;
    if (!this.industrialArtReady) for (const o of this.arena.obstacles) {
      this.instance(this.contact, shadows++, o.x, .023, o.z + .16, o.radius * 1.15, 1, o.radius);
    }
    for (const [playerIndex, p] of s.players.entries()) {
      const art = this.marineArt[playerIndex], cycle = art?.frame ?? 0;
      const stance = [1, .9, .84, .91, 1, .9, .84, .91][cycle] ?? 1;
      this.instance(this.contact, shadows++, p.x - .15, .027, p.z + .14, .91 * stance, 1, .53);
      const strideByFrame = [-.18, -.1, 0, .12, .2, .1, 0, -.12][cycle] ?? 0;
      const footContact = [1, 2, 3].includes(cycle) ? [.34, 1]
        : [5, 6, 7].includes(cycle) ? [1, .34] : [1, 1];
      for (const [foot, side] of [-1, 1].entries()) {
        const forward = strideByFrame * side, lateral = .17 * side;
        const cos = Math.cos(p.heading), sin = Math.sin(p.heading);
        const x = p.x + cos * forward - sin * lateral;
        const z = p.z + sin * forward + cos * lateral;
        const contact = footContact[foot] ?? 1;
        this.instance(this.contact, shadows++, x, .029, z, .37 * contact, 1, .21 * contact, -p.heading);
      }
    }
    if (arcade) for (const item of s.pickups) {
      this.instance(this.contact, shadows++, item.x, .027, item.z, .49, 1, .39);
    }
    this.finish(this.contact, shadows);
    if (this.marineRings) {
      let rings = 0;
      for (const marine of s.players) {
        if (marine.health <= 0 || s.phase !== 'PLAYING') continue;
        this.instance(this.marineRings, rings, marine.x, .045, marine.z, .91, 1, .91);
        this.marineRings.setColorAt(rings++, this.color.setHex(marine.id === 0 ? 0xffbf78 : 0x7de6ef));
      }
      this.finish(this.marineRings, rings, true);
    }
    const steamPosition = this.steam.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < 32; i++) { const side = i % 4, a = side * Math.PI / 2, along = Math.sin(Math.floor(i / 4) * 3.9) * (this.arena.wall - 1), rise = this.reduced ? (i % 5) * .2 : (t * .35 + i * .17) % 2; steamPosition.setXYZ(i, Math.cos(a) * along - Math.sin(a) * (this.arena.wall - .8) + Math.sin(i + rise) * .25, .4 + rise, -Math.sin(a) * along - Math.cos(a) * (this.arena.wall - .8)); } steamPosition.needsUpdate = true;
    let count = 0, lc = 0, pc = 0, wc = 0, bossCount = 0, fc = 0, fangCount = 0, ec = 0, shellCount = 0, spineCount = 0, sacCount = 0, shadowCount = 0, impactCount = 0;
    let wingCount = 0, seamCount = 0, pathCount = 0, markerCount = 0, burrowCount = 0;
    if (this.industrialArtReady) {
      this.visibleEnemyIds.clear();
      for (const enemy of s.enemies) this.visibleEnemyIds.add(enemy.id);
      for (const [id, art] of this.enemyArt) {
        if (this.visibleEnemyIds.has(id)) continue;
        this.enemyArt.delete(id);
        art.sprite.visible = false;
        if (art.wings) art.wings.visible = false;
        this.freeEnemyArt.push(art);
      }
    }
    for (const e of s.enemies) {
      const scale = e.state === 'DYING' ? Math.max(.01, 1 - e.age / .35) : e.state === 'SPAWNING' ? Math.min(1, e.age / .65) : 1;
      const target = s.nearestPlayer(e.x, e.z);
      // Keep enemy silhouettes readable when the mobile HUD is visible.
      const visualScale = e.boss ? 1.14 : arcade ? (e.kind === 'skitter' ? 1.6 : e.kind === 'spitter' ? 1.52 : 1.46) : 1.28;
      const r = e.radius * scale * visualScale;
      // A tiny deterministic screen-space spread keeps dense hordes readable
      // without altering combat, hitboxes, navigation or deterministic replays.
      const crowdSpread = arcade && !e.boss ? Math.min(.22, e.radius * .24) : 0;
      const visualX = e.x + Math.cos(e.id * 2.39996) * crowdSpread;
      const visualZ = e.z + Math.sin(e.id * 2.39996) * crowdSpread;
      const burrows = e.kind === 'burrower', carries = e.kind === 'carrier', weaves = e.kind === 'weaver';
      const pattern = e.pattern;
      let art = this.enemyArt.get(e.id);
      if (pattern && e.state === 'ADVANCING' && (e.warning > 0 || weaves)) {
        const { x, z, endX, endZ } = pattern;
        const dx = endX - x, dz = endZ - z;
        const heading = Math.atan2(dx, dz);
        const color = burrows ? 0xffad62 : e.warning > 0 ? 0xc390ed : 0xf2ccff;
        const segments = e.warning > 0 ? 7 : 1;
        for (let j = 0; j < segments; j++) {
          const fraction = (j + .5) / segments;
          const zig = burrows ? (j % 2 ? .18 : -.18) : 0;
          this.instance(this.insectPaths, pathCount, x + dx * fraction + Math.cos(heading) * zig, .055,
            z + dz * fraction - Math.sin(heading) * zig, burrows ? .13 : WEB_RADIUS * 2, .018,
            Math.hypot(dx, dz) / segments * (segments === 1 ? 1 : .65), heading + (burrows ? zig : 0));
          this.insectPaths.setColorAt(pathCount++, this.color.setHex(color));
        }
        const danger = burrows ? this.burrowWarning : undefined;
        if (danger) {
          this.instance(danger.field, burrowCount, endX, .042, endZ, BURROW_RADIUS, 1, BURROW_RADIUS);
          this.instance(danger.ring, burrowCount, endX, .068, endZ, BURROW_RADIUS, 1, BURROW_RADIUS);
          this.instance(danger.icon, burrowCount++, endX, .079, endZ, BURROW_RADIUS, 1, BURROW_RADIUS);
        }
        for (const marker of danger ? [] : burrows ? [[endX, endZ, BURROW_RADIUS]] : [[x, z, .42], [endX, endZ, .42]]) {
          this.instance(this.insectMarkers, markerCount, marker[0], .071, marker[1], marker[2], marker[2], 1, 0, -Math.PI / 2);
          this.insectMarkers.setColorAt(markerCount++, this.color.setHex(color));
        }
        if (burrows) {
          if (art) art.sprite.visible = false;
          continue;
        }
      }
      const directedAttack = ['stalker', 'maw', 'spitter', 'sovereign'].includes(e.kind);
      const attackWindup = this.arena.id === 'colony' && directedAttack && e.state === 'ADVANCING' && e.warning > 0;
      const spitterWindup = attackWindup && e.kind === 'spitter';
      const a = attackWindup ? Math.atan2(e.aimX, e.aimZ) : Math.atan2(target.x - e.x, target.z - e.z);
      const cos = Math.cos(a), sin = Math.sin(a);
      const skitter = e.kind === 'skitter', beetle = e.kind === 'carapace' || e.kind === 'maw' || carries, mantis = e.kind === 'stalker' || weaves, acid = e.kind === 'spitter' || e.kind === 'brood';
      if (!art && this.industrialArtReady && !carries && !weaves) {
        art = this.freeEnemyArt.pop();
        if (art) {
          art.gait.reset(e.x, e.z, t);
          art.gait.face(Math.sin(a));
          art.beetleAnimator?.setState('idle', true);
          art.acidAnimator?.setState('idle', true);
          this.enemyArt.set(e.id, art);
        }
      }
      if (art) {
        const gait = art.gait;
        gait.sample(e.x, e.z, t);
        if (attackWindup) gait.face(e.aimX);
        const atlas = acid ? this.acidAtlas : burrows ? this.burrowerAtlas : this.beetleAtlas;
        const cycleLength = (acid ? 2.25 : 1.9) * (e.boss ? 1.5 : 1);
        let crawlFrame: number;
        if (acid) {
          const state: AcidSpriteState = e.state === 'DYING' ? 'death' : e.hitFlash > 0 ? 'hit'
            : spitterWindup ? 'attack' : gait.moving && e.state === 'ADVANCING' ? 'crawl' : 'idle';
          const animator = art.acidAnimator!;
          animator.setState(this.reduced && state === 'crawl' ? 'idle' : state);
          crawlFrame = state === 'crawl' && !this.reduced
            ? gait.frame(ACID_ATLAS_MANIFEST.animations.crawl.frames, cycleLength)
            : animator.update(dt, e.boss ? .8 : 1);
          art.sprite.center.set(ACID_ATLAS_MANIFEST.anchor.x, (atlas.frames[0].image instanceof HTMLCanvasElement ? 11 : ACID_CONTACT[crawlFrame]) / acidAtlasData.frameHeight);
          art.aspect = acidAtlasData.frameWidth / acidAtlasData.frameHeight;
        } else {
          const emerging = burrows && !art.sprite.visible && art.frame >= 0;
          if (emerging) {
            gait.reset(e.x, e.z, t);
            gait.face(Math.sin(a));
          }
          const attacking = attackWindup || (burrows && e.attackClock > 4.52);
          const state: BeetleSpriteState = e.state === 'DYING' ? 'death' : e.hitFlash > 0 ? 'hit'
            : attacking ? 'attack' : gait.moving && e.state === 'ADVANCING' ? 'crawl' : 'idle';
          const animator = art.beetleAnimator!;
          animator.setState(this.reduced && state === 'crawl' ? 'idle' : state);
          crawlFrame = state === 'crawl' && !this.reduced
            ? gait.frame(BEETLE_ATLAS_MANIFEST.animations.crawl.frames, cycleLength)
            : animator.update(dt, skitter ? 1.25 : e.boss ? .78 : 1);
          art.sprite.center.set(BEETLE_ATLAS_MANIFEST.anchor.x, (!burrows && atlas.frames[0].image instanceof HTMLCanvasElement ? 10 : BEETLE_CONTACT[crawlFrame]) / beetleAtlasData.frameHeight);
          art.aspect = this.beetleAtlas.aspect * (burrows ? 1.13 : 1);
        }
        const artHeight = r * (acid ? 2.75 : burrows ? 2.33 : 2.48) * (e.boss ? 1.18 : skitter ? 1.16 : 1);
        this.setArtFrame(art, gait.flipped ? atlas.mirroredFrames : atlas.frames, crawlFrame, artHeight);
        art.sprite.position.set(visualX, .03, visualZ);
        art.sprite.renderOrder = this.spriteDepth(visualZ, 1);
        art.sprite.visible = true;
        art.material.rotation = 0;
        art.material.opacity = e.state === 'DYING' ? scale : 1;
        art.material.color.setHex(e.hitFlash > 0 ? 0xffffff : e.burn > 0 ? 0xffc078 : 0xffffff);
      }
      // Billboard art has a side-on footprint. Procedural insects yaw with the model.
      const footprint = art ? (acid ? 1.68 : 1.62) : 1.34;
      const shadowProfile = acid ? ACID_SHADOW_PROFILE : BEETLE_SHADOW_PROFILE;
      const contact = art ? (shadowProfile[art.frame] ?? 1) : 1;
      this.instance(this.enemyShadows, shadowCount++, art ? visualX : e.x, .026, art ? visualZ : e.z,
        r * footprint * contact, 1, r * (art ? .62 : 1.02) * contact, art ? 0 : a);
      if (attackWindup) {
        const warningWidth = e.kind === 'sovereign' ? 2.4 : e.kind === 'maw' ? 1.35 : .72;
        const warningLength = e.kind === 'stalker' || e.kind === 'maw' ? 5.4 : 7.2;
        this.instance(this.warnings, wc++, e.x, .075, e.z, warningWidth, 1, warningLength, a);
      }
      if (e.hitFlash > 0) {
        const pieces = this.reduced ? 2 : 4;
        const progress = 1 - Math.min(1, e.hitFlash / .12);
        for (let j = 0; j < pieces; j++) {
          const sparkAngle = e.id * 1.91 + j * Math.PI * 2 / pieces;
          const distance = .16 + progress * (.42 + j * .08);
          this.instance(this.impactSparks, impactCount, e.x + Math.cos(sparkAngle) * distance, .4 + Math.sin(progress * Math.PI) * .5,
            e.z + Math.sin(sparkAngle) * distance, .055, .055, .18 + progress * .12, sparkAngle);
          this.impactSparks.setColorAt(impactCount++, this.color.setHex(j % 2 ? 0xffb547 : 0xffffd2));
        }
      }
      if (this.spitterWings && this.sortedWingMaterial && e.kind === 'spitter' && (!art || !this.paintedSpitter)) {
        // Transparent props sort by their floor contacts. Keep both wings in
        // the same depth slot as the owning sprite so a prop covers them together.
        let wings = this.spitterWings;
        if (art) {
          art.wings ??= this.pool(wings.geometry, this.sortedWingMaterial, 2);
          wings = art.wings;
          wings.visible = true;
          wings.renderOrder = art.sprite.renderOrder - .25;
        }
        const wingX = art ? visualX : e.x, wingZ = art ? visualZ : e.z;
        const spread = .54 + (spitterWindup ? .16 : 0);
        const flap = this.reduced ? 0 : Math.sin(t * 23 + e.id) * .11;
        for (const side of [-1, 1]) {
          const index = art ? (side + 1) / 2 : wingCount++;
          this.instance(wings, index, wingX + cos * side * r * .28, r * 1.12,
            wingZ - sin * side * r * .28, r * .83, r, r * (art ? 1.91 : 1.52), a - side * (spread + flap), flap);
        }
        if (art) this.finish(wings, 2);
      }
      if (art) continue;
      const bossPhase = e.boss && e.hp <= e.maxHp / 2 ? 2 : 1;
      const flash = !this.reduced && e.hitFlash > 0;
      const color = flash ? 0xfff3d3 : e.burn > 0 ? 0xe68524 : e.boss && bossPhase === 2 ? 0x9e315e : burrows ? (arcade ? 0x603344 : 0xb76a3f) : carries ? 0x315c82 : weaves ? 0x653a83 : beetle ? 0x6d1f35 : acid ? (arcade ? 0x4e8c29 : 0x287d4c) : mantis ? 0x8b2456 : e.boss ? 0x64247e : skitter ? (arcade ? 0x9b283e : 0x9b4b28) : 0x754034;
      const part = (pool: THREE.InstancedMesh, index: number, lx: number, y: number, lz: number, sx: number, sy: number, sz: number, turn = 0) => {
        this.instance(pool, index, e.x + cos * lx * r + sin * lz * r, y * r, e.z - sin * lx * r + cos * lz * r, sx * r, sy * r, sz * r, a + turn);
      };
      const motionRate = skitter ? 22 : mantis ? 7 : acid ? 4 : beetle ? 5 : 9;
      const bob = this.reduced ? 0 : Math.sin(t * motionRate + e.id * 1.73) * (skitter ? .09 : mantis ? .06 : .035);
      const twist = this.reduced ? 0 : Math.sin(t * (motionRate * .63) + e.id) * (mantis ? .08 : .035);
      // Abdomen, narrow thorax and head are separate volumes, not one generic blob.
      const pulse = acid && !this.reduced ? 1 + Math.sin(t * 5 + e.id) * .06 : 1;
      // Read the authoritative attack timer; the pose faces the same locked aim as the shot.
      const charge = spitterWindup ? (this.reduced ? 1 : Math.max(.25, 1 - e.warning / .9)) : 0;
      const swell = pulse + charge * .33;
      part(this.body, count, 0, .58 + bob, -.42, acid ? 1.02 * swell : mantis ? .53 : skitter ? (arcade ? .72 : .58) : .79, acid ? .8 + charge * .22 : skitter ? (arcade ? .43 : .4) : .56, mantis ? 1.2 : skitter ? (arcade ? .88 : .78) : .92, twist);
      this.body.setColorAt(count, this.color.setHex(color));
      part(this.thoraxes, count, 0, .5 + bob * .7, .46, mantis ? .3 : skitter ? (arcade ? .43 : .36) : .5, mantis ? .4 : skitter ? .3 : .4, mantis ? .88 : skitter ? (arcade ? .55 : .46) : .55, -twist * .8);
      this.thoraxes.setColorAt(count, this.color.setHex(flash ? 0xfff3d3 : beetle ? 0x351522 : acid ? 0x17452c : mantis ? 0x3d1437 : skitter ? (arcade ? 0x3e1c33 : 0x542314) : 0x3e2524));
      part(this.heads, count, 0, .57 + bob * 1.15, 1.02, mantis ? .7 : skitter ? .36 : .48, mantis ? .36 : skitter ? .27 : .36, mantis ? .3 : skitter ? .34 : .48, -twist);
      this.heads.setColorAt(count, this.color.setHex(flash ? 0xffffff : beetle ? 0x8e2842 : acid ? 0x58b83d : mantis ? 0xc23567 : skitter ? (arcade ? 0xb64151 : 0xc06b31) : 0xa64f38));
      const coreColor = flash ? 0xffffff : e.boss && bossPhase === 2 ? 0xfff06a : acid ? (e.kind === 'brood' ? 0xd6ff55 : 0x9dff62) : mantis ? 0xff4b55 : e.boss ? 0xf08cff : 0xffbd52;
      part(this.cores, count, 0, e.boss ? .74 : .7, acid ? .82 : .96, e.boss ? .26 : acid ? .18 : .14, e.boss ? .3 : .16, e.boss ? .26 : .14);
      this.cores.setColorAt(count, this.color.setHex(coreColor));
      if (acid) {
        part(this.sacs, sacCount, 0, .86 + charge * .29, -.26, .24 * swell + charge * .18, .2 * swell, .3 * swell + charge * .17);
        this.sacs.setColorAt(sacCount++, this.color.setHex(flash ? 0xffffff : e.kind === 'brood' ? 0xd8ff55 : spitterWindup ? 0xffed93 : 0x75e84e));
      }
      if (beetle || burrows || e.boss) for (let j = 0; j < 4; j++) {
        const side = j % 2 ? 1 : -1, row = Math.floor(j / 2) - .5;
        part(this.spines, spineCount, side * (.32 + Math.abs(row) * .12), .9 + Math.abs(row) * .18, row * .46 - .35, .13, .42, .13, side * .18);
        this.spines.setColorAt(spineCount++, this.color.setHex(flash ? 0xffffff : e.boss ? 0xa95a76 : 0x4a2930));
      }
      for (const side of [-1, 1]) {
        const jaw = mantis || beetle || (arcade && burrows) || (!arcade && e.kind === 'skitter');
        if (jaw) this.instance(this.fangs, fangCount++, e.x + cos * side * r * .2 + sin * r * 1.48, r * .42, e.z - sin * side * r * .2 + cos * r * 1.48, r * (mantis ? .11 : .16), r * (mantis ? .42 : .28), r * .11, a + side * .38, mantis ? -.35 : -.15);
      }
      for (const side of [-1, 1]) {
        // Bright compound eyes remain readable against the dark floor.
        const eyeScale = arcade && skitter ? .065 : .13;
        part(this.eyes, ec, side * (mantis ? .5 : arcade && skitter ? .22 : .3), arcade && skitter ? .68 : .78, 1.27, eyeScale, eyeScale * .92, eyeScale * 1.18);
        this.eyes.setColorAt(ec++, this.color.setHex(mantis ? 0xff4e38 : acid ? 0xbfff43 : e.boss ? 0xe298ff : arcade && skitter ? 0xff6c35 : 0xffb83d));
        // Articulated antennae and inward-facing mandibles, with beetle-sized jaws.
        if (!(arcade && skitter)) {
          part(this.feelers, fc++, side * .4, .67, 1.63, .055, .055, .65, side * .38);
          part(this.feelers, fc++, side * (beetle ? .48 : .28), .4, beetle ? 1.65 : 1.48, beetle ? .17 : .09, .13, beetle ? .85 : .35, -side * .36);
          part(this.feelers, fc++, side * (beetle ? .35 : .23), .4, beetle ? 2.23 : 1.72, .075, .12, beetle ? .36 : .15, side * .8);
        }
        if (arcade && skitter) {
          part(this.elytra, shellCount, side * .31, .64 + bob, -.43, .43, .42, .88, side * -.08);
          this.elytra.setColorAt(shellCount++, this.color.setHex(flash ? 0xfff3d3 : 0xb43950));
          if (!flash && this.shellSeams) {
            part(this.shellSeams, seamCount++, side * .29, .64 + bob, -.34, .432, .424, .05, side * -.08);
          }
        } else if (arcade && burrows) {
          part(this.elytra, shellCount, side * .31, .72 + bob, -.46, .48, .41, .91, side * .13);
          this.elytra.setColorAt(shellCount++, this.color.setHex(flash ? 0xfff3d3 : 0xc46f43));
          if (this.shellSeams) for (const seam of [-.64, -.29]) {
            part(this.shellSeams, seamCount++, side * .31, .72 + bob, seam, .47, .41, .055, side * .13);
          }
        } else if (beetle) {
          part(this.elytra, shellCount, side * (carries && e.warning > 0 ? .67 : .38), .7, -.37, .46, .62, 1.06, carries && e.warning > 0 ? side * .26 : 0);
          this.elytra.setColorAt(shellCount++, this.color.setHex(flash ? 0xfff3d3 : carries ? 0x5188a4 : e.boss ? 0x8d3151 : this.shellSeams ? 0xc63d50 : 0x6d263e));
          if (this.shellSeams) for (const seam of [-.68, -.14]) {
            part(this.shellSeams, seamCount++, side * .38, .7, seam, .43, .635, .052);
          }
        } else if (acid) {
          part(this.elytra, shellCount, side * .74, .69, -.55, .37 * swell, .42 * swell, .63);
          this.elytra.setColorAt(shellCount++, this.color.setHex(flash ? 0xfff3d3 : e.kind === 'brood' ? 0xb7e943 : 0x4dcc55));

        }
      }
      count++;
      for (let j = 0; j < 6; j++) {
        const side = j % 2 ? 1 : -1, row = Math.floor(j / 2) - 1;
        const gait = this.reduced ? 0 : Math.sin(t * (e.kind === 'carapace' ? 5 : 13) + j * 2 + e.id) * .17;
        const claw = mantis && row === 1;
        const legReach = arcade && skitter ? .79 : 1;
        const lx = side * r * (claw ? .85 : legReach), lz = row * r * (claw ? 1.3 : (arcade && skitter ? .58 : .7)) + gait;
        const x = e.x + cos * lx + sin * lz, z = e.z - sin * lx + cos * lz;
        if (arcade) {
          const hipX = side * r * .39, hipZ = row * r * .49;
          const kneeY = r * (claw ? .91 : .52), hipY = r * .42;
          const footX = lx + side * r * (skitter ? .32 : .48), footZ = lz + row * r * (skitter ? .25 : .32);
          this.colonyLegSegment(lc++, e.x, e.z, cos, sin, (hipX + lx) / 2, (hipY + kneeY) / 2, (hipZ + lz) / 2,
            lx - hipX, kneeY - hipY, lz - hipZ, r * (claw ? .24 : skitter ? .22 : .19));
          this.colonyLegSegment(lc++, e.x, e.z, cos, sin, (lx + footX) / 2, (kneeY + r * .08) / 2, (lz + footZ) / 2,
            footX - lx, r * .08 - kneeY, footZ - lz, r * .13);
          continue;
        }
        this.instance(this.legs, lc++, x, r * (claw ? .72 : .32), z, r * (claw ? 1.2 : .9), r * (claw ? .18 : .12), r * .14, a + side * (claw ? -.8 : .35 + row * .35));
        this.instance(this.legs, lc++, x + cos * side * r * .45, r * .13, z - sin * side * r * .45, r * (claw ? .85 : .48), r * .13, r * (claw ? .22 : .13), a - side * (claw ? 1.3 : .5));
      }
      for (let j = 0; j < 3; j++) {
        const dorsal = j - 1;
        const stalkerBlade = mantis && j > 0;
        const spitterCrest = acid && j !== 1;
        const plateY = stalkerBlade ? .58 + Math.abs(dorsal) * .12 : spitterCrest ? .98 : 1.1;
        const plateX = stalkerBlade ? dorsal * .72 : dorsal * .6;
        const plateZ = stalkerBlade ? -.05 : dorsal * .6;
        const plateScale = stalkerBlade ? .26 : spitterCrest ? .3 : .45;
        this.instance(this.plates, pc++, e.x + cos * plateX * r + sin * plateZ * r, plateY * r + bob, e.z - sin * plateX * r + cos * plateZ * r, plateScale * r, r * (stalkerBlade ? .9 : e.boss ? 1.2 : .5), (stalkerBlade ? .18 : spitterCrest ? .32 : .5) * r, a + (stalkerBlade ? (dorsal < 0 ? -.55 : .55) : 0), stalkerBlade ? (dorsal < 0 ? -.35 : .35) : 0);
        this.plates.setColorAt(pc - 1, this.color.setHex(flash ? 0xffffff : stalkerBlade ? 0xc23567 : spitterCrest ? 0x75e84e : e.boss ? 0x8d3151 : 0x4a2930));
      }
      if (e.boss) for (let j = 0; j < 6; j++) {
        const bossPhase = e.hp <= e.maxHp / 2 ? 2 : 1;
        const phasePulse = bossPhase === 2 && !this.reduced ? 1 + Math.sin(t * 9 + j) * .1 : 1;
        const angle = j * Math.PI / 3 + (e.kind === 'sovereign' && !this.reduced ? t * (bossPhase === 2 ? 1.25 : .7) : a);
        const distance = r * (e.kind === 'sovereign' ? (bossPhase === 2 ? 2.25 : 1.85) : (bossPhase === 2 ? 1.35 : 1.1));
        const jaw = e.kind === 'maw';
        this.instance(this.bossParts, bossCount, e.x + Math.sin(angle) * distance, jaw ? .35 : r * (.7 + (bossPhase === 2 ? .1 : 0)), e.z + Math.cos(angle) * distance, r * (jaw ? .18 : .38) * phasePulse, r * .3 * phasePulse, r * (jaw ? .85 : .5), angle);
        this.bossParts.setColorAt(bossCount++, this.color.setHex(e.warning > 0 ? 0xffc36b : bossPhase === 2 ? (e.kind === 'sovereign' ? 0xff3d82 : jaw ? 0xff704f : 0xb9d94a) : e.kind === 'sovereign' ? 0xbb668b : jaw ? 0xd5bc7c : 0x769b43));
      }
    }
    if (this.burrowWarning) {
      this.finish(this.burrowWarning.field, burrowCount);
      this.finish(this.burrowWarning.ring, burrowCount);
      this.finish(this.burrowWarning.icon, burrowCount);
    }
    this.finish(this.insectPaths, pathCount, true); this.finish(this.insectMarkers, markerCount, true);
    this.finish(this.body, count, true); this.finish(this.heads, count, true); this.finish(this.cores, count, true); this.finish(this.fangs, fangCount); this.finish(this.legs, lc); this.finish(this.plates, pc, true); this.finish(this.warnings, wc);
    this.finish(this.bossParts, bossCount, true); this.finish(this.thoraxes, count, true); this.finish(this.feelers, fc); this.finish(this.eyes, ec, true); this.finish(this.elytra, shellCount, true); this.finish(this.spines, spineCount, true); this.finish(this.sacs, sacCount, true);
    this.finish(this.enemyShadows, shadowCount);
    if (this.spitterWings) this.finish(this.spitterWings, wingCount);
    if (this.shellSeams) this.finish(this.shellSeams, seamCount);
    let rc = 0;
    for (const p of s.players) {
      const target = s.enemies.find(e => e.id === p.targetId && e.state === 'ADVANCING');
      if (!target || p.health <= 0 || s.phase !== 'PLAYING') continue;
      const r = target.radius + .35;
      this.instance(this.reticles, rc, target.x, .06, target.z, r, r, r, 0, -Math.PI / 2);
      this.reticles.setColorAt(rc++, this.color.setHex(p.id === 0 ? 0x59eaff : 0xffce70));
    }
    this.finish(this.reticles, rc, true);
    let lines = 0, bc = 0, acidCount = 0;
    const attr = this.trails.geometry.getAttribute('position') as THREE.BufferAttribute;
    const trailColors = this.trails.geometry.getAttribute('color') as THREE.BufferAttribute;
    const segment = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color: number) => {
      const paint = this.color.setHex(color);
      attr.setXYZ(lines, x1, y1, z1); trailColors.setXYZ(lines++, paint.r, paint.g, paint.b);
      attr.setXYZ(lines, x2, y2, z2); trailColors.setXYZ(lines++, paint.r, paint.g, paint.b);
    };
    if (this.industrialArtReady) {
      const currentIds = new Set<number>();
      for (const event of s.events) {
        if (event.kind !== 'shot' || event.playerId === undefined || event.angle === undefined) continue;
        currentIds.add(event.id);
        const barrel = this.barrelPoints[event.playerId];
        if (event.age < .12 && barrel && !this.shotOrigins.has(event.id)) this.shotOrigins.set(event.id, {
          x: barrel.x, y: barrel.y, z: barrel.z,
          dx: barrel.x - event.x - Math.cos(event.angle) * .9,
          dz: barrel.z - event.z - Math.sin(event.angle) * .9,
        });
      }
      for (const id of this.shotOrigins.keys()) if (!currentIds.has(id)) this.shotOrigins.delete(id);
    }
    for (const b of s.projectiles) {
      if (b.hostile && this.acidDrops) {
        const travel = Math.max(0, 5 - b.life) * Math.hypot(b.vx, b.vz);
        // Avoid drawing the tail before fluid has left the insect.
        const length = Math.min(2.25, .62 + travel);
        this.instance(this.acidDrops, acidCount++, b.x, .62, b.z, 1.1, 1, length, Math.atan2(b.vx, b.vz));
        continue;
      }
      const origin = b.shotId === undefined ? undefined : this.shotOrigins.get(b.shotId);
      const age = origin ? Math.max(0, WEAPONS[b.weapon].life - b.life) : 0;
      const blend = 1 - THREE.MathUtils.smoothstep(age, .075, .24);
      const x = b.x + (origin?.dx ?? 0) * blend, z = b.z + (origin?.dz ?? 0) * blend;
      const y = origin ? origin.y : this.industrialArtReady && !b.hostile ? 1.45 : .65;
      const width = b.hostile ? .22 : arcade ? .12 : .09;
      const trailColor = b.hostile ? 0x8cff36 : b.weapon === 'rail' ? 0x55eeff : b.weapon === 'cascade' ? 0xff8833 : arcade ? 0xffe29c : 0xffdda0;
      this.instance(this.bullets, bc, x, y, z, width, .1, arcade ? (b.hostile ? .38 : .39) : width,
        arcade ? Math.atan2(b.vx, b.vz) : 0);
      this.bullets.setColorAt(bc++, this.color.setHex(trailColor));
      if (origin && age <= .06) segment(x, y, z, origin.x, origin.y, origin.z, trailColor);
      else segment(x, y, z, x - b.vx * .016, y, z - b.vz * .016, trailColor);
    }
    for (const p of s.players) {
      // Arcade assisted aiming already has a target ring; keep the line for manual aiming.
      if (p.health <= 0 || (arcade && p.aimMode === 'assisted')) continue;
      segment(p.x, .15, p.z, p.x + Math.cos(p.fireAngle) * 2.7, .15, p.z + Math.sin(p.fireAngle) * 2.7, p.id === 0 ? 0x78e8ff : 0xffce7a);
    }
    attr.needsUpdate = true; trailColors.needsUpdate = true; this.trails.geometry.setDrawRange(0, lines); this.finish(this.bullets, bc, true);
    if (this.acidDrops) this.finish(this.acidDrops, acidCount);
    let ic = 0, genericc = 0, medc = 0, armorc = 0, ammoc = 0, grenadec = 0, detailCount = 0;
    for (const item of s.pickups) {
      const color = item.kind === 'medkit' ? 0xd69aff : item.kind === 'ammo' ? 0xffb84f : item.kind === 'shield' ? 0x61d9ff : item.kind === 'grenade' ? 0xff7b3c : 0xe8d14b;
      if (this.supplyRings) {
        this.instance(this.supplyRings, ic, item.x, .045, item.z, .63, .63, 1, 0, -Math.PI / 2);
        this.supplyRings.setColorAt(ic, this.color.setHex(color));
      }
      if (arcade) {
        const { x, z } = item;
        const detail = (dx: number, y: number, dz: number, width: number, height: number, depth: number, tint: number) => {
          this.instance(this.crosses, detailCount, x + dx, y, z + dz, width, height, depth);
          this.crosses.setColorAt(detailCount++, this.color.setHex(tint));
        };
        switch (item.kind) {
          case 'medkit':
            this.instance(this.dropMedkits, medc++, x, .26, z, .76, .28, .59);
            detail(0, .115, 0, .82, .14, .64, 0x493143);
            detail(0, .413, 0, .125, .03, .385, 0xda4d43);
            detail(0, .415, 0, .385, .03, .125, 0xda4d43);
            break;
          case 'ammo':
            this.instance(this.dropAmmo, ammoc++, x, .15, z, .83, .22, .56);
            for (const offset of [-.25, 0, .25]) detail(offset, .37, 0, .13, .24, .37, 0xffd779);
            break;
          case 'shield':
            this.instance(this.dropArmor, armorc++, x, .37, z, .5, .65, .5);
            detail(0, .094, 0, .55, .13, .54, 0x294359);
            detail(0, .69, 0, .36, .09, .36, 0xb7f5ff);
            detail(0, .44, .244, .16, .22, .05, 0xe1ffff);
            break;
          case 'grenade':
            this.instance(this.dropGrenades, grenadec++, x, .27, z, .24, .25, .24);
            detail(0, .46, 0, .22, .11, .18, 0x49343e);
            detail(.12, .54, 0, .25, .07, .09, 0xffbe75);
            break;
          default:
            this.instance(this.items, genericc, x, .19, z, .63, .28, .63);
            this.items.setColorAt(genericc++, this.color.setHex(color));
            detail(0, .35, 0, .38, .075, .38, 0x48354b);
            detail(0, .4, 0, .18, .04, .27, 0xffdb7b);
        }
        ic++;
        continue;
      }
      if (item.kind === 'medkit') {
        this.instance(this.dropMedkits, medc++, item.x, .42, item.z, .72, .3, .46, .2);
        this.instance(this.crosses, ic * 2, item.x, .62, item.z, .12, .045, .42); this.crosses.setColorAt(ic * 2, this.color.setHex(arcade ? 0xff433e : 0xffffff));
        this.instance(this.crosses, ic * 2 + 1, item.x, .62, item.z, .42, .045, .12); this.crosses.setColorAt(ic * 2 + 1, this.color.setHex(arcade ? 0xff433e : 0xffffff));
      } else if (item.kind === 'ammo') {
        this.instance(this.dropAmmo, ammoc++, item.x, .4, item.z, .62, .35, .45, .12);
        this.instance(this.crosses, ic * 2, item.x - .14, .62, item.z, .08, .05, .34); this.crosses.setColorAt(ic * 2, this.color.setHex(0xffef9a));
        this.instance(this.crosses, ic * 2 + 1, item.x + .14, .62, item.z, .08, .05, .34); this.crosses.setColorAt(ic * 2 + 1, this.color.setHex(0xffef9a));
      } else if (item.kind === 'shield') {
        // Two raised shoulders and vertical straps make this read as a vest,
        // not as a generic energy cube, while remaining instanced and cheap.
        this.instance(this.dropArmor, armorc++, item.x, .38, item.z, .72, .24, .46, .25);
        this.instance(this.crosses, ic * 2, item.x - .24, .63, item.z, .08, .06, .28); this.crosses.setColorAt(ic * 2, this.color.setHex(0xb7f5ff));
        this.instance(this.crosses, ic * 2 + 1, item.x + .24, .63, item.z, .08, .06, .28); this.crosses.setColorAt(ic * 2 + 1, this.color.setHex(0xb7f5ff));
      } else if (item.kind === 'grenade') {
        this.instance(this.dropGrenades, grenadec++, item.x, .48, item.z, .32, .42, .32, .3);
        this.instance(this.crosses, ic * 2, item.x, .76, item.z, .08, .08, .2, .3); this.crosses.setColorAt(ic * 2, this.color.setHex(0xffd26a));
        this.instance(this.crosses, ic * 2 + 1, item.x, .77, item.z, .2, .06, .08, .3); this.crosses.setColorAt(ic * 2 + 1, this.color.setHex(0xffd26a));
      } else {
        const angle = .9;
        this.instance(this.items, genericc, item.x, .4, item.z, .6, .25, .6, .3); this.items.setColorAt(genericc++, this.color.setHex(color));
        this.instance(this.crosses, ic * 2, item.x - .1, .55, item.z, .13, .04, .4, angle); this.crosses.setColorAt(ic * 2, this.color.setHex(0xf2d66b));
        this.instance(this.crosses, ic * 2 + 1, item.x + .1, .55, item.z, .13, .04, .4, -angle); this.crosses.setColorAt(ic * 2 + 1, this.color.setHex(0xf2d66b));
      }
      ic++;
    }
    if (this.supplyRings) this.finish(this.supplyRings, ic, true);
    this.finish(this.items, genericc, true); this.finish(this.dropMedkits, medc); this.finish(this.dropArmor, armorc); this.finish(this.dropAmmo, ammoc); this.finish(this.dropGrenades, grenadec); this.finish(this.crosses, arcade ? detailCount : ic * 2, true);
    let fragmentCount = 0;
    let blastCount = 0; const firing = [false, false], flaming = [false, false];
    for (const event of s.events) {
      if (event.kind === 'kill' && event.id > this.lastEvent) { this.corpses.push({ x: event.x, z: event.z, born: t, id: event.id }); }
      if (event.kind === 'kill' && event.age < .3) {
        // Keep the effect pools visually dense without flooding mobile GPUs
        // when a late wave already contains a large active horde.
        const age = event.age, pieces = this.reduced ? 2 : s.enemies.length > 150 ? 3 : s.enemies.length > 90 ? 4 : 6;
        for (let j = 0; j < pieces; j++) {
          const a = j * Math.PI / 3 + event.id, distance = age * (2.5 + j % 3);
          const size = Math.max(.01, .11 * (1 - age / .3));
          this.instance(this.fragments, fragmentCount, event.x + Math.cos(a) * distance, .2 + Math.sin(age / .3 * Math.PI) * .6, event.z + Math.sin(a) * distance, size, size, size, a + age * 9);
          this.fragments.setColorAt(fragmentCount++, this.color.setHex(j % 2 ? 0xd0b583 : 0x98bd44));
        }
      }
      if (event.kind === 'explosion') { const r = .3 + event.age * 7; this.instance(this.blasts, blastCount++, event.x, .5, event.z, r, .5, r); }
      if (event.kind === 'impact' && event.age < .24) {
        const pieces = this.reduced ? 2 : 4;
        const progress = event.age / .24;
        for (let j = 0; j < pieces; j++) {
          const sparkAngle = event.id * 1.37 + j * Math.PI * 2 / pieces;
          const distance = .12 + progress * (.65 + j * .08);
          this.instance(this.impactSparks, impactCount, event.x + Math.cos(sparkAngle) * distance,
            .24 + Math.sin(progress * Math.PI) * .72, event.z + Math.sin(sparkAngle) * distance,
            .065, .065, .22 * (1 - progress) + .04, sparkAngle);
          this.impactSparks.setColorAt(impactCount++, this.color.setHex(j % 2 ? 0xff5a3d : 0xffc45e));
        }
      }
      if (event.kind === 'shot' && event.age < .06) firing[event.playerId ?? 0] = true;
      if (event.kind === 'flame' && event.age < .15) flaming[event.playerId ?? 0] = true;
      this.lastEvent = Math.max(this.lastEvent, event.id);
    }
    this.finish(this.impactSparks, impactCount, true);
    this.finish(this.fragments, fragmentCount, true);
    this.corpses = this.corpses.filter(c => t - c.born < 18).slice(-80);
    this.corpses.forEach((c, i) => this.instance(this.stains, i, c.x, .018 + i * .0001, c.z, .8, 1, .8, 0, -Math.PI / 2)); this.finish(this.stains, this.remains ? this.corpses.length : 0); this.finish(this.blasts, blastCount);
    let puffCount = 0;
    for (const [i, p] of s.players.entries()) {
      const view = this.marineViews[i];
      const muzzleReach = { machinegun: 1.55, shotgun: 1.48, flame: 1.32, cascade: 1.56, rail: 1.78 }[p.equipped];
      const shot = s.events.find(e => e.playerId === p.id && e.kind === 'shot' && e.age < .06);
      const firedWeapon = shot?.weapon ?? p.equipped;
      const muzzleColor = firedWeapon === 'rail' ? 0x72f5ff : firedWeapon === 'cascade' || firedWeapon === 'flame' ? 0xff8c38 : 0xffdc84;
      const worldReach = this.industrialArtReady ? .91 : muzzleReach * 1.15;
      view.flash.color.setHex(muzzleColor);
      const barrel = this.barrelPoints[i];
      const flashHeight = this.industrialArtReady ? barrel.y : view.armor ? 1.58 : 1.25;
      view.flash.position.set(p.x + Math.cos(p.fireAngle) * worldReach, flashHeight, p.z + Math.sin(p.fireAngle) * worldReach);
      if (this.industrialArtReady) view.flash.position.copy(barrel);
      const flashFade = shot ? Math.max(0, 1 - shot.age / .066) : 0;
      const emitting = p.health > 0 && p.equipped === 'flame' && flaming[i];
      view.flash.intensity = p.health <= 0 ? 0 : firing[i] ? 12 * flashFade : emitting ? 11 : 0;
      if (view.muzzle) {
        view.muzzle.visible = p.health > 0 && firing[i];
        if (this.industrialArtReady) {
          const angle = shot?.angle ?? p.fireAngle;
          view.muzzle.position.copy(barrel);
          view.muzzle.quaternion.copy(this.cameras[i].quaternion);
          view.muzzle.rotateZ(this.paintedMarine ? this.barrelAngles[i]
            : Math.atan2(-Math.sin(angle) * this.groundProjection, Math.cos(angle)));
          view.muzzle.renderOrder = this.spriteDepth(p.z, 3);
          const streak = firedWeapon === 'shotgun' ? .94 : firedWeapon === 'rail' ? 1.1 : .96;
          view.muzzle.scale.set(streak * (.83 + flashFade * .24), firedWeapon === 'shotgun' ? .87 : .74, 1);
          view.muzzle.material.opacity = .38 + flashFade * .62;
          view.muzzle.material.color.setHex(firedWeapon === 'rail' ? 0xb9ebff : 0xffffff);
        } else {
          view.muzzle.position.set(.13, view.armor ? 1.28 : .93, muzzleReach);
          view.muzzle.scale.set(.23, .23, firedWeapon === 'shotgun' ? .72 : firedWeapon === 'rail' ? .82 : .55);
          view.muzzle.material.color.setHex(muzzleColor);
        }
      }
      if (emitting) {
        const cos = Math.cos(p.fireAngle), sin = Math.sin(p.fireAngle);
        const originX = this.industrialArtReady ? barrel.x : p.x + cos * .91;
        const originZ = this.industrialArtReady ? barrel.z : p.z + sin * .91;
        const height = this.industrialArtReady ? barrel.y : flashHeight;
        const block = firstBlockTime(p.x, p.z, p.x + cos * 6, p.z + sin * 6, 0,
          this.arena.halfExtent, this.arena.obstacles);
        const nozzleOffset = (originX - p.x) * cos + (originZ - p.z) * sin;
        const reach = Math.max(0, Math.min(1, block) * 6 - Math.max(0, nozzleOffset));
        const clock = this.reduced ? 0 : t;
        const camera = this.cameras[i];
        const direction = Math.atan2(-sin * this.groundProjection, cos);
        const barrelAngle = this.industrialArtReady ? this.barrelAngles[i] : direction;
        const delta = barrelAngle - direction;
        const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
        const projection = Math.hypot(cos, sin * this.groundProjection);
        const bendX = (Math.cos(barrelAngle) - Math.cos(direction)) * projection;
        const bendY = (Math.sin(barrelAngle) - Math.sin(direction)) * projection;
        const basis = camera.matrixWorld.elements;
        // Staggered puffs travel away from the nozzle and thin at the tip.
        const pieces = this.reduced ? 9 : 14;
        for (let j = 0; j < pieces && reach > .18; j++) {
          const phase = (clock * 3.6 + j / pieces) % 1;
          const distance = reach * (.035 + phase * .9);
          const opening = THREE.MathUtils.smoothstep(distance, .18, 1.45);
          const lead = distance * (1 - opening);
          const spread = Math.sin(j * 2.39996 + clock * 14) * phase * .65 * opening;
          const taper = 1 - THREE.MathUtils.smoothstep(phase, .69, 1) * .65;
          const width = (.39 + phase * .81) * taper * Math.min(1, reach / 1.2);
          this.dummy.position.set(originX + cos * distance - sin * spread + (basis[0] * bendX + basis[4] * bendY) * lead,
            height + phase * .22 * opening + (basis[1] * bendX + basis[5] * bendY) * lead,
            originZ + sin * distance + cos * spread + (basis[2] * bendX + basis[6] * bendY) * lead);
          this.dummy.quaternion.copy(camera.quaternion);
          this.dummy.rotateZ(direction + turn * (1 - opening) + Math.sin(j * 2.7) * .3 * opening);
          this.dummy.scale.set(width * (1.93 - .53 * phase), width, 1);
          this.dummy.updateMatrix();
          this.flamePuffs.setMatrixAt(puffCount, this.dummy.matrix);
          this.flamePuffs.setColorAt(puffCount++, this.color.setHex(phase < .19 ? 0xffca6b : phase < .58 ? 0xff852d : 0xe04722));
        }
      }
      view.shock.visible = p.health > 0 && p.shockAge >= 0; view.shock.position.set(p.shockOrigin.x, .1, p.shockOrigin.z); view.shock.scale.setScalar(Math.max(.01, s.shockRadiusFor(p)));
    }
    this.finish(this.flamePuffs, puffCount, true);
  }
  private finish(pool: THREE.InstancedMesh, count: number, colors = false) { pool.count = count; pool.instanceMatrix.needsUpdate = true; if (colors && pool.instanceColor) pool.instanceColor.needsUpdate = true; }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.colonyLighting?.dispose();
    this.scene.traverse(node => { if (node instanceof THREE.InstancedMesh) node.dispose(); });
    this.geometries.forEach(g => g.dispose()); this.materials.forEach(m => m.dispose()); this.textures.forEach(t => this.releaseTexture(t)); this.scene.clear();
  }
}
