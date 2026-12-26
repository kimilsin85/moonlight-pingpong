// 스스로 움직이는 무기: 당근 미사일, 별비, 초승달 칼날, 맴도는 등불. 그리고 몬스터 떼.
import { has, synergy } from './cards.js';
import { lineY } from './physics.js';

const alive = g => g.mobs.filter(m => m.hp > 0 && !m.hide && m.y > -12);
const pickSome = (g, n) => { // 룬에 가까운 순으로 고르되, 같은 적에게 몰리지 않게 섞는다.
  const all = alive(g), big = all.filter(m => !m.small).sort((a, b) => b.y - a.y), list = [...big.slice(0, 12), ...all.filter(m => m.small).slice(0, 8)];
  return list.length ? Array.from({ length: n }, () => list[g.rng.int(0, list.length - 1)]) : [];
};
const dist = (m, x, y) => Math.hypot(Math.max(0, Math.abs(m.x - x) - (m.hw || 24)), Math.max(0, Math.abs(m.y - y) - (m.hh || 24)));

export function burstAt(g, x, y, r, damage, by, look) {
  g.emit('burst', { x, y, r, look });
  for (const m of alive(g)) if (dist(m, x, y) < r) g.hurt(m, damage, by);
}

// 한 번 닿은 적은 again초 뒤에야 다시 맞는다.
function touchAll(g, p, r, damage, again, by) {
  for (const m of alive(g)) if (dist(m, p.x, p.y) < r && !(p.hit[m.id] > g.time2)) { p.hit[m.id] = g.time2 + again; g.hurt(m, damage, by, { x: (p.x + m.x) / 2, y: (p.y + m.y) / 2 }); }
}

export function stepWeapons(g, dt) {
  const w = g.d.weapons, pow = g.power, T = g.timers, tick = (k, every) => { T[k] = (T[k] ?? .6) - dt; if (T[k] > 0) return false; T[k] += every; return true; };
  g.time2 += dt;
  const galaxy = has(g, 'barrage'), wide = synergy(g, 'starfire') ? 1.3 : 1, whirl = has(g, 'cyclone');

  if (g.value('missile') && tick('missile', galaxy ? w.barrage.every : w.missile.every)) {
    const n = galaxy ? w.barrage.count : g.value('missile'), to = pickSome(g, n);
    to.forEach((m, i) => { const a = Math.PI / 2 + (i - (n - 1) / 2) * Math.min(.5, 2.6 / n); g.proj.push({ id: g.nextId++, kind: 'missile', x: g.x, y: g.y - 26, a, v: 150, t: -i * .045, to: m.id, hue: i % 4 }); });
    if (to.length) g.emit('launch', { n: to.length });
  }
  if (g.value('meteor') && tick('meteor', galaxy ? w.barrage.every : w.meteor.every)) {
    pickSome(g, galaxy ? w.barrage.count : g.value('meteor')).forEach((m, i) => { const x = m.x + (g.rng.next() - .5) * 30, y = m.y + 10; g.proj.push({ id: g.nextId++, kind: 'star', x: x + 190, y: y - 420, tx: x, ty: y, sx: x + 190, sy: y - 420, t: -i * .08, hue: i % 4 }); });
  }
  if (g.value('blade') && !whirl && tick('blade', w.blade.every)) {
    const n = g.value('blade');
    for (let i = 0; i < n; i++) g.proj.push({ id: g.nextId++, kind: 'blade', x: g.x, y: g.y - 20, a: g.aim + (i - (n - 1) / 2) * .42, t: 0, hit: {} });
    g.emit('slash', {});
  }

  for (const p of g.proj) {
    p.t += dt;
    if (p.t < 0) continue;
    if (p.kind === 'missile') {
      const live = g.mobs.find(m => m.id === p.to && m.hp > 0 && !m.hide) || pickSome(g, 1)[0];
      if (live) { p.to = live.id; const want = Math.atan2(-(live.y - p.y), live.x - p.x), d = Math.atan2(Math.sin(want - p.a), Math.cos(want - p.a)), turn = w.missile.turn * dt * Math.min(1, p.t * 2.6); p.a += Math.max(-turn, Math.min(turn, d)); }
      p.v = Math.min(w.missile.speed, p.v + 620 * dt);
      p.x += Math.cos(p.a) * p.v * dt; p.y -= Math.sin(p.a) * p.v * dt;
      if (p.t > w.missile.life || alive(g).some(m => dist(m, p.x, p.y) < 7)) { p.gone = true; burstAt(g, p.x, p.y, w.missile.radius * wide, Math.round(w.missile.damage * pow), 'missile', p.hue % 2 ? 'fire' : 'pink'); }
    } else if (p.kind === 'star') {
      const k = Math.min(1, p.t / w.meteor.fall), q = k * k; p.x = p.sx + (p.tx - p.sx) * q; p.y = p.sy + (p.ty - p.sy) * q;
      if (k >= 1) { p.gone = true; burstAt(g, p.x, p.y, w.meteor.radius * wide, Math.round(w.meteor.damage * pow), 'star', ['gold', 'moon', 'pink', 'gold'][p.hue]); }
    } else if (p.kind === 'blade') {
      if (p.t < w.blade.out) { const v = w.blade.speed * (1 - (p.t / w.blade.out) ** 2 * .8); p.x += Math.cos(p.a) * v * dt; p.y -= Math.sin(p.a) * v * dt; if (p.x < 14 || p.x > g.c.cols * g.c.cell - 14) p.a = Math.PI - p.a; } else { const dx = g.x - p.x, dy = g.y - p.y, d = Math.hypot(dx, dy) || 1, v = Math.min(620, 160 + (p.t - w.blade.out) * 900); p.x += dx / d * v * dt; p.y += dy / d * v * dt; if (d < 24) p.gone = true; }
      touchAll(g, p, w.blade.radius, Math.round(w.blade.damage * pow), w.blade.again, 'blade');
    }
    if (g.phase !== 'play') return;
  }
  g.proj = g.proj.filter(p => !p.gone);

  // 맴도는 등불, 진화하면 전장을 휩쓰는 회오리
  const n = whirl ? w.cyclone.count : g.value('orbit');
  while (g.orbs.length < n) g.orbs.push({ x: g.x, y: g.y, hit: {} });
  g.spin += w.orbit.spin * dt;
  const wave = (1 - Math.cos(g.time2 / w.cyclone.period * 2 * Math.PI)) / 2;
  g.orbs.forEach((o, i) => {
    const a = g.spin + i * 2 * Math.PI / n, r = whirl ? w.cyclone.min + (w.cyclone.max - w.cyclone.min) * wave * (i % 2 ? 1 : .6) : w.orbit.range * (synergy(g, 'halo') ? 1.4 : 1);
    o.x = g.x + Math.cos(a) * r; o.y = g.y - 8 - Math.sin(a) * r;
    touchAll(g, o, whirl ? 24 : w.orbit.radius, Math.round((whirl ? w.cyclone.damage : w.orbit.damage) * pow), w.orbit.again, whirl ? 'blade' : 'orbit');
    for (const s of g.shots) if (!s.back && Math.hypot(s.x - o.x, s.y - o.y) < 24) { s.gone = true; g.emit('block', { x: s.x, y: s.y }); }
  });
  g.shots = g.shots.filter(s => !s.gone);
}

// 박쥐 떼: 약하고 빠르며, 룬을 넘어도 체력을 깎지 않는다. 보석을 쏟아 내는 사냥감이다.
export function stepSwarm(g, dt) {
  const w = g.d.weapons.swarm, W = g.c.cols * g.c.cell;
  for (const m of g.mobs) if (m.small && !m.gold) { m.age += dt * g.chill; m.y += w.speed * dt * g.chill; m.x = Math.max(14, Math.min(W - 14, m.x0 + Math.sin(m.age * 3 + m.ph) * w.sway)); }
  g.mobs = g.mobs.filter(m => !m.small || m.y < lineY(g.c) + 16);
  if (g.wave < w.from || g.mobs.some(m => m.boss) || g.todo.includes('boss') || (g.swarmT -= dt) > 0) return;
  g.swarmT += w.every;
  const n = Math.min(w.count[1], w.count[0] + g.wave), hp = Math.max(8, Math.round(g.hpAt(g.wave) * w.hp)), side = g.rng.next() < .5 ? 1 : -1;
  for (let i = 0; i < n; i++) { const x0 = W / 2 + side * ((i % 6) - 2.5) * 50, y = -20 - Math.floor(i / 6) * 34 - (i % 6) * 9; g.mobs.push({ id: g.nextId++, small: true, x: x0, x0, y, hw: 13, hh: 11, hp, max: hp, w: g.wave, psn: 0, age: 0, ph: i * .5 }); }
  g.emit('swarm', { n });
}
