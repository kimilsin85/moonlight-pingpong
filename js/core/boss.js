// 보스 "철문": 천천히 내려오며 부하를 부르고 눈빛 탄을 쏜다. 체력이 절반 아래면 약점이 드러난다.
import { lineY, floorY } from './physics.js';

export const bossOf = g => g.mobs.find(m => m.boss);

export function spawnBoss(g) {
  const b = g.d.boss;
  g.mobs = [{ id: g.nextId++, boss: true, x: g.c.cols * g.c.cell / 2, y: -b.halfHeight - 10, hw: b.halfWidth, hh: b.halfHeight, hp: b.hp, max: b.hp, w: b.wave, psn: 0, summonT: 3, shootT: 3.5, roof: true, weakT: 0, weak: -1 }];
  g.shots = [];
  g.emit('boss');
}

// 약점은 3×2칸 중 아래 세 칸과 위쪽 양 끝
const SPOTS = [[-1, 1], [0, 1], [1, 1], [-1, -1], [1, -1]];
export const weakSpot = m => (m.weak < 0 ? null : { x: m.x + SPOTS[m.weak][0] * 50, y: m.y + SPOTS[m.weak][1] * 25 });
export const angry = m => m.hp < m.max / 2;

export function stepBoss(g, m, dt) {
  m.roof = m.y - m.hh < 24; // 공이 끼지 않을 만큼 벌어지기 전에는 위쪽 틈을 막는다.
  const b = g.d.boss, c = g.c, slow = (g.uniq.includes('sand') ? c.sandRate : 1) * g.chill;
  if (m.y < b.enterY) { m.y = Math.min(b.enterY, m.y + 90 * dt); return; }
  m.y += b.speed * slow * dt;
  if ((m.summonT -= dt) <= 0) {
    m.summonT += b.summonEvery;
    const i = g.rng.int(0, 1), hp = Math.round(g.hpAt(b.wave) * b.summonHp);
    for (const col of [i, c.cols - 1 - i]) g.mobs.push({ id: g.nextId++, x: (col + .5) * c.cell, y: -26, hp, max: hp, w: b.wave, psn: 0 });
  }
  const was = m.shootT;
  m.shootT -= dt;
  if (was > b.warn && m.shootT <= b.warn) g.emit('warn', { x: m.x, y: m.y });
  if (m.shootT <= 0) {
    m.shootT += b.shootEvery;
    const n = angry(m) ? b.shotsAngry : b.shots, x = m.x, y = m.y + b.halfHeight - 6, a = Math.atan2(g.y - y, g.x - x);
    for (let i = 0; i < n; i++) { const t = a + (i - (n - 1) / 2) * b.shotSpread; g.shots.push({ id: g.nextId++, x, y, vx: Math.cos(t), vy: Math.sin(t) }); }
    g.emit('volley', { x, y });
  }
  if (angry(m) && (m.weakT -= dt) <= 0) {
    if (m.weak < 0) g.emit('angry', { x: m.x, y: m.y });
    m.weakT += b.weakEvery;
    m.weak = (Math.max(0, m.weak) + g.rng.int(1, SPOTS.length - 1)) % SPOTS.length;
  }
}

// 눈빛 탄: 토끼가 맞으면 체력이 1 준다. 받아치면 보스에게 되돌아간다.
export function stepShots(g, dt) {
  const b = g.d.boss, W = g.c.cols * g.c.cell, boss = bossOf(g);
  for (const s of g.shots) {
    const v = b.shotSpeed * (s.back ? 3.2 : 1) * dt;
    if (s.back && boss) { const d = Math.hypot(boss.x - s.x, boss.y - s.y) || 1; s.vx = (boss.x - s.x) / d; s.vy = (boss.y - s.y) / d; }
    s.x += s.vx * v; s.y += s.vy * v;
    if (s.back) {
      if (!boss) s.gone = true;
      else if (Math.abs(s.x - boss.x) < boss.hw && Math.abs(s.y - boss.y) < boss.hh) { s.gone = true; g.hurt(boss, Math.round(boss.max * b.reflectRate), 'smash'); }
    } else if ((s.x - g.x) ** 2 + (s.y - g.y) ** 2 < 24 ** 2) {
      if (g.swing > 0) { s.back = true; g.emit('smash', { x: s.x, y: s.y }); } else { s.gone = true; if (g.safe <= 0) g.lose([{ x: g.x, y: g.y - 10 }]); }
    } else if (s.x < -20 || s.x > W + 20 || s.y > floorY(g.c) + 20) s.gone = true;
  }
  g.shots = g.shots.filter(s => !s.gone);
}

export const bossBreach = (g, m) => m.y + m.hh >= lineY(g.c);
