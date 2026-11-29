// Skyfall Isles — three.js scene, dusk sky and voxel mesher.
// The world is rendered as two merged meshes (opaque blocks and glowing
// crystals) so a few thousand blocks cost only a couple of draw calls.

import * as THREE from 'three';
import { B, BLOCK_INFO, PLAYER } from './config.js';
import { hash3, makeRng } from './rng.js';

const FACES = [
  { dir: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.86 },
  { dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.76 },
  { dir: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.0 },
  { dir: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.78 },
  { dir: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.93 },
  { dir: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.72 },
];

const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vDir = normalize(world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const SKY_FRAG = `
  varying vec3 vDir;
  void main() {
    float h = clamp(vDir.y, -1.0, 1.0);
    vec3 below = vec3(0.22, 0.17, 0.30);
    vec3 horizon = vec3(0.98, 0.52, 0.36);
    vec3 rose = vec3(0.62, 0.34, 0.48);
    vec3 zenith = vec3(0.08, 0.07, 0.18);
    vec3 col = mix(below, horizon, smoothstep(-0.35, 0.02, h));
    col = mix(col, rose, smoothstep(0.0, 0.22, h));
    col = mix(col, zenith, smoothstep(0.18, 0.85, h));
    vec3 sunDir = normalize(vec3(-0.62, 0.10, -0.78));
    float glow = pow(max(dot(vDir, sunDir), 0.0), 14.0);
    col += vec3(1.0, 0.58, 0.28) * glow * 0.55;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class WorldRenderer {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.domElement.className = 'game-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x3b2f4d, 70, 210);
    this.camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.08, 900);

    this.skyGroup = new THREE.Group();
    this.scene.add(this.skyGroup);
    this.buildSky();
    this.buildLights();
    this.buildCrystals();
    this.world = null;
    this.solidMesh = null;
    this.crystalMesh = null;
    this.time = 0;
    this.resize();
  }

  buildSky() {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(480, 32, 20),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    sky.frustumCulled = false;
    this.skyGroup.add(sky);
    this.sky = sky;

    const rng = makeRng(9173);
    const starPositions = [];
    for (let i = 0; i < 620; i += 1) {
      const y = 0.06 + rng() * 0.94;
      const radius = Math.sqrt(1 - y * y);
      const theta = rng() * Math.PI * 2;
      const scale = 430 + rng() * 30;
      starPositions.push(
        Math.cos(theta) * radius * scale,
        y * scale,
        Math.sin(theta) * radius * scale,
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xfff3dc,
        size: 1.7,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        fog: false,
      }),
    );
    this.stars.frustumCulled = false;
    this.skyGroup.add(this.stars);

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(11, 24, 16),
      new THREE.MeshBasicMaterial({ color: 0xffc07a, fog: false }),
    );
    sun.position.set(-260, 42, -330);
    this.skyGroup.add(sun);

    const sea = new THREE.Mesh(
      new THREE.CircleGeometry(460, 64),
      new THREE.MeshBasicMaterial({ color: 0x6d5a88, transparent: true, opacity: 0.42, fog: false, depthWrite: false }),
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -48;
    this.scene.add(sea);
    this.voidSea = sea;

    const motePositions = [];
    const motes = makeRng(5521);
    for (let i = 0; i < 320; i += 1) {
      motePositions.push((motes() - 0.5) * 120, 4 + motes() * 58, (motes() - 0.5) * 120);
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.Float32BufferAttribute(motePositions, 3));
    this.motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        color: 0xffd9a8,
        size: 0.16,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        sizeAttenuation: true,
        fog: true,
      }),
    );
    this.scene.add(this.motes);
  }

  buildLights() {
    // A broad dusk hemisphere lifts both the grass and the island undersides.
    this.hemi = new THREE.HemisphereLight(0xc4b4ff, 0x7a6390, 1.15);
    this.hemi.position.set(0, 60, 0);
    this.scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0x9b8fb8, 0.5);
    this.scene.add(this.ambient);

    this.sunLight = new THREE.DirectionalLight(0xffb98a, 1.35);
    this.sunLight.position.set(-70, 95, -55);
    this.scene.add(this.sunLight);

    // Cool light from below keeps the signature undersides readable.
    this.fill = new THREE.DirectionalLight(0x8fa6e8, 0.9);
    this.fill.position.set(60, -40, 50);
    this.scene.add(this.fill);
  }

  buildCrystals() {
    this.crystalDecor = new THREE.Group();
    this.scene.add(this.crystalDecor);
    this.crystalLights = [];
  }

  setWorld(world) {
    this.world = world;
    this.rebuild();
  }

  rebuild() {
    const world = this.world;
    if (!world) return;
    if (this.solidMesh) {
      this.scene.remove(this.solidMesh);
      this.solidMesh.geometry.dispose();
    }
    if (this.crystalMesh) {
      this.scene.remove(this.crystalMesh);
      this.crystalMesh.geometry.dispose();
    }
    this.clearCrystalDecor();

    const solid = { pos: [], norm: [], color: [] };
    const crystal = { pos: [], norm: [], color: [] };

    for (const [entry, type] of world.blocks) {
      if (type === B.AIR) continue;
      // Crystals are drawn as faceted shard clusters in addCrystalDecor, not
      // as cube faces: they should read as something you collect, not build.
      if (type === B.CRYSTAL) continue;
      const [x, y, z] = entry.split(',').map(Number);
      const info = BLOCK_INFO[type];
      if (!info) continue;
      const isCrystal = type === B.CRYSTAL;
      const bucket = isCrystal ? crystal : solid;
      const variation = 0.93 + (hash3(x, y, z) % 100) / 100 * 0.11;

      for (const face of FACES) {
        const nx = x + face.dir[0];
        const ny = y + face.dir[1];
        const nz = z + face.dir[2];
        const neighbour = world.get(nx, ny, nz);
        if (isCrystal) {
          if (neighbour !== B.AIR) continue;
        } else if (neighbour !== B.AIR && neighbour !== B.CRYSTAL) {
          continue;
        }

        let base;
        if (isCrystal) base = info.top;
        else if (face.dir[1] === 1) base = info.top;
        else if (face.dir[1] === -1) base = info.bottom;
        else base = info.side;

        const tint = face.shade * variation;
        const r = Math.min(1, base[0] * tint);
        const g = Math.min(1, base[1] * tint);
        const bl = Math.min(1, base[2] * tint);

        const c = face.corners;
        for (const idx of [0, 1, 2, 0, 2, 3]) {
          bucket.pos.push(x + c[idx][0], y + c[idx][1], z + c[idx][2]);
          bucket.norm.push(face.dir[0], face.dir[1], face.dir[2]);
          bucket.color.push(r, g, bl);
        }
      }
    }

    this.solidMesh = this.meshFrom(solid, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.crystalMesh = this.meshFrom(
      crystal,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.96, toneMapped: false }),
    );
    this.scene.add(this.solidMesh);
    this.scene.add(this.crystalMesh);

    this.addCrystalDecor();
  }

  meshFrom(data, material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(data.color, 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    return mesh;
  }

  clearCrystalDecor() {
    for (const child of [...this.crystalDecor.children]) {
      this.crystalDecor.remove(child);
      child.geometry?.dispose();
      child.material?.dispose();
    }
    for (const light of this.crystalLights) this.scene.remove(light);
    this.crystalLights = [];
  }

  addCrystalDecor() {
    if (!this.world) return;
    const shardMat = new THREE.MeshBasicMaterial({ color: 0x8ef4ff, transparent: true, opacity: 0.94, toneMapped: false });
    for (const crystal of this.world.uncollectedCrystals()) {
      const cx = crystal.x + 0.5;
      const cy = crystal.y + 0.5;
      const cz = crystal.z + 0.5;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), shardMat.clone());
      shard.position.set(cx, cy, cz);
      shard.userData.baseY = cy;
      shard.userData.phase = crystal.id * 1.7;
      this.crystalDecor.add(shard);

      // Two smaller shards dangle beside hanging crystals, so an underside
      // reads as a cluster of crystals rather than one lonely cube.
      if (crystal.side === 'under') {
        for (const [ox, oy, oz, size] of [[0.85, -0.5, 0.35, 0.26], [-0.7, -0.7, -0.3, 0.2]]) {
          const drip = new THREE.Mesh(new THREE.OctahedronGeometry(size, 0), shardMat.clone());
          drip.position.set(cx + ox, cy + oy, cz + oz);
          drip.userData.baseY = cy + oy;
          drip.userData.phase = crystal.id * 1.7 + ox * 3;
          this.crystalDecor.add(drip);
        }
      }

      const light = new THREE.PointLight(0x8ef4ff, 3, 9, 2);
      light.position.set(cx, cy, cz);
      this.scene.add(light);
      this.crystalLights.push(light);
    }
  }

  update(dt, time) {
    this.time = time;
    this.crystalDecor.rotation.y = 0;
    for (const shard of this.crystalDecor.children) {
      shard.rotation.y = time * 1.1 + shard.userData.phase;
      shard.rotation.x = Math.sin(time * 0.7 + shard.userData.phase) * 0.25;
      shard.position.y = shard.userData.baseY + Math.sin(time * 1.6 + shard.userData.phase) * 0.08;
    }
    if (this.stars) this.stars.rotation.y = time * 0.004;
    if (this.motes) this.motes.rotation.y = time * 0.012;
    if (this.skyGroup) this.skyGroup.rotation.y = time * 0.003;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  /** Aim the camera from a player-like state. */
  aimCamera(pos, yaw, pitch, gravitySign, eye = PLAYER.eyeOffset) {
    const eyeY = pos.y - gravitySign * eye;
    this.camera.position.set(pos.x, eyeY, pos.z);
    const cp = Math.cos(pitch);
    const dir = new THREE.Vector3(
      Math.sin(yaw) * cp,
      -gravitySign * Math.sin(pitch),
      -Math.cos(yaw) * cp,
    );
    this.camera.up.set(0, -gravitySign, 0);
    this.camera.lookAt(this.camera.position.clone().add(dir));
  }
}
