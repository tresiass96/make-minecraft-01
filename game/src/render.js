// Rendering: dusk sky, sunset light, chunked block meshes and the crystal sparks.

import * as THREE from 'three';
import { BLOCKS, FACE_SHADE, PALETTE, WORLD } from './config.js';
import { grainAt } from './rng.js';

const SIZE = WORLD.chunk;
const HALF_PI = Math.PI / 2;

const FACES = [
  { shade: FACE_SHADE.top, normal: [0, 1, 0], quad: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { shade: FACE_SHADE.bottom, normal: [0, -1, 0], quad: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { shade: FACE_SHADE.x, normal: [1, 0, 0], quad: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { shade: FACE_SHADE.x, normal: [-1, 0, 0], quad: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { shade: FACE_SHADE.z, normal: [0, 0, 1], quad: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { shade: FACE_SHADE.z, normal: [0, 0, -1], quad: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const TINT = Object.fromEntries(Object.entries(BLOCKS).map(([kind, def]) => [kind, hexToRgb(def.color)]));
const chunkKey = (x, y, z) => `${Math.floor(x / SIZE)},${Math.floor(y / SIZE)},${Math.floor(z / SIZE)}`;

function skyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class View {
  constructor(world, canvas) {
    this.world = world;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    this.scene = new THREE.Scene();
    this.scene.background = skyTexture();
    this.scene.fog = new THREE.Fog(new THREE.Color(PALETTE.fog), 46, 150);

    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 420);
    this.camera.rotation.order = 'YXZ';

    this.scene.add(new THREE.HemisphereLight(0xffd9c0, 0x3a2f55, 1.35));
    const sun = new THREE.DirectionalLight(0xffd2a8, 1.15);
    sun.position.set(38, 52, -24);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x8f7bff, 0.45);
    rim.position.set(-30, -40, 18);
    this.scene.add(rim);

    this.stars = this.makeStars();
    this.scene.add(this.stars);

    this.solidMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

    this.terrain = new THREE.Group();
    this.scene.add(this.terrain);

    this.sparks = new THREE.Group();
    this.scene.add(this.sparks);
    this.sparkMeshes = new Map();

    this.chunks = new Map();
    this.clock = 0;
    this.buildAll();

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    });
  }

  makeStars() {
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = grainAt(i, 7, 3) * Math.PI * 2;
      const b = grainAt(i, 11, 5) * Math.PI - HALF_PI;
      const r = 120 + grainAt(i, 2, 9) * 90;
      positions[i * 3] = Math.cos(a) * Math.cos(b) * r;
      positions[i * 3 + 1] = Math.sin(b) * r;
      positions[i * 3 + 2] = Math.sin(a) * Math.cos(b) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xfff0dd, size: 0.9, sizeAttenuation: true, transparent: true, opacity: 0.75, fog: false });
    return new THREE.Points(geo, mat);
  }

  /** Drop every block mesh and crystal spark, then build afresh. */
  reset() {
    for (const { solid, glow } of this.chunks.values()) {
      this.terrain.remove(solid, glow);
      solid.geometry.dispose();
      glow.geometry.dispose();
    }
    this.chunks.clear();
    for (const mesh of this.sparkMeshes.values()) {
      this.sparks.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.sparkMeshes.clear();
    this.buildAll();
  }

  buildAll() {
    const seen = new Set();
    for (const key of this.world.blocks.keys()) {
      const [x, y, z] = key.split(',').map(Number);
      seen.add(chunkKey(x, y, z));
    }
    for (const key of seen) this.buildChunk(key);
  }

  /** Rebuild the chunks around an edited cell. */
  refresh(x, y, z) {
    const keys = new Set([chunkKey(x, y, z)]);
    for (const d of [-1, 1]) {
      keys.add(chunkKey(x + d, y, z));
      keys.add(chunkKey(x, y + d, z));
      keys.add(chunkKey(x, y, z + d));
    }
    for (const key of keys) if (this.chunks.has(key) || this.chunkHasBlocks(key)) this.buildChunk(key);
  }

  chunkHasBlocks(key) {
    const [cx, cy, cz] = key.split(',').map(Number);
    const x0 = cx * SIZE, y0 = cy * SIZE, z0 = cz * SIZE;
    for (let x = x0; x < x0 + SIZE; x++)
      for (let y = y0; y < y0 + SIZE; y++)
        for (let z = z0; z < z0 + SIZE; z++) if (this.world.solid(x, y, z)) return true;
    return false;
  }

  buildChunk(key) {
    const old = this.chunks.get(key);
    if (old) {
      this.terrain.remove(old.solid, old.glow);
      old.solid.geometry.dispose();
      old.glow.geometry.dispose();
      this.chunks.delete(key);
    }

    const [cx, cy, cz] = key.split(',').map(Number);
    const sx = cx * SIZE, sy = cy * SIZE, sz = cz * SIZE;
    const solid = { pos: [], col: [], nor: [] };
    const glow = { pos: [], col: [], nor: [] };

    for (let x = sx; x < sx + SIZE; x++) {
      for (let y = sy; y < sy + SIZE; y++) {
        for (let z = sz; z < sz + SIZE; z++) {
          const kind = this.world.get(x, y, z);
          if (!kind) continue;
          const tint = TINT[kind];
          const bright = 0.9 + grainAt(x, y, z) * 0.2;
          const bucket = kind === 'crystal' ? glow : solid;

          for (const face of FACES) {
            if (this.world.solid(x + face.normal[0], y + face.normal[1], z + face.normal[2])) continue;
            const shade = face.shade * bright;
            // Two triangles per quad: 0-1-2 and 0-2-3, so the face is solid, not shards.
            for (const index of [0, 1, 2, 0, 2, 3]) {
              const [dx, dy, dz] = face.quad[index];
              bucket.pos.push(x + dx, y + dy, z + dz);
              bucket.nor.push(face.normal[0], face.normal[1], face.normal[2]);
              bucket.col.push(
                Math.min(1, tint[0] * shade),
                Math.min(1, tint[1] * shade),
                Math.min(1, tint[2] * shade),
              );
            }
          }
        }
      }
    }

    const solidMesh = this.meshFrom(solid, this.solidMat);
    const glowMesh = this.meshFrom(glow, this.glowMat);
    this.terrain.add(solidMesh, glowMesh);
    this.chunks.set(key, { solid: solidMesh, glow: glowMesh });
  }

  meshFrom(data, material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = true;
    return mesh;
  }

  addCrystal(x, y, z) {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.78, 0),
      new THREE.MeshBasicMaterial({ color: 0x9feeff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.sparks.add(mesh);
    this.sparkMeshes.set(`${x},${y},${z}`, mesh);
  }

  removeCrystal(x, y, z) {
    const key = `${x},${y},${z}`;
    const mesh = this.sparkMeshes.get(key);
    if (!mesh) return;
    this.sparks.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    this.sparkMeshes.delete(key);
  }

  syncCrystals() {
    for (const p of this.world.crystals ?? []) {
      const key = `${p.x},${p.y},${p.z}`;
      if (this.world.get(p.x, p.y, p.z) === 'crystal' && !this.sparkMeshes.has(key)) this.addCrystal(p.x, p.y, p.z);
    }
  }

  follow(player, dt) {
    const target = player.eyeY;
    this.eye = this.eye === undefined ? target : this.eye + (target - this.eye) * Math.min(1, dt * 14);
    this.camera.position.set(player.pos.x, this.eye, player.pos.z);
    const roll = player.flipped ? Math.PI : 0;
    this.camera.rotation.set(player.pitch, player.yaw, roll);
  }

  placeCamera(pos, yaw, pitch, roll = 0) {
    this.camera.position.copy(pos);
    this.camera.rotation.set(pitch, yaw, roll);
  }

  animate(dt) {
    this.clock += dt;
    for (const mesh of this.sparkMeshes.values()) {
      mesh.rotation.y += dt * 1.4;
      mesh.rotation.x += dt * 0.6;
      mesh.position.y += Math.sin(this.clock * 2 + mesh.position.x) * dt * 0.25;
    }
    this.stars.rotation.y += dt * 0.006;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

export const COLORS = { glow: PALETTE.glow };
