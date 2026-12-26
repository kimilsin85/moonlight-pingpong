// 일반 몬스터의 미사일: 붉게 빛나며 예고한 뒤, 그 순간 토끼가 있던 곳으로 곧게 쏜다.
// 피하거나, 공으로 맞혀 터뜨리거나, 받아쳐서 돌려보낸다. 수치는 data/chapters.json의 fire와 missile.
import { lineY } from './physics.js';

const W = g => g.c.cols * g.c.cell;
const ready = (g, m) => !m.boss && !m.small && !m.mini && !m.fire && m.hp > 0 && m.y > 30 && m.y < lineY(g.c) - g.d.chapters.missile.near && m.x > 0 && m.x < W(g);

export function stepMissiles(g, dt) {
  const M = g.d.chapters.missile, F = g.d.chapters.list[g.chapter].fire, t = dt * g.chill; // 냉기와 정지에 함께 멈춘다.
  for (const m of g.mobs) if (m.fire > 0 && (m.fire -= t) <= 0) {
    m.fire = 0;
    const y = m.y + 18, d = Math.hypot(g.x - m.x, g.y - y) || 1;
    g.shots.push({ id: g.nextId++, kind: 'missile', from: m.id, v: M.speed, x: m.x, y, vx: (g.x - m.x) / d, vy: (g.y - y) / d });
    g.emit('launch', { x: m.x, y });
  }
  if (g.wave < M.from || g.mobs.some(m => m.boss) || g.todo.includes('boss') || (g.fireT -= t) > 0) return;
  g.fireT = F.every * (.8 + g.rng.next() * .4);
  const flying = g.shots.filter(s => s.kind === 'missile' && !s.back).length + g.mobs.filter(m => m.fire > 0).length, list = g.mobs.filter(m => ready(g, m));
  for (let i = flying; i < Math.min(F.max, flying + F.count) && list.length; i++) {
    const m = list.splice(g.rng.int(0, list.length - 1), 1)[0];
    m.fire = M.warn; g.emit('aimed', { x: m.x, y: m.y });
  }
}

// 날아가는 공에 맞으면 터진다. 받아친 미사일은 쏜 몬스터에게, 없으면 가장 가까운 몬스터에게 돌아간다.
export function flyMissile(g, s, dt) {
  const M = g.d.chapters.missile;
  if (!s.back) {
    if (g.balls.some(b => b.s === 'fly' && Math.hypot(b.x - s.x, b.y - s.y) < M.pop)) { s.gone = true; g.score += M.score; g.emit('popped', { x: s.x, y: s.y }); }
    return;
  }
  const to = g.mobs.find(m => m.id === s.from && m.hp > 0) || g.nearest(s.x, s.y);
  if (!to) { s.gone = true; return; }
  const d = Math.hypot(to.x - s.x, to.y - s.y) || 1; s.vx = (to.x - s.x) / d; s.vy = (to.y - s.y) / d;
  if (d < 26) { s.gone = true; g.emit('popped', { x: s.x, y: s.y }); g.hurt(to, Math.round(g.hpAt(g.wave) * M.backRate), 'smash'); }
}
