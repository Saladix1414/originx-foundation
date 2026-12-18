import * as THREE from 'three';
import { CONFIG, type CombatEvent, type GameSimulation } from './GameSimulation.ts';
import { COLONY_REACTOR_COLORS } from './ColonySectors.ts';

const effects = {
  shot: { lifetime: .09, color: 0xffa447, width: 2.15, depth: 1.12, strength: .34 },
  flame: { lifetime: .15, color: 0xff7229, width: 4.5, depth: 2.3, strength: .52 },
  impact: { lifetime: .18, color: 0xff5452, width: 2.5, depth: 2.5, strength: .43 },
  explosion: { lifetime: .37, color: 0xff8a3c, width: 6, depth: 6, strength: .85 },
  shock: { lifetime: .30, color: 0x70bdff, width: 5.4, depth: 5.4, strength: .62 },
  kill: { lifetime: .16, color: 0xfd7e57, width: 1.6, depth: 1.6, strength: .31 },
} as const;
const flashHeight = { shot: 1.08, explosion: .55, impact: .55 } as const;

function profileFor(kind: CombatEvent['kind']) {
  return Object.hasOwn(effects, kind) ? effects[kind as keyof typeof effects] : undefined;
}

/** World-space light spill rendered in two instanced passes, including on mobile. */
export class ColonyLighting {
  private readonly geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private readonly texture: THREE.DataTexture;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly ground: THREE.InstancedMesh;
  private readonly air: THREE.InstancedMesh;
  private readonly transform = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly reduced: boolean;

  constructor(scene: THREE.Scene, obstacleCount: number, reduced: boolean) {
    this.reduced = reduced;
    const size = 64;
    const pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const radius = Math.hypot((x + .5) * 2 / size - 1, (y + .5) * 2 / size - 1);
      const offset = (y * size + x) * 4;
      pixels.fill(255, offset, offset + 3);
      pixels[offset + 3] = Math.round(255 * Math.max(0, 1 - radius * radius) ** 3);
    }
    this.texture = new THREE.DataTexture(pixels, size, size);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture, transparent: true, opacity: .68, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    });
    this.ground = new THREE.InstancedMesh(this.geometry, this.material, obstacleCount + CONFIG.maxEvents);
    this.air = new THREE.InstancedMesh(this.geometry, this.material, CONFIG.maxEvents);
    this.ground.name = 'neon-ground-light';
    this.air.name = 'neon-combat-flash';
    this.ground.renderOrder = -10;
    this.air.renderOrder = 2;
    for (const mesh of [this.ground, this.air]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
    }
  }

  draw(s: GameSimulation) {
    let groundCount = 0;
    let flashCount = 0;
    const reactor = COLONY_REACTOR_COLORS[s.mapPhase % COLONY_REACTOR_COLORS.length];
    for (const [index, obstacle] of s.arena.obstacles.entries()) {
      const freight = obstacle.kind === 'freight';
      const tint = obstacle.kind === 'reactor' ? reactor : freight ? 0xfda04d : 0x57dce5;
      const pulse = this.reduced || freight ? 1 : .90 + .10 * Math.sin(s.elapsed * 1.7 + index);
      const width = obstacle.radius * (freight ? 3.8 : 4.95);
      this.write(this.ground, groundCount++, obstacle.x, .008, obstacle.z + .35,
        width, width * .78, 0, tint, pulse * (freight ? .22 : .30));
    }

    for (const event of s.events) {
      const profile = profileFor(event.kind);
      if (!profile || event.age >= profile.lifetime) continue;
      // Keep shots aligned with the direction recorded at fire time, even if aim changed.
      const angle = event.angle ?? 0;
      const muzzle = event.kind === 'shot' || event.kind === 'flame';
      const reach = event.kind === 'flame' ? 2.7 : muzzle ? 1.45 : 0;
      const x = event.x + Math.cos(angle) * reach;
      const z = event.z + Math.sin(angle) * reach;
      const progress = event.age / profile.lifetime;
      const fade = (1 - progress) ** 2;
      const tint = event.weapon === 'rail' ? 0x69e5ff : profile.color;
      const spread = this.reduced || muzzle ? 1 : .72 + progress * .70;
      const strength = profile.strength * fade * (this.reduced ? .48 : 1);
      this.write(this.ground, groundCount++, x, .012, z,
        profile.width * spread, profile.depth * spread, -angle, tint, strength);

      if (!this.reduced && (event.kind === 'shot' || event.kind === 'explosion' || event.kind === 'impact')) {
        const airStrength = event.kind === 'shot' ? .23 : 1;
        this.write(this.air, flashCount++, x, flashHeight[event.kind], z,
          profile.width * .7, profile.depth * .54, -angle, tint, fade * airStrength);
      }
    }
    this.finish(this.ground, groundCount);
    this.finish(this.air, flashCount);
  }

  private write(mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number,
    width: number, depth: number, angle: number, color: string | number, strength: number) {
    this.transform.position.set(x, y, z);
    this.transform.rotation.y = angle;
    this.transform.scale.set(width, 1, depth);
    this.transform.updateMatrix();
    mesh.setMatrixAt(index, this.transform.matrix);
    mesh.setColorAt(index, this.tint.set(color).multiplyScalar(strength));
  }

  private finish(mesh: THREE.InstancedMesh, count: number) {
    mesh.count = count;
    if (!count) return;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    for (const mesh of [this.ground, this.air]) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    this.material.dispose();
    this.texture.dispose();
    this.geometry.dispose();
  }
}
