// 특성 몬스터(단단함, 폭탄, 주사위, 회복, 방패)와 황금 몬스터
import { bossOf } from './boss.js';
import { lineY } from './physics.js';

const near = (g, m) => g.mobs.filter(v => v !== m && v.hp > 0 && !v.small && !v.boss && Math.abs(v.x - m.x) < g.c.blastRange && Math.abs(v.y - m.y) < g.c.blastRange);

// 이번 장에 처음 나오는 특성을 더 자주 고른다.
function pickTrait(g, open) {
  const first = g.d.chapters.list[g.chapter].first, fresh = g.chapter ? open.filter(t => t.from >= first) : [], i = g.rng.int(0, open.length - 1 + fresh.length * (g.d.traits.newRate - 1));
  return open[i] || fresh[(i - open.length) % fresh.length];
}
// 특성 하나를 붙인다. 보스가 부르는 부하도 같은 방법을 쓴다.
export function setTrait(g, m, id) {
  m.trait = id;
  if (id === 'hard') m.hp = m.max = m.hp * g.d.traits.hardHp;
  if (id === 'dice') m.face = g.rng.int(1, 6);
  if (id === 'heal') m.healT = g.d.traits.healEvery;
  if (!g.seen.includes(id)) { g.seen.push(id); g.emit('trait', { id }); } // 처음 나올 때 한 번 설명한다.
}

// 새로 내려오는 한 줄에 특성을 섞는다. 주사위와 회복은 한 줄에 하나까지.
export function giveTraits(g, row) {
  const open = g.d.traits.list.filter(t => g.wave >= t.from), used = new Set();
  for (const m of row) {
    if (!open.length || g.rng.next() >= g.stage.trait) continue;
    const t = pickTrait(g, open);
    if (t.one && used.has(t.id)) continue;
    used.add(t.id);
    setTrait(g, m, t.id);
  }
}

function mend(g, m, rate) {
  const to = near(g, m).filter(v => v.hp < v.max);
  for (const v of to) v.hp = Math.min(v.max, v.hp + Math.round(v.max * rate));
  if (to.length) g.emit('mend', { x: m.x, y: m.y, at: to.map(v => [v.x, v.y]) });
}

export function stepTraits(g, dt) {
  const T = g.d.traits, W = g.c.cols * g.c.cell;
  for (const m of g.mobs) {
    if (m.trait === 'heal' && m.y > 0 && (m.healT -= dt * g.chill) <= 0) { m.healT += T.healEvery; mend(g, m, T.healRate); }
    if (m.gold) { // 벽을 몇 번 오가다 달아난다.
      m.age += dt;
      m.x += m.vx * T.gold.speed * dt * g.chill;
      m.y = T.gold.y + Math.sin(m.age * 2.6) * 26;
      if (m.turns > 0 && (m.vx < 0 ? m.x < 24 : m.x > W - 24)) { m.vx *= -1; m.turns--; }
    }
  }
  g.mobs = g.mobs.filter(m => !m.mini || m.y < lineY(g.c) + 10); // 작은 해파리는 룬을 넘어도 체력을 깎지 않는다.
  const away = g.mobs.find(m => m.gold && (m.x < -30 || m.x > W + 30));
  if (away) { g.mobs = g.mobs.filter(m => m !== away); g.emit('goldaway'); }
  if (g.wave < T.gold.from || bossOf(g) || g.todo.includes('boss') || (g.goldT -= dt) > 0) return;
  g.goldT = T.gold.every[0] + g.rng.next() * (T.gold.every[1] - T.gold.every[0]);
  const side = g.rng.next() < .5 ? 1 : -1, hp = Math.round(g.hpAt(g.wave) * T.gold.hp);
  g.mobs.push({ id: g.nextId++, small: true, gold: true, x: side > 0 ? -24 : W + 24, y: T.gold.y, vx: side, turns: T.gold.turns, hw: 19, hh: 17, hp, max: hp, w: g.wave, psn: 0, age: 0 });
  g.emit('gold', {});
}

// 맞을 때마다 주사위 눈이 바뀐다. 너무 빨리 돌지 않게 간격을 둔다.
export function turnFace(g, m) {
  if (g.time2 < (m.turn || 0)) return;
  m.turn = g.time2 + g.d.traits.diceTurn;
  m.face = g.rng.int(1, 6);
}

// 그림자 여우: 처음 맞으면 같은 높이의 빈자리로 옮겨 간다.
export function blink(g, m) {
  m.blinked = true;
  const free = Array.from({ length: g.c.cols }, (_, i) => (i + .5) * g.c.cell).filter(x => Math.abs(x - m.x) > 60 && !g.mobs.some(v => v !== m && Math.abs(v.x - x) < 48 && Math.abs(v.y - m.y) < 50));
  if (!free.length) return;
  const from = m.x;
  m.x = free[g.rng.int(0, free.length - 1)];
  g.emit('blink', { id: m.id, x: from, y: m.y, to: m.x });
}

// 처치한 순간의 효과
export function traitKill(g, m) {
  const T = g.d.traits;
  if (m.gold) {
    for (let i = 0; i < T.gold.gems; i++) g.gems.push({ id: g.nextId++, x: Math.max(16, Math.min(g.c.cols * g.c.cell - 16, m.x + (i - T.gold.gems / 2) * 16)), y: m.y, t: 0, pull: true });
    if (g.rolls < g.d.dice.perChapter) g.todo.push('gold'); // 주사위를 한 번 더 굴린다.
  }
  if (m.trait === 'hard') g.gems.push({ id: g.nextId++, x: Math.min(g.c.cols * g.c.cell - 12, m.x + 14), y: Math.max(0, m.y), t: 0 });
  if (m.trait === 'jelly') {
    const hp = Math.max(1, Math.round(m.max * T.miniHp)), W = g.c.cols * g.c.cell;
    for (const s of [-1, 1]) g.mobs.push({ id: g.nextId++, mini: true, x: Math.max(16, Math.min(W - 16, m.x + s * 17)), y: m.y, hw: 13, hh: 13, hp, max: hp, w: m.w, psn: 0 });
    g.emit('part', { x: m.x, y: m.y });
  }
  if (m.trait === 'bomb' && !m.push) g.blast(m.x, m.y, m.max, 1, m.id, 'bomb');
  if (m.trait !== 'dice') return;
  g.emit('face', { x: m.x, y: m.y, n: m.face });
  if (m.face === 1) mend(g, m, T.diceHeal);
  else if (m.face <= 3) g.blast(m.x, m.y, m.max, .5, m.id, 'die');
  else if (m.face <= 5) for (let i = 0; i < T.diceBalls; i++) g.balls.push({ x: g.x, y: 0, vx: 0, vy: 0, s: 'ready', moon: false, t: 0, temp: T.diceTime });
  else {
    g.emit('cross', { x: m.x, y: m.y });
    for (const v of [...g.mobs]) if (v !== m && v.hp > 0 && v.y > -20 && (Math.abs(v.x - m.x) < 27 || Math.abs(v.y - m.y) < 27)) g.hurt(v, g.share({ ...v, max: v.boss ? v.max : m.max }, 1), 'blast', null, 'die');
  }
}
