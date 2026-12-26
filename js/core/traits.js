// 특성 몬스터(단단함, 폭탄, 주사위, 회복, 방패)와 황금 몬스터
import { bossOf } from './boss.js';

const near = (g, m) => g.mobs.filter(v => v !== m && v.hp > 0 && !v.small && !v.boss && Math.abs(v.x - m.x) < g.c.blastRange && Math.abs(v.y - m.y) < g.c.blastRange);

// 새로 내려오는 한 줄에 특성을 섞는다. 주사위와 회복은 한 줄에 하나까지.
export function giveTraits(g, row) {
  const open = g.d.traits.list.filter(t => g.wave >= t.from), used = new Set();
  for (const m of row) {
    if (!open.length || g.rng.next() >= g.stage.trait) continue;
    const t = open[g.rng.int(0, open.length - 1)];
    if (t.one && used.has(t.id)) continue;
    used.add(t.id);
    m.trait = t.id;
    if (t.id === 'hard') m.hp = m.max = m.hp * g.d.traits.hardHp;
    if (t.id === 'dice') m.face = g.rng.int(1, 6);
    if (t.id === 'heal') m.healT = g.d.traits.healEvery;
    if (!g.seen.includes(t.id)) { g.seen.push(t.id); g.emit('trait', { id: t.id }); } // 처음 나올 때 한 번 설명한다.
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

// 처치한 순간의 효과
export function traitKill(g, m) {
  const T = g.d.traits;
  if (m.gold) {
    for (let i = 0; i < T.gold.gems; i++) g.gems.push({ id: g.nextId++, x: Math.max(16, Math.min(g.c.cols * g.c.cell - 16, m.x + (i - T.gold.gems / 2) * 16)), y: m.y, t: 0, pull: true });
    g.todo.push('gold'); // 주사위를 한 번 더 굴린다.
  }
  if (m.trait === 'hard') g.gems.push({ id: g.nextId++, x: Math.min(g.c.cols * g.c.cell - 12, m.x + 14), y: Math.max(0, m.y), t: 0 });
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
