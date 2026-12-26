import { laserPath } from '../js/core/moon.js';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../js/core/game.js';
import { floorY } from '../js/core/physics.js';
import { makeCards, kinds, slots } from '../js/core/cards.js';
import { analyze, keepBest, nextEvolution } from '../js/core/stats.js';
import { spawnBoss, bossOf, weakSpot } from '../js/core/boss.js';
import { judge, makeDice, rollDice, takeDice, rollAgain, canAgain, tripleOdds } from '../js/core/dice.js';
const j = f => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const cfg = Object.fromEntries(['balance', 'waves', 'abilities', 'synergies', 'evolutions', 'dice', 'boss', 'story', 'weapons', 'traits', 'moon', 'chapters'].map(f => [f, j(f)])), c = Object.assign(cfg.balance, { continues: 0 }), DT = 1 / 60;
// 카드와 보너스 판을 자동으로 넘기며 한 걸음 진행
const go = (g, dt = DT) => { if (g.phase === 'card') g.pick(g.rng.int(0, g.cards.list.length - 1)); if (g.phase === 'dice') { rollDice(g); takeDice(g); } g.step(dt); };

test('공은 전장을 벗어나거나 몬스터 안에 머물지 않는다', () => {
  let n = 0, bad = 0;
  for (let s = 1; s <= 40; s++) {
    const g = new Game(cfg, s); let t = 0;
    while (g.phase !== 'over' && t < 90) {
      if (Math.round(t * 60) % 40 === 0) { g.moveTo(g.rng.next() * 364); g.point = g.rng.next() < .5 ? { x: g.rng.next() * 364, y: g.rng.next() * 400 } : null; }
      go(g); t += DT;
      for (const b of g.balls) if (b.s === 'fly') {
        n++;
        assert.ok(b.x >= c.ballRadius - .01 && b.x <= 364 - c.ballRadius + .01 && b.y >= c.ballRadius - .01 && b.y <= floorY(c) + .01);
        assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - 1) < 1e-6);
        assert.ok(b.t <= c.maxFlight + DT);
        if (!b.in?.length && b.t > 0 && g.mobs.some(m => Math.abs(b.x - m.x) < (m.hw || c.monsterHalf) - 3 && Math.abs(b.y - m.y) < (m.hh || c.monsterHalf) - 3)) bad++;
      }
    }
  }
  console.log('검사한 공 위치', n, '틈에 낀 순간', bad);
  assert.ok(bad / n < .0005, '공이 몬스터 안에 너무 자주 끼임');
});
test('같은 시드와 같은 조작은 같은 결과', () => {
  const r = () => { const g = new Game(cfg, 7); for (let i = 0; i < 2400; i++) { if (i % 90 === 0) g.moveTo((i * 37) % 364); go(g); } return JSON.stringify(g.save()); };
  assert.equal(r(), r());
});
test('여럿이 함께 넘어와도 체력은 1 감소, 0이면 종료', () => {
  const g = new Game(cfg, 1);
  for (let n = 2; n >= 0; n--) {
    g.balls = []; g.safe = 0; g.mobs = [0, 1, 2].map(i => ({ id: 900 + i, x: 100 + i * 52, y: 445, hp: 9, max: 20, w: 1 }));
    g.step(DT); assert.equal(g.hp, n); assert.equal(g.mobs.filter(m => m.id >= 900).length, 0);
  }
  assert.equal(g.phase, 'over');
});
test('직접 받은 공은 달빛탄, 놓친 공은 굴러와 보통 공이 된다', () => {
  const g = new Game(cfg, 1); g.mobs = []; g.cool = 9; g.balls = [{ x: g.x, y: 400, vx: 0, vy: 1, s: 'fly', t: 0, moon: false }, { x: 30, y: 400, vx: 0, vy: 1, s: 'fly', t: 0, moon: true }];
  for (let i = 0; i < 20; i++) g.step(DT);
  assert.deepEqual([g.balls[0].s, g.balls[0].moon, g.balls[1].s, g.balls[1].moon], ['ready', true, 'roll', false]);
  for (let i = 0; i < 180; i++) g.step(DT);
  assert.equal(g.balls[1].s, 'ready');
});
test('콤보 배율은 3배에서 멈추고 시간이 지나면 끊긴다', () => {
  const g = new Game(cfg, 1), gains = [];
  for (let i = 0; i < 30; i++) { const s = g.score; g.hurt({ id: 1, x: 0, y: 0, hp: 10, max: 20, w: 1, psn: 0 }, 10); gains.push(g.score - s); }
  assert.deepEqual([gains[0], gains[1], gains[20], gains[29]], [10, 11, 30, 30]);
  g.mobs = []; g.balls = []; g.gems = []; for (let i = 0; i < 80; i++) g.step(DT); assert.equal(g.combo, 0);
});
test('20초마다 웨이브와 공이 늘고, 대형마다 빈칸이 있다', () => {
  const g = new Game(cfg, 3); g.hp = 99; for (let i = 0; g.wave < 2 && i < 4000; i++) { g.gems = []; go(g); }
  assert.ok(Math.abs(g.time - 20) < .05); assert.equal(g.balls.length, c.startBalls + c.ballsPerWave);
  for (const f of Object.values(cfg.waves.formations)) for (const r of f) { assert.equal(r.length, 7); assert.ok(r.includes('.') && r.includes('x')); }
  for (const s of cfg.waves.stages) for (const n of s.sets) assert.ok(cfg.waves.formations[n]);
});
test('전장이 비면 다음 무리가 빨리 내려온다', () => {
  const g = new Game(cfg, 2); g.balls = []; g.mobs = []; for (let i = 0; i < 180; i++) g.step(DT); assert.ok(Math.max(...g.mobs.map(m => m.y)) >= c.rushUntil);
});
test('저장 후 불러오면 이어진다', () => {
  const g = new Game(cfg, 5), h = new Game(cfg, 9); for (let i = 0; i < 900; i++) go(g); h.load(g.save());
  for (let i = 0; i < 900; i++) { go(g); go(h); } assert.equal(JSON.stringify(g.save()), JSON.stringify(h.save()));
});
test('보석을 모으면 레벨이 오르고 카드 3장이 나온다', () => {
  const g = new Game(cfg, 4); g.xp = g.needXp - 1; g.gems = [{ x: g.x, y: 480, t: 0 }]; g.step(DT);
  assert.equal(g.phase, 'card'); assert.equal(g.level, 2); assert.equal(g.cards.list.length, 3); assert.equal(new Set(g.cards.list.map(v => v.id)).size, 3);
  const t = g.time; g.step(DT); assert.equal(g.time, t, '고르는 동안 전투가 멈춰야 함');
  assert.ok(g.reroll()); assert.ok(!g.reroll()); g.pick(0); assert.equal(g.phase, 'play');
});
test('능력은 정해진 수까지, 3레벨 둘은 진화해 한 칸이 된다', () => {
  const g = new Game(cfg, 4); g.owned = { split: 3, blast: 3, poison: 1, bolt: 1, missile: 1 };
  let list = makeCards(g); assert.equal(list[0].id, 'comet'); assert.ok(!list.some(v => ['pierce', 'balls', 'blade', 'orbit', 'meteor'].includes(v.id)));
  g.phase = 'card'; g.cards = { list }; g.pick(0); assert.deepEqual(slots(g).map(v => v.id), ['comet', 'poison', 'bolt', 'missile']); assert.equal(kinds(g), 4);
  for (let i = 0; i < 30; i++) assert.ok(!makeCards(g).some(v => ['split', 'blast', 'comet'].includes(v.id)));
});
test('관통, 폭발, 중독이 규칙대로 작동한다', () => {
  const mob = (id, x, y, hp = 100) => ({ id, x, y, hp, max: 100, w: 1, psn: 0 });
  let g = new Game(cfg, 1); g.owned = { pierce: 1 }; g.balls = [{ x: 182, y: 300, vx: 0, vy: -1, s: 'fly', t: 0, in: [], pierce: 1 }]; g.mobs = [mob(1, 182, 240), mob(2, 182, 188)]; g.cool = 99;
  for (let i = 0; i < 18; i++) g.step(DT); assert.deepEqual(g.mobs.map(m => m.hp).slice(0, 2), [90, 90]); assert.ok(g.balls[0].vy > 0);
  g = new Game(cfg, 1); g.owned = { blast: 3 }; const a = mob(1, 182, 200, 5), b = mob(2, 234, 200), d = mob(3, 338, 200); g.mobs = [a, b, d]; g.hurt(a, 5); assert.deepEqual([b.hp, d.hp], [50, 100]);
  g = new Game(cfg, 1); g.owned = { poison: 1 }; g.balls = []; const p = mob(1, 182, 200); p.psn = 3; g.mobs = [p]; for (let i = 0; i < 61; i++) g.step(DT); assert.equal(p.hp, 94);
});
test('주사위: 판정과 확률', () => {
  assert.deepEqual([judge([3, 3, 3]), judge([5, 2, 5]), judge([1, 4, 6])].map(v => [v.kind, v.n]), [['triple', 3], ['pair', 5], ['none', 0]]);
  const hit = { none: 0, pair: 0, triple: 0 }, g = new Game(cfg, 1), N = 60000;
  for (let i = 0; i < N; i++) { g.dice = makeDice(); g.uniq = []; hit[rollDice(g).kind]++; }
  assert.ok(Math.abs(hit.pair / N - 90 / 216) < .01 && Math.abs(hit.triple / N - 6 / 216) < .004);
});
test('주사위 보상이 모두 적용되고, 가진 초유니크는 다시 나오지 않는다', () => {
  const give = (g, kind, n) => { g.phase = 'dice'; g.dice = { state: 'rolled', kind, n, faces: [n, n, n], reward: cfg.dice[kind][n - 1] }; takeDice(g); };
  let g = new Game(cfg, 2); const n = g.balls.length; g.owned = { split: 1 };
  give(g, 'pair', 1); assert.equal(g.balls.length, n + 3); g.hp = 2; give(g, 'pair', 2); assert.equal(g.hp, 3); give(g, 'pair', 3); assert.equal(g.phase, 'card'); g.pick(0); assert.equal(g.owned.split, 2);
  give(g, 'pair', 4); assert.ok(g.magnet > c.gemMagnet); give(g, 'pair', 5); assert.equal(g.rerolls, 3); give(g, 'pair', 6); assert.equal(g.balls.filter(b => b.gold).length, 1);
  give(g, 'triple', 2); assert.equal(g.balls.length, (n + 3) * 2);
  g.dice = makeDice(); g.uniq = ['sword', 'twin', 'sand', 'spark', 'phoenix']; let k = 0; while (k++ < 3000) { g.dice = makeDice(); if (rollDice(g).kind === 'triple') { assert.equal(g.dice.reward.id, 'judge'); break; } }
  g = new Game(cfg, 2); g.uniq = ['phoenix']; g.hp = 1; g.mobs = [{ id: 1, x: 100, y: 450, hp: 9, max: 9, w: 1, psn: 0 }]; g.step(DT); assert.deepEqual([g.hp, g.phase, g.reborn], [3, 'play', true]);
  g.safe = 0; g.hp = 1; g.mobs = [{ id: 1, x: 100, y: 450, hp: 9, max: 9, w: 1, psn: 0 }]; g.step(DT); assert.equal(g.phase, 'over');
  g = new Game(cfg, 2); g.uniq = ['judge']; g.balls = []; g.judgeT = 0; g.mobs = [{ id: 1, x: 100, y: 300, hp: 100, max: 100, w: 1, psn: 0 }]; g.step(DT); assert.equal(g.mobs[0].hp, 80);
});
test('수동 조작: 앞뒤 이동 범위, 손 조준, 몬스터 접촉', () => {
  const g = new Game(cfg, 2); g.setManual(true); g.balls = []; g.mobs = []; g.untilRow = 1e6; g.setStick(0, -1); for (let i = 0; i < 180; i++) g.step(DT);
  assert.equal(g.y, c.heroTop); g.setStick(-3, 4); assert.ok(Math.abs(Math.hypot(g.stick.x, g.stick.y) - 1) < 1e-9); for (let i = 0; i < 240; i++) g.step(DT); assert.deepEqual([g.x, g.y], [26, g.home]);
  g.setHand(2); g.step(1); assert.ok(Math.abs(g.aim - 2) < 1e-9); g.setHand(-2.9); assert.ok(g.hand > 2.9); g.setHand(-.2); assert.ok(g.hand < .3);
  g.setStick(0, 0); g.y = 300; g.mobs = [{ id: 1, x: 26, y: 290, hp: 9, max: 9, w: 1, psn: 0 }]; g.step(DT); assert.equal(g.hp, 2); assert.ok(g.y >= 369); g.step(DT); assert.equal(g.hp, 2);
  g.mobs = []; g.setManual(false); for (let i = 0; i < 60; i++) g.step(DT); assert.equal(g.y, g.home);
});
test('한 번 더 굴리기: 고른 주사위만 바뀌고 한 판에 한 번', () => {
  const g = new Game(cfg, 5); let three = 0; const N = 40000;
  for (let i = 0; i < N; i++) {
    g.rerolls = 1; g.uniq = []; g.dice = makeDice(); rollDice(g); const old = [...g.dice.faces];
    if (canAgain(g)) { const p = [...g.dice.pick]; assert.ok(p.length === (g.dice.kind === 'pair' ? 1 : 2)); assert.ok(Math.abs(tripleOdds(g.dice, cfg.dice.luck) - (p.length === 1 ? 1 / 3 : 1 / 9)) < 1e-9); rollAgain(g); old.forEach((v, k) => p.includes(k) || assert.equal(v, g.dice.faces[k])); assert.equal(g.rerolls, 0); g.rerolls = 5; assert.equal(rollAgain(g), null); }
    if (g.dice.kind === 'triple') three++;
  }
  assert.ok(Math.abs(three / N - (1 / 36 + 90 / 216 / 3 + 120 / 216 / 9)) < .008, String(three / N));
});
test('받아치기: 스틱을 튕긴 직후에만, 5배 피해로 되돌아간다', () => {
  const g = new Game(cfg, 2); g.setManual(true); g.mobs = []; g.untilRow = 1e6; g.cool = 99; g.setHand(Math.PI / 2); g.aim = Math.PI / 2;
  const put = () => { g.balls = [{ x: g.x, y: g.y - 40, vx: 0, vy: 1, s: 'fly', t: 0, moon: false }]; };
  put(); g.setStick(0, -1); for (let i = 0; i < 4; i++) g.step(DT); assert.ok(g.balls[0].smash && g.balls[0].vy < 0 && g.balls[0].s === 'fly');
  for (let i = 0; i < 40; i++) { g.balls = []; g.step(DT); } put(); for (let i = 0; i < 4; i++) g.step(DT); assert.equal(g.balls[0].s, 'ready', '계속 밀고 있으면 일반 받기');
  const m = { id: 1, x: 100, y: 200, hp: 500, max: 500, w: 1, psn: 0 }; g.strike(m, { x: 100, y: 230, moon: true, smash: true, t: 1 }); assert.equal(m.hp, 450);
});
test('보스: 등장, 약점, 되받아친 탄, 승리와 패배', () => {
  const mk = () => { const g = new Game(cfg, 3); g.wave = 10; g.balls = []; spawnBoss(g); return g; };
  let g = mk(), m = bossOf(g); for (let i = 0; i < 60 * 9; i++) { g.safe = 9; g.step(DT); } assert.ok(m.y > 80 && m.y < 130); assert.ok(g.mobs.length >= 3); assert.equal(g.wave, 10);
  assert.equal(weakSpot(m), null); m.hp = m.max * .4; g.step(DT); const w = weakSpot(m); assert.ok(w); const hp = m.hp; g.strike(m, { x: w.x, y: w.y + 30, t: 1 }); assert.equal(m.hp, hp - 20);
  g.shots = [{ id: 1, x: g.x, y: g.y - 30, vx: 0, vy: 1 }]; g.swing = .24; const h2 = m.hp; for (let i = 0; i < 90; i++) { g.safe = 9; g.step(DT); } assert.ok(m.hp <= h2 - m.max * cfg.boss.reflectRate);
  g = mk(); m = bossOf(g); m.y = 60; m.roof = true; g.cool = 99; g.balls = [{ x: 100, y: 12, vx: 1, vy: 0, s: 'fly', t: 0 }]; for (let i = 0; i < 40; i++) { g.step(DT); assert.ok(g.balls[0].x < m.x - m.hw + 2, '막힌 틈으로 들어감'); }
  g = mk(); m = bossOf(g); g.safe = 0; g.swing = 0; g.hp = 3; g.shots = [{ id: 1, x: g.x, y: g.y - 20, vx: 0, vy: 1 }]; g.step(DT); assert.equal(g.hp, 2);
  g.continues = 2; const sc = g.score; g.hurt(m, 1e9, 'ball'); assert.equal(g.phase, 'finale'); assert.ok(!g.won); const tt = g.time; g.step(DT); assert.equal(g.time, tt); g.lastShot(); assert.ok(!g.won && g.phase === 'clear'); assert.equal(g.score - sc, cfg.boss.score);
  g = mk(); bossOf(g).y = 420; g.step(DT); assert.ok(!g.won && g.phase === 'over');
  g = mk(); g.uniq = ['phoenix']; bossOf(g).y = 420; g.step(DT); assert.equal(g.phase, 'play'); assert.equal(bossOf(g).y, cfg.boss.enterY);
});
test('이어하기 3번: 체력과 진행이 이어지고, 다 쓰면 끝난다', () => {
  const three = { ...cfg, balance: { ...c, continues: 3 } }, g = new Game(three, 4); g.owned = { split: 2 }; g.score = 777; g.balls = [];
  for (let n = 2; n >= 0; n--) {
    g.safe = 0; g.hp = 1; g.mobs = [{ id: 1, x: 100, y: 450, hp: 9, max: 9, w: 1, psn: 0 }, { id: 2, x: 200, y: 400, hp: 9, max: 9, w: 1, psn: 0 }, { id: 3, x: 200, y: 90, hp: 9, max: 9, w: 1, psn: 0 }];
    g.step(DT); assert.equal(g.phase, 'down'); const t = g.time; g.step(DT); assert.equal(g.time, t);
    assert.ok(g.revive()); assert.deepEqual([g.phase, g.hp, g.continues, g.score, g.owned.split], ['play', 3, n, 777, 2]); assert.deepEqual(g.mobs.map(m => m.id), [3]);
  }
  g.safe = 0; g.hp = 1; g.mobs = [{ id: 1, x: 100, y: 450, hp: 9, max: 9, w: 1, psn: 0 }]; g.step(DT); assert.equal(g.phase, 'over'); assert.equal(g.revive(), false);
  const b = new Game(three, 3); b.wave = 10; b.balls = []; spawnBoss(b); bossOf(b).y = 420; bossOf(b).hp = 500; b.step(DT); assert.equal(b.phase, 'down'); b.revive(); assert.deepEqual([bossOf(b).y, bossOf(b).hp], [cfg.boss.enterY, 500]);
});
test('자동 무기: 미사일, 별비, 칼날, 등불이 피해를 주고 탄을 막는다', () => {
  const run = (owned, evolved = [], sec = 4) => { const g = new Game(cfg, 6); g.balls = []; g.owned = owned; g.evolved = evolved; g.untilRow = 1e6; g.swarmT = 1e6; g.mobs = [0, 1, 2].map(i => ({ id: 800 + i, x: 80 + i * 100, y: 300, hp: 1e5, max: 1e5, w: 1, psn: 0 })); for (let i = 0; i < sec * 60; i++) g.step(DT); return { lost: g.mobs.reduce((a, m) => a + m.max - m.hp, 0), g }; };
  for (const o of [{ missile: 1 }, { meteor: 1 }, { blade: 1 }]) assert.ok(run(o).lost > 60, JSON.stringify(o));
  assert.ok(run({ missile: 3, meteor: 3 }, ['barrage']).lost > run({ missile: 3, meteor: 3 }).lost); assert.ok(run({ blade: 3, orbit: 3 }, ['cyclone']).lost > 500);
  const { g } = run({ orbit: 3 }, [], 1), o = g.orbs[0]; g.shots = [{ id: 1, x: o.x, y: o.y, vx: 0, vy: 0 }]; g.step(DT); assert.equal(g.shots.length, 0); assert.ok(g.proj.length < 60);
});
test('박쥐 떼는 룬을 넘어도 체력을 깎지 않고 보석을 준다', () => {
  const g = new Game(cfg, 8); g.wave = 3; g.balls = []; g.mobs = []; g.untilRow = 1e6; g.swarmT = 0; g.step(DT); const n = g.mobs.length; assert.ok(n >= 10 && g.mobs.every(m => m.small));
  g.hurt(g.mobs[0], 1e6); assert.equal(g.gems.length, 1); g.gems = []; g.swarmT = 1e6; for (let i = 0; i < 60 * 14; i++) { g.untilRow = 1e6; g.step(DT); } assert.equal(g.hp, 3); assert.equal(g.mobs.length, 0);
});
test('조합 분석: 실제로 깎은 체력만 모으고, 능력별로 나눈다', () => {
  const g = new Game(cfg, 6), mob = (id, hp) => ({ id, x: 100, y: 200, hp, max: hp, w: 1, psn: 0 });
  g.hurt(mob(1, 50), 1000, 'missile'); g.hurt(mob(2, 100), 30, 'star'); g.strike(mob(3, 100), { x: 0, y: 0, t: 1, small: true }); g.strike(mob(4, 100), { x: 0, y: 0, t: 1, moon: true });
  let a = analyze(g); assert.deepEqual(Object.fromEntries(a.rows.map(r => [r.id, [r.sum, r.kills]])), { missile: [50, 1], meteor: [30, 0], moon: [30, 0], split: [5, 0] }); assert.equal(a.total, 115); assert.ok(Math.abs(a.rows.reduce((x, r) => x + r.share, 0) - 1) < 1e-9);
  g.owned = { missile: 3, meteor: 3, split: 2 }; g.evolved = ['barrage']; g.hurt(mob(5, 100), 40, 'star'); assert.equal(analyze(g).rows.find(r => r.id === 'barrage').sum, 40);
  assert.equal(nextEvolution(g).id, 'comet');
  let list = keepBest([], g); assert.equal(list.length, 1); assert.equal(list[0].key, 'barrage+split'); assert.equal(keepBest(list, g).length, 1); g.power5 = [1e6]; assert.equal(keepBest(list, g)[0].peak, 50000);
});
test('한 판 전체에서 모은 피해가 줄어든 체력과 같다', () => {
  const g = new Game(cfg, 12); g.hp = 99; let born = 0; const seen = new Map();
  for (let i = 0; i < 60 * 70; i++) { go(g); for (const m of g.mobs) seen.set(m.id, m); }
  const lost = [...seen.values()].reduce((a, m) => a + m.max - Math.max(0, m.hp), 0), a = analyze(g); assert.ok(Math.abs(a.total - lost) / lost < .02, `${a.total} ${lost}`); assert.ok(a.peak > 0);
});
const plain = (id, x, y, hp = 1000, ex = {}) => ({ id, x, y, hp, max: hp, w: 1, psn: 0, ...ex });
const still = (owned = {}, evolved = []) => { const g = new Game(cfg, 3); g.balls = []; g.mobs = []; g.untilRow = 1e6; g.swarmT = 1e6; g.goldT = 1e6; g.owned = owned; g.evolved = evolved; return g; };
test('강타와 치명타: 배율이 맞고, 분석에서 늘어난 몫만큼 나뉜다', () => {
  let g = still({ heavy: 3 }); g.wave = 6; let m = plain(1, 100, 200); g.strike(m, { x: 100, y: 230, t: 1 }); const one = c.ballDamage * 2.3 * (1 + 5 * c.heavyGrow); assert.equal(m.hp, 1000 - Math.round(one));
  let r = Object.fromEntries(analyze(g).rows.map(v => [v.id, v.sum])); assert.equal(r.ball, 10); assert.equal(r.ball + r.heavy, Math.round(one));
  g = still({ crit: 3 }); let n = 0; for (let i = 0; i < 20000; i++) { const v = plain(1, 100, 200); g.strike(v, { x: 100, y: 230, t: i }); if (v.hp === 970) n++; else assert.equal(v.hp, 990); } assert.ok(Math.abs(n / 20000 - .35) < .02);
});
test('냉기: 느려지고 더 아프다. 서리 갑옷은 보호막이 깨질 때 멈춘다', () => {
  let g = still({ frost: 3 }); g.slowT = 2; let m = plain(1, 100, 200); g.mobs = [m]; g.step(DT); const slow = m.y - 200; g.slowT = 0; const y = m.y; g.step(DT); assert.ok(Math.abs((m.y - y) / slow - 2) < .01);
  g.slowT = 1; g.hurt(m, 100, 'bolt'); assert.equal(m.hp, 875); assert.deepEqual(analyze(g).rows.map(v => [v.id, v.sum]), [['bolt', 100], ['frost', 25]]);
  g = still({ frost: 3, guard: 3 }, ['armor']); g.guard = 1; g.guardT = 12; m = plain(1, 100, 445); const o = plain(2, 250, 200); g.mobs = [m, o]; g.step(DT); assert.deepEqual([g.hp, g.guard], [3, 0]); assert.ok(g.stopT > 0);
  const oy = o.y; for (let i = 0; i < 60; i++) g.step(DT); assert.equal(o.y, oy); for (let i = 0; i < 60 * 12; i++) { g.mobs = []; g.step(DT); } assert.equal(g.guard, 1);
});
test('보호막: 카드로 얻고 피해를 막지만, 보스가 룬에 닿는 것은 막지 못한다', () => {
  const g = still(); g.hp = 1; g.phase = 'card'; g.cards = { list: [{ type: 'ability', id: 'guard' }] }; g.pick(0); assert.deepEqual([g.guard, g.hp], [1, 2]);
  g.lose([{ x: 1, y: 1 }]); assert.deepEqual([g.guard, g.hp], [0, 2]); g.guard = 1; g.wave = 10; spawnBoss(g); bossOf(g).y = 420; g.step(DT); assert.equal(g.phase, 'over');
});
test('유도와 바닥 반동: 공이 꺾이고 튀어 오르며 속도는 그대로다', () => {
  let g = still({ homing: 3 }); g.mobs = [plain(1, 300, 300)]; const b = { x: 7, y: 200, vx: 1, vy: 0 }; g.homeIn(b); assert.ok(b.vy > 0 && Math.abs(Math.hypot(b.vx, b.vy) - 1) < 1e-9);
  g = still({ bounce: 3, heavy: 3 }, ['quake']); const m = plain(1, 100, 100); g.mobs = [m]; g.cool = 1e6; let hop = 0; for (let i = 0; i < 300; i++) { g.x = 26; g.tx = 26; g.balls = [{ x: 300, y: floorY(c) - 3, vx: 0, vy: 1, s: 'fly', t: 0 }]; g.fly(DT); const v = g.balls[0]; if (v.s === 'fly') { hop++; assert.ok(v.vy < 0 && Math.abs(Math.hypot(v.vx, v.vy) - 1) < 1e-9); } g.time2 += .5; } assert.ok(Math.abs(hop / 300 - .8) < .08); assert.ok(m.hp < 1000);
});
test('특성 몬스터: 폭탄, 방패, 회복, 주사위', () => {
  let g = still(), a = plain(1, 182, 200, 100, { trait: 'bomb' }), b = plain(2, 234, 200), d = plain(3, 338, 200); g.mobs = [a, b, d]; g.hurt(a, 100); assert.deepEqual([b.hp, d.hp], [900, 1000]);
  g = still(); a = plain(1, 100, 200, 1000, { trait: 'shield' }); g.strike(a, { x: 100, y: 230, t: 1 }); g.strike(a, { x: 60, y: 195, t: 1 }); assert.equal(a.hp, 985);
  g = still(); a = plain(1, 182, 200, 100, { trait: 'heal', healT: .01 }); b = plain(2, 234, 200); b.hp = 500; g.mobs = [a, b]; g.step(DT); assert.equal(b.hp, 600);
  const roll = n => { const g = still(), a = plain(1, 182, 200, 100, { trait: 'dice', face: n }), b = plain(2, 234, 200), row = plain(3, 338, 200); b.hp = 500; g.mobs = [a, b, row]; g.hurt(a, 100); return [b.hp, row.hp, g.balls.length, g]; };
  assert.deepEqual([1, 2, 4, 6].map(n => roll(n).slice(0, 3)), [[700, 1000, 0], [450, 1000, 0], [500, 1000, 3], [400, 900, 0]]);
  const h = roll(5)[3]; h.mobs = []; h.cool = 1e6; for (let i = 0; i < 60 * 11; i++) h.step(DT); assert.equal(h.balls.length, 0, '빌린 공은 10초 뒤 사라진다');
});
test('황금 몬스터: 체력을 깎지 않고, 잡으면 주사위 판이 열린다', () => {
  const g = still(); g.wave = 4; g.time = 61; g.goldT = 0; g.step(DT); let m = g.mobs.find(v => v.gold); assert.ok(m); for (let i = 0; i < 60 * 25; i++) { g.untilRow = 1e6; g.time = 61; g.step(DT); } assert.ok(!g.mobs.some(v => v.gold)); assert.equal(g.hp, 3);
  g.goldT = 0; g.step(DT); m = g.mobs.find(v => v.gold); g.hurt(m, 1e9); g.step(DT); assert.equal(g.phase, 'dice'); assert.ok(g.dice.gold); rollDice(g); assert.ok(takeDice(g));
});
test('특성은 정해진 웨이브부터, 정해진 비율로 섞인다', () => {
  const g = new Game(cfg, 5), n = {}; let all = 0; g.wave = 8; for (let i = 0; i < 4000; i++) { g.mobs = []; g.queue = []; g.nextRow(0); for (const m of g.mobs) { all++; if (m.trait) n[m.trait] = (n[m.trait] || 0) + 1; } }
  assert.deepEqual(Object.keys(n).sort(), ['bomb', 'dice', 'hard', 'heal', 'shield']); const r = Object.values(n).reduce((a, b) => a + b) / all; assert.ok(r > .15 && r < .21, String(r));
  g.wave = 2; g.mobs = []; for (let i = 0; i < 300; i++) g.nextRow(0); assert.ok(!g.mobs.some(m => m.trait));
});
test('달빛 몰아치기: 받을수록 모이고, 모은 만큼 굵은 레이저가 꿰뚫고 벽에서 꺾인다', () => {
  const g = still(), S = cfg.moon.surge; g.cool = 1e6; assert.equal(g.surge(1.5), false);
  for (let i = 0; i < S.max + 3; i++) { g.time2 += S.gap; g.balls = [{ x: g.x, y: g.y - 20, vx: 0, vy: 1, s: 'fly', t: 1 }]; g.step(DT); } assert.equal(g.charge, S.max);
  const run = (n, a, mobs) => { const g = still(); g.cool = 1e6; g.wave = 4; g.charge = n; g.x = g.tx = 182; g.mobs = mobs; assert.ok(g.surge(a)); assert.equal(g.surge(a), false); g.shots = [{ id: 1, x: 182, y: 300, vx: 0, vy: 0 }]; for (let i = 0; i < 90; i++) g.step(DT); assert.deepEqual([g.laser, g.charge], [null, 0]); return g; };
  const a = plain(1, 182, 300, 1e6), b = plain(2, 182, 120, 1e6), far = plain(3, 40, 200, 1e6); g.charge = 0; let r = run(S.max, Math.PI / 2, [a, b, far]);
  const lost = 1e6 - a.hp, want = r.hpAt(4) * S.max * S.fullRate; assert.ok(Math.abs(lost - want) / want < .1, `${lost} ${want}`); assert.equal(b.hp, a.hp); assert.equal(far.hp, 1e6); assert.equal(r.shots.length, 0);
  const c2 = plain(1, 182, 300, 1e6); run(3, Math.PI / 2, [c2]); assert.ok(1e6 - c2.hp < lost / 3);
  const k = plain(1, 182, 300, 50); r = still(); r.cool = 1e6; r.x = r.tx = 182; r.charge = 10; r.mobs = [k]; r.surge(Math.PI / 2); let flew = 0; for (let i = 0; i < 60; i++) { r.step(DT); flew ||= r.bodies.length; } assert.ok(flew);
  r = still(); r.x = r.tx = 182; r.charge = 10; r.surge(.4); const path = laserPath(r); assert.ok(path.length > 2); assert.ok(path.every(([x, y]) => x > -.01 && x < 364.01 && y > -.01));
});
test('당구 처치: 맞은 방향으로 날아가 부딪히고, 폭탄은 부딪힌 자리에서 터진다', () => {
  let g = still(), a = plain(1, 182, 300, 5), b = plain(2, 182, 150, 1000), f = plain(3, 60, 300, 1000); a.max = 400; g.mobs = [a, b, f]; g.strike(a, { x: 182, y: 330, t: 1 }); assert.equal(g.bodies.length, 1); for (let i = 0; i < 60; i++) g.step(DT); assert.deepEqual([b.hp, f.hp, g.bodies.length], [1000 - 400 * cfg.moon.body.rate, 1000, 0]);
  g = still(); a = plain(1, 182, 300, 5, { trait: 'bomb' }); a.max = 400; b = plain(2, 182, 150, 1000); f = plain(3, 234, 300, 1000); g.mobs = [a, b, f]; g.strike(a, { x: 182, y: 330, t: 1 }); assert.equal(f.hp, 1000); for (let i = 0; i < 60; i++) g.step(DT); assert.ok(b.hp <= 1000 - 400 && f.hp === 1000);
  g = still(); a = plain(1, 182, 300, 5); g.mobs = [a]; g.hurt(a, 5, 'poison'); assert.equal(g.bodies.length, 0, '공에 맞아 쓰러질 때만 날아간다');
});
test('달의 모양: 순서대로 바뀌고 공의 규칙이 달라진다', () => {
  const g = still(); assert.deepEqual([1, 2, 3, 4, 5, 10].map(w => { g.wave = w; return g.lunar; }), [null, 'crescent', 'half', 'full', 'crescent', 'full']);
  g.balls = [{ s: 'ready' }]; g.wave = 4; g.cool = 0; g.shoot(DT); assert.equal(g.balls[0].r, 12); let m = plain(1, 100, 200); g.strike(m, { x: 100, y: 230, t: 1, r: 12 }); assert.equal(m.hp, 984);
  g.wave = 3; g.balls = []; const b = { x: 100, y: 230, t: 1 }; g.strike(m, b); b.t = 2; g.strike(m, b); assert.equal(g.balls.length, 1);
  g.wave = 2; g.mobs = [plain(1, 300, 200)]; const v = { x: 60, y: 400, vx: 0, vy: -1 }; g.balls = [{ ...v, s: 'fly', t: 0 }]; for (let i = 0; i < 12; i++) g.fly(DT); assert.ok(g.balls[0].vx > .2 && Math.abs(Math.hypot(g.balls[0].vx, g.balls[0].vy) - 1) < 1e-9);
});

test('보너스 보상: 고를 것이 적으면 보급을 채우고, 4종 이상이면 다시 뽑을 수 있다', () => {
  const mk = owned => { const g = new Game(cfg, 4); g.owned = owned; g.rerolls = 1; g.todo = ['up']; g.openNext(); return g; };
  let g = mk({ orbit: 1 }); assert.deepEqual(g.cards.list.map(v => v.id), ['orbit', 'ball', 'heal']); assert.equal(g.reroll(), false); assert.equal(g.rerolls, 1);
  g = mk({ orbit: 1, blast: 1, split: 2, bolt: 1 }); const was = g.cards.list.map(v => v.id).sort().join(); assert.ok(g.reroll()); assert.equal(g.rerolls, 0); assert.ok(g.cards.list.every(v => v.lv > 0)); assert.notEqual(g.cards.list.map(v => v.id).sort().join(), was);
});

test('장: 보스를 이기면 능력이 처음으로 돌아간 채 다음 장으로, 마지막 보스를 이기면 승리', () => {
  const g = new Game({ ...cfg, balance: { ...c, continues: 3 } }, 3); g.owned = { orbit: 2 }; g.hp = 1; g.continues = 1;
  const L = cfg.chapters.list, win = () => { g.shots = []; spawnBoss(g); bossOf(g).y = 60; g.hurt(bossOf(g), 1e9, 'ball'); assert.equal(g.phase, 'finale'); g.lastShot(); };
  for (let i = 0; i < L.length; i++) {
    g.wave = L[i].first + L[i].waves; assert.equal(g.chapter, i); assert.equal(g.place, `${i + 1}-보스`); assert.equal(g.boss.wave, g.wave); win();
    if (i === L.length - 1) break;
    assert.equal(g.phase, 'clear'); const s = new Game(cfg, 1); s.load(g.save()); assert.equal(s.phase, 'clear');
    assert.ok(g.nextChapter()); assert.deepEqual([g.hp, g.owned, g.uniq, g.level, g.balls.length, g.power, g.place, g.phase], [c.playerHp, {}, [], 1, c.startBalls, 1, `${i + 2}-1`, 'play']); assert.ok(g.score > 0); g.owned = { orbit: 2 }; g.uniq = ['sword'];
    g.gems = []; g.step(DT); assert.equal(g.wave, L[i + 1].first);
  }
  assert.ok(g.won && g.phase === 'over'); assert.equal(g.continues, 1); // 이어하기는 판 전체에서 3번뿐이다.
  for (let i = 1; i < L.length; i++) assert.ok(g.hpAt(L[i].first + 3) > g.hpAt(L[i - 1].first + 3)); // 같은 순서의 웨이브는 뒤 장이 더 단단하다.
});
test('해파리는 둘로 나뉘고, 여우는 한 번 자리를 옮긴다', () => {
  const g = new Game(cfg, 3); g.balls = []; g.mobs = [{ id: 1, trait: 'jelly', x: 100, y: 200, hp: 40, max: 40, w: 11, psn: 0 }]; g.hurt(g.mobs[0], 99, 'ball');
  const mini = g.mobs.filter(m => m.mini); assert.equal(mini.length, 2); assert.equal(mini[0].hp, 10); g.safe = 0; const hp = g.hp; for (const m of mini) m.y = 446; for (let i = 0; i < 240; i++) { g.untilRow = 1e6; g.cool = 9; g.time = 1; g.step(DT); } assert.equal(g.hp, hp); assert.ok(!g.mobs.some(m => m.mini));
  const f = { id: 2, trait: 'fox', x: 26, y: 100, hp: 40, max: 40, w: 19, psn: 0 }; g.mobs = [f]; g.hurt(f, 5, 'ball'); assert.ok(Math.abs(f.x - 26) > 60); const x = f.x; g.hurt(f, 5, 'ball'); assert.equal(f.x, x);
});
test('새 보스: 잉어는 숨은 동안 맞지 않고 물줄기는 한 길을 비운다, 그믐은 약점이 처음부터 드러난다', () => {
  const mk = w => { const g = new Game(cfg, 5); g.wave = w; g.time = (w - 1) * 20; g.balls = []; g.safe = 1e6; spawnBoss(g); return g; };
  let g = mk(18), m = bossOf(g), hid = 0, rain = 0;
  for (let i = 0; i < 60 * 25; i++) { const n = g.shots.length; g.safe = 9; g.x = g.tx = 26; g.step(DT); if (g.shots.length > n) { rain++; const xs = new Set(g.shots.filter(s => s.y < m.y + 30).map(s => Math.floor(s.x / 72.8))); assert.ok(xs.size < 5); } if (m.hide > 0) { hid++; const h = m.hp; g.hurt(m, 100, 'ball'); assert.equal(m.hp, h); } assert.ok(m.x > 60 && m.x < 304); }
  assert.ok(hid > 60 && rain > 3); assert.ok(g.mobs.some(v => v.trait === 'jelly'));
  g = mk(26); m = bossOf(g); let dark = 0; for (let i = 0; i < 60 * 14; i++) { g.safe = 9; g.step(DT); if (m.dark > 0) dark++; } assert.ok(m.weak >= 0 && dark > 60);
});

test('몬스터 미사일: 예고 뒤에 쏘고, 공에 터지고, 받아치면 돌아가며, 맞으면 체력이 준다', () => {
  const mk = () => { const g = still(); g.wave = 3; g.time = 41; g.mobs = [plain(1, 182, 200)]; g.fireT = 0; g.cool = 1e6; return g; };
  const run = (g, ok) => { for (let i = 0; i < 60 * 8 && !ok(); i++) { g.untilRow = 1e6; g.time = 41; g.fireT = Math.max(g.fireT, g.shots.length ? 9 : 0); g.step(DT); } return ok(); };
  let g = mk(); g.step(DT); assert.ok(g.mobs[0].fire > 0 && !g.shots.length); assert.ok(run(g, () => g.shots.length)); const hp = g.hp; assert.ok(run(g, () => g.hp < hp));
  g = mk(); run(g, () => g.shots.length); const s = g.shots[0]; g.balls = [{ x: s.x, y: s.y + 6, vx: 0, vy: -1, s: 'fly', t: 0, in: [] }]; g.step(DT); assert.equal(g.shots.length, 0); assert.equal(g.hp, hp);
  g = mk(); run(g, () => g.shots.length); g.mobs[0].hp = g.mobs[0].max = 1e6; g.shots[0].back = true; assert.ok(run(g, () => g.mobs[0].hp < 1e6)); assert.equal(g.hp, hp);
});
test('운명의 주사위는 장마다 두 번까지 열리고, 새 장에서 다시 센다', () => {
  const g = still(); let n = 0; for (const k of ['dice', 'gold', 'dice', 'gold']) { g.todo.push(k); g.openNext(); if (g.phase === 'dice') { n++; rollDice(g); takeDice(g); while (g.phase === 'card') g.pick(0); } }
  assert.equal(n, 2); assert.equal(g.phase, 'play'); g.wave = 10; g.phase = 'clear'; g.nextChapter(); assert.equal(g.rolls, 0);
});
