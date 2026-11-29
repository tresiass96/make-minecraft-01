// Skyfall Isles — game loop, screens, HUD and screenshot staging.
// ?shot=cover|play|flip|end sets up a reproducible scene and raises
// window.__shotReady; ?test=1 runs the thirteen in-page checks.

import { B, GAME, PLAYER, PLACEABLE, SEED, UI, WORLD } from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { WorldRenderer } from './render.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { runSelftest } from './selftest.js';

const $ = (id) => document.getElementById(id);

const formatTime = (seconds) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

class SkyfallGame {
  constructor() {
    this.world = new World(SEED);
    this.renderer = new WorldRenderer($('app'));
    this.renderer.setWorld(this.world);
    this.player = new Player(this.world, this.world.spawn);
    this.audio = new GameAudio();
    this.input = new Input(this.renderer.renderer.domElement, {
      onFlip: () => this.flipGravity(),
      onSelect: (slot) => this.selectBlock(slot),
      onMine: () => this.mine(),
      onPlace: () => this.place(),
      onLook: (dx, dy) => this.player.look(dx, dy),
      onLockChange: (locked) => {
        if (locked && this.state === 'playing') this.audio.unlock();
        this.updateHint();
      },
    });

    this.state = 'title';
    this.crystalsFound = 0;
    this.lives = GAME.lives;
    this.timeLeft = GAME.timeLimit;
    this.selected = 0;
    this.frozen = false;
    this.staged = false;
    this.cinematic = true;
    this.toastTimer = null;
    this.last = performance.now();

    this.bindUI();
    this.showTitle();
    window.addEventListener('resize', () => this.renderer.resize());
    requestAnimationFrame((now) => this.frame(now));
  }

  bindUI() {
    $('enter-btn').addEventListener('click', () => this.start());
    $('again-btn').addEventListener('click', () => this.start());
    $('retry-btn').addEventListener('click', () => this.start());

    window.addEventListener('keydown', (event) => {
      if (event.code !== 'Enter') return;
      if (this.state === 'title' || this.state === 'won' || this.state === 'lost') {
        event.preventDefault();
        this.start();
      }
    });
  }

  get flipped() {
    return this.player.flipped;
  }

  screen(name) {
    $('title').classList.toggle('hidden', name !== 'title');
    $('win').classList.toggle('hidden', name !== 'win');
    $('lose').classList.toggle('hidden', name !== 'lose');
    $('hud').classList.toggle('hidden', name !== 'playing');
    $('crosshair').classList.toggle('hidden', name !== 'playing');
  }

  showTitle() {
    this.state = 'title';
    this.cinematic = true;
    this.input.enabled = false;
    this.screen('title');
    $('hint').classList.add('hidden');
    this.updateHud();
  }

  start() {
    this.audio.unlock();
    this.beginRun();
    this.input.requestLock();
  }

  beginRun() {
    document.body.classList.remove('staged');
    this.staged = false;
    this.frozen = false;
    this.world = new World(SEED);
    this.player = new Player(this.world, this.world.spawn);
    this.renderer.setWorld(this.world);
    this.crystalsFound = 0;
    this.lives = GAME.lives;
    this.timeLeft = GAME.timeLimit;
    this.selected = 0;
    this.state = 'playing';
    this.cinematic = false;
    this.input.enabled = true;
    this.input.clear();
    this.screen('playing');
    this.updateHud();
    this.updateHint();
  }

  restart() {
    this.beginRun();
  }

  flipGravity() {
    if (this.state !== 'playing' || this.frozen) return;
    this.player.flip();
    this.audio.flip();
    this.updateHud();
  }

  setGravity(flipped) {
    this.player.setFlipped(flipped);
    this.updateHud();
  }

  selectBlock(slot) {
    if (slot < 0 || slot >= PLACEABLE.length) return;
    this.selected = slot;
    this.updateHud();
  }

  get selectedBlock() {
    return PLACEABLE[this.selected] ?? PLACEABLE[0];
  }

  raycast() {
    const origin = this.player.eyePosition();
    const dir = this.player.lookDir();
    const reach = GAME.reach;
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
    const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
    const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;
    const dx = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
    const dy = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
    const dz = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);
    let tx = stepX === 0 ? Infinity : stepX > 0 ? (x + 1 - origin.x) / dir.x : (x - origin.x) / dir.x;
    let ty = stepY === 0 ? Infinity : stepY > 0 ? (y + 1 - origin.y) / dir.y : (y - origin.y) / dir.y;
    let tz = stepZ === 0 ? Infinity : stepZ > 0 ? (z + 1 - origin.z) / dir.z : (z - origin.z) / dir.z;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    for (let i = 0; i < 96; i += 1) {
      if (this.world.isTargetable(x, y, z)) return { x, y, z, nx, ny, nz };
      if (tx < ty && tx < tz) {
        if (tx > reach) break;
        x += stepX;
        tx += dx;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (ty < tz) {
        if (ty > reach) break;
        y += stepY;
        ty += dy;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        if (tz > reach) break;
        z += stepZ;
        tz += dz;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
    return null;
  }

  intersectsPlayer(bx, by, bz) {
    const box = this.player.box();
    return (
      box.maxX > bx &&
      box.minX < bx + 1 &&
      box.maxY > by &&
      box.minY < by + 1 &&
      box.maxZ > bz &&
      box.minZ < bz + 1
    );
  }

  placeBlockAt(x, y, z, type) {
    if (this.world.get(x, y, z) !== B.AIR) return false;
    if (this.intersectsPlayer(x, y, z)) return false;
    this.world.set(x, y, z, type);
    this.audio.place();
    this.renderer.rebuild();
    return true;
  }

  place() {
    if (this.state !== 'playing' || this.frozen) return;
    const hit = this.raycast();
    if (!hit) return;
    this.placeBlockAt(hit.x + hit.nx, hit.y + hit.ny, hit.z + hit.nz, this.selectedBlock);
  }

  mineBlockAt(x, y, z) {
    const type = this.world.get(x, y, z);
    if (type === B.AIR) return false;
    if (type === B.CRYSTAL) {
      const crystal = this.world.crystals.find((c) => !c.collected && c.x === x && c.y === y && c.z === z);
      if (crystal) return this.collectCrystal(crystal);
      this.world.remove(x, y, z);
      this.renderer.rebuild();
      return true;
    }
    this.world.remove(x, y, z);
    this.audio.mine();
    this.renderer.rebuild();
    return true;
  }

  mine() {
    if (this.state !== 'playing' || this.frozen) return;
    const hit = this.raycast();
    if (!hit) return;
    this.mineBlockAt(hit.x, hit.y, hit.z);
  }

  collectCrystal(crystal, options = {}) {
    if (!crystal || crystal.collected) return false;
    crystal.collected = true;
    this.world.remove(crystal.x, crystal.y, crystal.z);
    this.crystalsFound += 1;
    this.renderer.rebuild();
    if (!options.silent) {
      this.audio.crystal();
      const where = crystal.side === 'under' ? 'from the underside' : `on ${crystal.island}`;
      this.showToast(`<b>Sky-crystal ${this.crystalsFound}/10</b> — ${where}`);
    }
    this.updateHud();
    if (this.crystalsFound >= WORLD.crystalCount) this.win();
    return true;
  }

  collectNearby() {
    const radius = GAME.collectRadius * GAME.collectRadius;
    for (const crystal of this.world.crystals) {
      if (crystal.collected) continue;
      const dx = crystal.x + 0.5 - this.player.pos.x;
      const dy = crystal.y + 0.5 - this.player.pos.y;
      const dz = crystal.z + 0.5 - this.player.pos.z;
      if (dx * dx + dy * dy + dz * dz <= radius) {
        this.collectCrystal(crystal);
        break;
      }
    }
  }

  checkVoid() {
    if (this.state !== 'playing') return false;
    if (this.player.pos.y < WORLD.voidY || this.player.pos.y > WORLD.ceilingY) {
      this.loseLife('void');
      return true;
    }
    return false;
  }

  loseLife(reason) {
    if (this.state !== 'playing') return;
    this.lives -= 1;
    this.audio.hurt();
    this.updateHud();
    if (this.lives <= 0) {
      this.endLose(reason === 'time' ? 'time' : 'void');
      return;
    }
    this.player.reset(this.world.spawn);
    this.player.gravitySign = -1;
    this.showToast(`<b>Life lost</b> — ${this.lives} ${this.lives === 1 ? 'life' : 'lives'} left`);
  }

  endLose(reason) {
    this.state = 'lost';
    this.frozen = false;
    this.cinematic = true;
    this.input.enabled = false;
    this.input.releaseLock();
    this.input.clear();
    this.screen('lose');
    $('hint').classList.add('hidden');
    const byTime = reason === 'time';
    $('lose-kicker').textContent = byTime ? 'The dusk ran out' : 'The void is patient';
    $('lose-title').textContent = byTime ? 'The clock ran out' : 'Fell into the dark';
    $('lose-reason').textContent = byTime
      ? 'Ten crystals needed more sky than five minutes could give.'
      : 'The sky keeps what falls. Mind the edges — the undersides are safer.';
    $('lose-crystals').textContent = `${this.crystalsFound}/10`;
    $('lose-time').textContent = formatTime(this.timeLeft);
    $('lose-lives').textContent = String(Math.max(0, this.lives));
    this.setWideCamera();
    this.audio.lose();
  }

  win() {
    if (this.state === 'won') return;
    this.state = 'won';
    this.frozen = false;
    this.cinematic = true;
    this.input.enabled = false;
    this.input.releaseLock();
    this.input.clear();
    this.screen('win');
    $('hint').classList.add('hidden');
    $('win-crystals').textContent = `${this.crystalsFound}/10`;
    $('win-time').textContent = formatTime(this.timeLeft);
    $('win-lives').textContent = String(this.lives);
    this.setWideCamera();
    this.audio.win();
  }

  setWideCamera() {
    const cam = this.renderer.camera;
    cam.up.set(0, 1, 0);
    cam.position.set(34, 33, 46);
    cam.lookAt(2, 23, 2);
  }

  showToast(html) {
    const toast = $('toast');
    toast.innerHTML = html;
    toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  updateHud() {
    $('crystal-count').textContent = String(this.crystalsFound);
    const pips = $('crystal-pips').children;
    for (let i = 0; i < pips.length; i += 1) pips[i].classList.toggle('lit', i < this.crystalsFound);

    $('lives').innerHTML =
      '<span>♥</span>'.repeat(Math.max(0, this.lives)) +
      '<span class="empty">♡</span>'.repeat(Math.max(0, GAME.lives - this.lives));

    const timer = $('timer');
    timer.textContent = formatTime(this.timeLeft);
    timer.classList.toggle('warn', this.state === 'playing' && this.timeLeft <= UI.timerWarn);

    const banner = $('banner');
    const showBanner = this.state === 'playing' && this.player.flipped;
    banner.classList.toggle('hidden', !showBanner);
    $('crosshair').classList.toggle('flipped', this.player.flipped);

    const slots = $('palette').querySelectorAll('.slot');
    slots.forEach((slot, i) => slot.classList.toggle('active', i === this.selected));
  }

  updateHint() {
    const hint = $('hint');
    const show = this.state === 'playing' && !this.input.locked && !this.staged && !this.frozen;
    hint.classList.toggle('hidden', !show);
  }

  aimAt(target) {
    const eye = this.player.eyePosition();
    const dx = target.x - eye.x;
    const dy = target.y - eye.y;
    const dz = target.z - eye.z;
    const yaw = Math.atan2(dx, -dz);
    const pitch = Math.atan2(-this.player.gravitySign * dy, Math.hypot(dx, dz));
    this.player.setLook(yaw, pitch);
  }

  updateCamera(time) {
    if (this.state === 'playing' && !this.cinematic) {
      this.renderer.aimCamera(
        this.player.pos,
        this.player.yaw,
        this.player.pitch,
        this.player.gravitySign,
      );
      return;
    }
    const cam = this.renderer.camera;
    cam.up.set(0, 1, 0);
    const angle = 0.64 + (this.frozen ? 0 : Math.sin(time * 0.08) * 0.05);
    cam.position.set(Math.sin(angle) * 60, 34, Math.cos(angle) * 60);
    cam.lookAt(1, 23, 1);
  }

  frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const time = now / 1000;

    if (this.state === 'playing' && !this.frozen) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.endLose('time');
      } else {
        this.player.update(dt, this.input.move());
        this.collectNearby();
        this.checkVoid();
        this.updateHud();
        this.updateHint();
      }
    }

    this.updateCamera(time);
    this.renderer.update(dt, time);
    this.renderer.render();
    requestAnimationFrame((next) => this.frame(next));
  }

  /** Stage one of the four screenshots without pointer lock or user input. */
  setupShot(name) {
    const shot = name === 'start' ? 'cover' : name;
    this.staged = true;
    document.body.classList.add('staged');
    this.frozen = true;

    if (shot === 'cover') {
      this.beginRun();
      this.frozen = true;
      this.staged = true;
      this.state = 'title';
      this.cinematic = true;
      this.screen('title');
      $('hint').classList.add('hidden');
      this.updateCamera(0);
      return shot;
    }

    this.beginRun();
    this.frozen = true;
    this.staged = true;
    document.body.classList.add('staged');

    if (shot === 'play') {
      for (const id of [1, 2, 3]) {
        const crystal = this.world.crystals[id];
        if (crystal) {
          crystal.collected = true;
          this.world.remove(crystal.x, crystal.y, crystal.z);
        }
      }
      this.crystalsFound = 3;
      this.timeLeft = 213;

      // A small placed platform on the east lip shows building in action.
      const top = this.world.topAt(6, 4) ?? 24;
      this.world.set(6, top + 1, 4, B.STONE);
      this.world.set(6, top + 1, 5, B.STONE);
      this.world.set(6, top + 2, 4, B.WOOD);
      this.renderer.rebuild();

      this.player.teleport(0.5, this.world.spawn.y, 6.0);
      this.aimAt({ x: 10, y: 27, z: 2 });
      this.cinematic = false;
      this.updateHud();
      this.updateCamera(0);
      return shot;
    }

    if (shot === 'flip') {
      for (const id of [0, 1, 2, 3, 4]) {
        const crystal = this.world.crystals[id];
        if (crystal) {
          crystal.collected = true;
          this.world.remove(crystal.x, crystal.y, crystal.z);
        }
      }
      this.crystalsFound = 5;
      this.timeLeft = 180;
      this.renderer.rebuild();

      this.player.setFlipped(true);
      const underside = this.world.undersideAt(1, 18) ?? 15;
      this.player.teleport(1.5, underside - PLAYER.halfHeight - 0.002, 18.5);
      this.player.onGround = true;
      this.aimAt({ x: 10, y: 15.6, z: 18.5 });
      this.cinematic = false;
      this.updateHud();
      this.updateCamera(0);
      return shot;
    }

    if (shot === 'end') {
      for (const crystal of [...this.world.crystals]) this.collectCrystal(crystal, { silent: true });
      this.timeLeft = 96;
      $('win-time').textContent = formatTime(96);
      $('win-crystals').textContent = '10/10';
      $('win-lives').textContent = '3';
      this.state = 'won';
      this.cinematic = true;
      this.screen('win');
      $('hint').classList.add('hidden');
      this.updateCamera(0);
      return shot;
    }

    return 'play';
  }

  prepareTest() {
    this.beginRun();
    this.frozen = true;
    this.staged = true;
    document.body.classList.add('staged');
    $('hint').classList.add('hidden');
  }
}

const game = new SkyfallGame();
window.__game = game;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const test = params.get('test');

if (test === '1') {
  game.prepareTest();
  requestAnimationFrame(() => {
    game.renderer.render();
    runSelftest(game);
  });
} else if (shot) {
  game.setupShot(shot);
  let frames = 0;
  const mark = () => {
    frames += 1;
    if (frames >= 3) {
      window.__shotReady = true;
    } else {
      requestAnimationFrame(mark);
    }
  };
  requestAnimationFrame(mark);
}

window.__skyfall = { formatTime };
