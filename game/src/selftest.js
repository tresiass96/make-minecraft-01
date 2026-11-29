// Skyfall Isles — in-page selftest (?test=1).
// Thirteen checks cover rendering, the world budget, movement, editing,
// the gravity twist, crystal scoring, the void, restart and offline loading.

import { B, WORLD } from './config.js';

const expect = (condition, message) => {
  if (!condition) throw new Error(message);
};

const reset = (game) => {
  game.beginRun();
  game.frozen = true;
  game.cinematic = false;
};

const simulate = (game, seconds, cmd = {}) => {
  const step = 1 / 60;
  const frames = Math.max(1, Math.round(seconds / step));
  for (let i = 0; i < frames; i += 1) game.player.update(step, cmd);
};

export function runSelftest(game) {
  game.frozen = true;
  const results = [];

  const check = (name, fn) => {
    try {
      const detail = fn();
      if (detail === false) throw new Error('returned false');
      results.push({ name, pass: true, detail: typeof detail === 'string' ? detail : 'ok' });
    } catch (error) {
      results.push({ name, pass: false, detail: error?.message ?? String(error) });
    }
  };

  check('WebGL works', () => {
    game.renderer.render();
    const gl = game.renderer.renderer.getContext();
    expect(gl, 'no WebGL context');
    expect(!gl.isContextLost(), 'context lost');
    expect(game.renderer.renderer.domElement.width > 0, 'canvas has no width');
    return `${gl.getParameter(gl.VERSION)}`;
  });

  check('7 islands / ~3190 blocks', () => {
    reset(game);
    expect(game.world.islands.length === WORLD.islandCount, `islands=${game.world.islands.length}`);
    expect(Math.abs(game.world.count() - WORLD.targetBlocks) <= 40, `blocks=${game.world.count()}`);
    return `${game.world.islands.length} islands, ${game.world.count()} blocks`;
  });

  check('10 sky-crystals', () => {
    expect(game.world.crystals.length === 10, `crystals=${game.world.crystals.length}`);
    const tops = game.world.crystals.filter((c) => c.side === 'top').length;
    const unders = game.world.crystals.filter((c) => c.side === 'under').length;
    expect(tops === 6 && unders === 4, `tops=${tops} unders=${unders}`);
    return '6 on tops, 4 hanging under';
  });

  check('walking', () => {
    reset(game);
    const p = game.player;
    p.teleport(game.world.spawn.x, game.world.spawn.y, game.world.spawn.z);
    p.setLook(0, 0);
    const start = { x: p.pos.x, z: p.pos.z };
    simulate(game, 1.0, { forward: true });
    const moved = Math.hypot(p.pos.x - start.x, p.pos.z - start.z);
    expect(moved > 2.0, `moved ${moved.toFixed(2)} blocks`);
    expect(p.onGround, 'left the ground while walking');
    return `walked ${moved.toFixed(2)} blocks`;
  });

  check('placing', () => {
    reset(game);
    const top = game.world.topAt(2, 2);
    expect(top !== null, 'no surface at test column');
    const y = top + 1;
    const placed = game.placeBlockAt(2, y, 2, B.STONE);
    expect(placed, 'placeBlockAt refused');
    expect(game.world.get(2, y, 2) === B.STONE, 'block missing after placement');
    return `placed slate at 2,${y},2`;
  });

  check('mining', () => {
    reset(game);
    const top = game.world.topAt(2, 2);
    const y = top + 1;
    expect(game.placeBlockAt(2, y, 2, B.STONE), 'could not prepare a block to mine');
    const mined = game.mineBlockAt(2, y, 2);
    expect(mined, 'mineBlockAt refused');
    expect(game.world.get(2, y, 2) === B.AIR, 'block still there after mining');
    return 'mined the placed block';
  });

  check('building', () => {
    reset(game);
    const top = game.world.topAt(3, 3);
    expect(top !== null, 'no surface at build column');
    const before = game.world.count();
    for (let h = 1; h <= 3; h += 1) {
      expect(game.placeBlockAt(3, top + h, 3, h === 1 ? B.STONE : B.WOOD), `refused block ${h}`);
    }
    const added = game.world.count() - before;
    expect(added === 3, `added=${added}`);
    return 'built a three-block tower';
  });

  check('flip inverts gravity', () => {
    reset(game);
    game.setGravity(true);
    expect(game.player.gravitySign === 1, `gravitySign=${game.player.gravitySign}`);
    expect(game.player.flipped, 'player.flipped is false');
    expect(!document.getElementById('banner').classList.contains('hidden'), 'banner hidden');
    return 'gravity sign +1, banner shown';
  });

  check('falling up lands on an underside', () => {
    reset(game);
    const column = { x: 0, z: 0 };
    const bottom = game.world.undersideAt(column.x, column.z);
    expect(bottom !== null, 'no underside in column');
    game.player.teleport(column.x + 0.5, bottom - 3.4, column.z + 0.5);
    game.setGravity(true);
    simulate(game, 2.5);
    const expected = bottom - 0.9;
    expect(game.player.onGround, 'never landed');
    expect(Math.abs(game.player.pos.y - expected) < 0.2, `y=${game.player.pos.y.toFixed(2)} want ${expected.toFixed(2)}`);
    expect(game.player.pos.y < bottom, 'not below the island');
    return `landed at y=${game.player.pos.y.toFixed(2)} under block ${bottom}`;
  });

  check('crystal counted', () => {
    reset(game);
    const crystal = game.world.crystals[0];
    game.player.teleport(crystal.x + 0.5, crystal.y + 0.5, crystal.z + 0.5);
    game.collectNearby();
    expect(game.crystalsFound === 1, `count=${game.crystalsFound}`);
    expect(crystal.collected, 'crystal not marked collected');
    expect(game.world.get(crystal.x, crystal.y, crystal.z) === B.AIR, 'crystal block remains');
    expect(document.getElementById('crystal-count').textContent === '1', 'HUD counter did not update');
    return 'counter 1/10, block removed, HUD updated';
  });

  check('void costs a life', () => {
    reset(game);
    const lives = game.lives;
    game.player.teleport(0, WORLD.voidY - 6, 0);
    expect(game.checkVoid(), 'void was not detected');
    expect(game.lives === lives - 1, `lives=${game.lives}`);
    expect(game.player.pos.y > 20, `respawn y=${game.player.pos.y}`);
    return `life ${lives} -> ${game.lives}, respawned at spawn`;
  });

  check('restart works', () => {
    game.crystalsFound = 6;
    game.lives = 1;
    game.timeLeft = 8;
    game.restart();
    game.frozen = true;
    expect(game.state === 'playing', `state=${game.state}`);
    expect(game.crystalsFound === 0, `crystals=${game.crystalsFound}`);
    expect(game.lives === 3, `lives=${game.lives}`);
    expect(game.timeLeft === 300, `time=${game.timeLeft}`);
    expect(game.world.count() === 3190, `blocks=${game.world.count()}`);
    expect(game.world.crystals.every((c) => !c.collected), 'crystals not reset');
    return '0/10, 3 lives, 05:00, fresh world';
  });

  check('zero network requests', () => {
    const remote = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => /^https?:/i.test(name));
    expect(remote.length === 0, `remote resources: ${remote.join(', ')}`);
    expect((window.__remoteRequests || 0) === 0, `fetch/XHR calls: ${window.__remoteRequests}`);
    return `${performance.getEntriesByType('resource').length} local files, 0 remote`;
  });

  const passed = results.filter((r) => r.pass).length;
  const total = results.length;
  const summary = `SELFTEST ${passed}/${total} ${passed === total ? 'PASS' : 'FAIL'}`;

  const panel = document.getElementById('selftest');
  panel.classList.remove('hidden');
  document.getElementById('selftest-summary').textContent = summary;
  document.getElementById('selftest-log').textContent = results
    .map((r, i) => `${String(i + 1).padStart(2, '0')}. ${r.pass ? 'PASS' : 'FAIL'}  ${r.name} — ${r.detail}`)
    .join('\n');

  for (const r of results) console.log(`[selftest] ${r.pass ? 'PASS' : 'FAIL'} ${r.name}: ${r.detail}`);
  console.log(`[selftest] ${summary}`);

  window.__selftest = { passed, total, results, summary };
  return window.__selftest;
}
