// 달빛 몰아치기(받은 공을 모아 레이저로 발사), 당구 처치(날아가는 몬스터), 웨이브마다 바뀌는 달의 모양
export const phaseOf = g => (g.wave < 2 ? null : g.d.moon.order[(g.wave - 2) % g.d.moon.order.length]);

export function gather(g) { // 공을 받을 때마다 달빛 구슬이 하나 쌓인다.
  const S = g.d.moon.surge;
  if (g.charge >= S.max || g.laser || g.time2 < g.chargeT) return; // 한꺼번에 여러 개를 받아도 간격을 두고 쌓인다.
  g.chargeT = g.time2 + S.gap;
  g.charge++;
  g.emit('charge', { n: g.charge, full: g.charge === S.max });
}

// 달빛 포: 모은 구슬이 많을수록 굵고 오래 나간다. 몬스터를 모두 꿰뚫고 옆벽에서 꺾인다.
export function surge(g, angle) {
  const S = g.d.moon.surge, n = g.charge;
  if (g.phase !== 'play' || n < S.min || g.laser) return false;
  const full = n >= S.max, a = g.clampAngle(angle);
  g.charge = 0;
  g.laser = { a, n, full, t: 0, life: S.life + S.lifeEach * n, half: full ? S.fullHalf : S.half + S.halfEach * n, next: S.wind };
  g.emit('surge', { n, full, a, wind: S.wind });
  return true;
}
// 빛줄기가 지나는 꺾은선. 옆벽에서 정해진 횟수까지 반사하고 천장에서 끝난다.
export function laserPath(g, a = g.laser.a) {
  const W = g.c.cols * g.c.cell, o = g.muzzle, out = [[o.x, o.y]];
  let x = o.x, y = o.y, vx = Math.cos(a), vy = -Math.sin(a);
  for (let i = 0; i <= g.d.moon.surge.bounce && y > 0; i++) {
    const wall = vx > 1e-6 ? (W - x) / vx : vx < -1e-6 ? -x / vx : 1e9, top = -y / vy, d = Math.min(wall, top);
    x += vx * d; y += vy * d; out.push([x, y]);
    if (top <= wall) break;
    vx *= -1;
  }
  return out;
}
const gap = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * u, y - a[1] - dy * u); };
export function stepLaser(g, dt) {
  const L = g.laser, S = g.d.moon.surge;
  if (!L) return;
  L.t += dt;
  if (g.manual) L.a += Math.max(-S.sweep * dt, Math.min(S.sweep * dt, g.hand - L.a)); // 수동은 쏘는 동안 스틱으로 쓸어 낸다.
  if (L.t >= S.wind && !L.on) { L.on = true; g.emit('laser', { full: L.full, n: L.n }); }
  while (L.t >= L.next && L.next < S.wind + L.life) {
    L.next += S.tick;
    const path = laserPath(g), hurt = g.hpAt(g.wave) * L.n * (L.full ? S.fullRate : S.rate) * S.tick / L.life;
    for (const m of [...g.mobs]) {
      if (m.hp <= 0 || m.hide || m.y < -20) continue;
      const k = path.findIndex((p, i) => i && gap(m.x, m.y, path[i - 1], p) < L.half + (m.hw || 24) * .8);
      if (k < 1) continue;
      const d = Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]) || 1;
      if (!m.boss) m.push = { x: (path[k][0] - path[k - 1][0]) / d, y: (path[k][1] - path[k - 1][1]) / d, chain: 1 }; // 레이저에 쓰러져도 당구공처럼 날아간다.
      g.hurt(m, Math.max(1, Math.round(hurt * (m.boss ? S.bossRate : 1))), 'laser', null, 'surge');
      delete m.push;
      if (g.phase !== 'play') { g.laser = null; return; }
    }
    for (const s of g.shots) if (path.some((p, i) => i && gap(s.x, s.y, path[i - 1], p) < L.half + 8)) { s.gone = true; g.emit('block', { x: s.x, y: s.y }); } // 보스의 탄도 지운다.
    g.shots = g.shots.filter(s => !s.gone);
  }
  if (L.t >= S.wind + L.life) g.laser = null;
}

// 공에 맞아 쓰러진 몬스터는 당구공처럼 밀려난다. 폭탄 벌레는 부딪힌 자리에서 터진다.
export function launch(g, m, p) {
  const B = g.d.moon.body;
  g.bodies.push({ id: m.id, x: m.x, y: m.y, vx: p.x, vy: p.y, t: 0, chain: p.chain, hit: [], max: m.max, w: m.w, trait: m.trait, face: m.face, small: m.small, mini: m.mini, gold: m.gold });
}
function land(g, b) {
  b.gone = true;
  if (b.trait === 'bomb') g.blast(b.x, b.y, b.max, 1, b.id, 'bomb');
}
export function stepBodies(g, dt) {
  const B = g.d.moon.body, W = g.c.cols * g.c.cell;
  for (const b of [...g.bodies]) {
    b.t += dt;
    b.x += b.vx * B.speed * dt; b.y += b.vy * B.speed * dt;
    if (b.x < 20 || b.x > W - 20) { b.x = Math.max(20, Math.min(W - 20, b.x)); b.vx *= -1; }
    if (b.y < 14) { b.y = 14; b.vy = Math.abs(b.vy); }
    const m = g.mobs.find(v => v.hp > 0 && v.id !== b.id && !b.hit.includes(v.id) && Math.abs(v.x - b.x) < B.reach + (v.hw || 24) - 24 && Math.abs(v.y - b.y) < B.reach + (v.hh || 24) - 24);
    if (m) {
      const d = Math.hypot(m.x - b.x, m.y - b.y) || 1, nx = (m.x - b.x) / d, ny = (m.y - b.y) / d;
      b.hit.push(m.id);
      g.emit('knock', { x: (m.x + b.x) / 2, y: (m.y + b.y) / 2, chain: b.chain });
      m.push = { x: nx, y: ny, chain: b.chain + 1 };
      g.hurt(m, Math.max(1, Math.round(b.max * B.rate)), 'body', null, 'body');
      delete m.push;
      if (g.phase !== 'play') return;
      const dot = b.vx * nx + b.vy * ny; // 부딪힌 면에서 튕긴다.
      if (dot > 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
      if (b.trait === 'bomb' || b.hit.length >= B.hits) { land(g, b); if (g.phase !== 'play') return; continue; }
    }
    if (b.t > B.life || b.y > g.c.rows * g.c.cell) land(g, b);
  }
  g.bodies = g.bodies.filter(b => !b.gone);
}

// 초승달: 올라가는 공이 가까운 몬스터 쪽으로 조금씩 휜다.
export function curve(g, b, dt) {
  if (b.vy >= 0) return;
  const m = g.nearest(b.x, b.y);
  if (!m) return;
  const a = Math.atan2(b.vy, b.vx), want = Math.atan2(m.y - b.y, m.x - b.x), d = Math.atan2(Math.sin(want - a), Math.cos(want - a)), max = g.d.moon.phases.crescent.turn * dt, t = a + Math.max(-max, Math.min(max, d));
  b.vx = Math.cos(t); b.vy = Math.sin(t);
}
