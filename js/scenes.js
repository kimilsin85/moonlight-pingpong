// 이야기 장면: 도입부, 마지막 한 발, 엔딩. v는 Renderer.
const W = 364, H = 520, ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const span = (t, a, b) => ease((t - a) / (b - a));

function sky(v, lit, moonY, moonOn) {
  const g = v.g, T = v.time;
  g.drawImage(v.sky, 0, -2, W, H + 4);
  if (lit > 0) { g.globalAlpha = lit * .5; g.globalCompositeOperation = 'lighter'; const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#1c2c66'); f.addColorStop(1, '#5a6fae'); g.fillStyle = f; g.fillRect(0, -2, W, H + 4); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  for (let i = 0; i < 46; i++) { g.globalAlpha = (.25 + .5 * Math.abs(Math.sin(T * (.6 + i % 5 * .2) + i * 2.1))) * (.5 + lit * .5); g.fillStyle = i % 7 ? '#dfe6ff' : '#ffe2a8'; const z = i % 6 ? 2 : 4; g.fillRect(i * 83 % W, (i * 61 + 17) % 300, z, z); }
  g.globalAlpha = 1;
  if (moonOn > 0) v.glow(W / 2, moonY, 190, '#c9d8ff', .75 * moonOn);
  v.put(v.moonDark, W / 2, moonY);
  if (moonOn > 0) { g.globalAlpha = moonOn; v.put(v.moonLit, W / 2, moonY); g.globalAlpha = 1; }
  g.drawImage(v.hill, 0, -2, W, H + 4);
}

// 아래쪽 이야기 한 줄
function caption(v, lines, t) {
  const i = lines.findLastIndex(l => t >= l.at); if (i < 0) return;
  const l = lines[i], a = Math.min(1, (t - l.at) * 1.6), end = lines[i + 1] ? Math.min(1, (lines[i + 1].at - t) * 3) : 1, g = v.g;
  g.globalAlpha = Math.max(0, Math.min(a, end));
  const L = v.lines(l.text, 300);
  L.forEach((s, k) => v.label(s, W / 2, 62 + k * 28 - (L.length - 1) * 10, 18, '#fff4e0', 6));
  g.globalAlpha = 1;
}

export function pal(v, id, x, y, { hop = 0, glow = .5, zoom = 1, alpha = 1, glide = false } = {}) {
  const f = v.friends.find(p => p.id === id), g = v.g;
  if (glow) v.glow(x + 16 * zoom, y + 6, 52 * zoom, f.color, glow * (.85 + .15 * Math.sin(v.time * 7 + x)));
  g.globalAlpha = alpha; v.put(glide ? v.glide : v.pals[id], x, y - hop, zoom); if (!glide) v.put(v.lamp, x + 20 * zoom, y + 6 * zoom - hop, zoom); g.globalAlpha = 1;
}

export function intro(v, s) {
  const t = s.t, g = v.g, out = span(t, 1.2, 3.2), GX = 306;
  sky(v, 0, 150, 1 - out);
  v.put(v.crypt, GX, 402);
  // 세 친구가 등불을 들고 묘지로 들어간다
  v.friends.forEach((f, i) => { const k = (t - 3.4 - i * .55) / 3.1; if (k < 0 && t > 3) return; const p = Math.max(0, Math.min(1, k)), x = 40 + i * 0 + p * (GX - 40), a = t < 3 ? Math.min(1, t) : 1 - span(k, .86, 1); if (a > 0) pal(v, f.id, t < 3 ? 60 + i * 52 : 60 + i * 52 + p * (GX - 60 - i * 52), 430, { hop: t > 3.4 ? Math.abs(Math.sin(t * 9 + i)) * 7 : 0, alpha: a, glow: .6 * a }); });
  if (t > 7.4) { // 토끼 혼자 남아, 뒤따라간다
    const k = span(t, 10.4, 13.2), a = span(t, 7.4, 8.4), hop = t > 10.4 ? Math.abs(Math.sin(t * 9)) * 7 : 0;
    g.globalAlpha = a * (1 - span(k, .9, 1)); hare(v, 70 + k * (GX - 70), 424 - hop, .3); g.globalAlpha = 1;
  }
  if (t > 12.6) { g.globalAlpha = span(t, 12.6, 13.4); g.fillStyle = '#05040a'; g.fillRect(0, -2, W, H + 4); g.globalAlpha = 1; }
  caption(v, s.lines, t);
}

function hare(v, x, y, look = 0) {
  const g = v.g; v.rabbit(x, y, 1, 1, v.time % 3.4 < .11);
  if (v.hareShut) return; // 눈까지 그려진 그림
  g.fillStyle = '#0c0812'; const blink = v.time % 3.4 < .11;
  for (const e of [-7, 9]) blink ? g.fillRect(x + e - 3, y + 2, 6, 2) : (g.fillRect(x + e - 3 + look * 4, y - 2, 6, 8), g.fillStyle = '#fff', g.fillRect(x + e - 3 + look * 4, y - 2, 2, 4), g.fillStyle = '#0c0812');
}

export function ending(v, s) {
  const t = s.t, g = v.g, rise = span(t, .4, 5), y = 460 - rise * 290;
  sky(v, rise, y, span(t, .6, 3));
  // 빛을 되찾은 주민들이 별이 되어 올라간다
  for (let i = 0; i < 16; i++) { const k = (t * .11 + i * .137) % 1, x = (i * 67 % W) + Math.sin(t + i) * 12, a = Math.sin(Math.PI * k) * span(t, 1.5, 3); g.globalAlpha = a * .8; v.put(v.souls[i % 3], x, 470 - k * 420); }
  g.globalAlpha = 1;
  const base = 424, hop = i => Math.max(0, Math.sin(t * 5 + i * 1.3)) * 9 * span(t, 6, 6.6) * (1 - span(t, 8.2, 8.8));
  // 스승: 토끼 뒤에 서 있다가 달빛 속으로 떠난다
  const m = span(t, 8, 9.4), gone = span(t, 12, 15.5);
  if (m > 0 && gone < 1) { g.globalAlpha = m * (1 - gone) * .85; v.glow(W / 2, base - 62 - gone * 190, 100, '#c9d8ff', .4 * m * (1 - gone)); g.globalAlpha = m * (1 - gone) * .85; v.put(v.elder, W / 2, base - 58 - gone * 190, 1.15); g.globalAlpha = 1; }
  hare(v, W / 2, base - hop(0), 0);
  const L = span(t, 3.6, 6);
  pal(v, 'hamster', -30 + L * 98, base + 6, { hop: hop(1) + (L < 1 ? Math.abs(Math.sin(t * 9)) * 7 : 0) });
  pal(v, 'quokka', 394 - L * 140 + 24, base + 2, { hop: hop(2) + (L < 1 ? Math.abs(Math.sin(t * 9 + 1)) * 7 : 0) });
  const q = span(t, 4.4, 6.6); // 날다람쥐는 달빛을 타고 내려온다
  if (q > 0) q < 1 ? pal(v, 'squirrel', 390 - q * 265, 190 + q * 224 + Math.sin(t * 5) * 8, { glide: true }) : pal(v, 'squirrel', 125, base + 6, { hop: hop(3) });
  caption(v, s.lines, t);
}

// 마지막 한 발: s = { t, shot(쏜 뒤 시간), n(곁에 남은 친구 수), names, text }
export function finale(v, s, game) {
  const g = v.g, T = v.time, boss = game.mobs.find(m => m.boss), x = game.x, y = game.y, k = span(s.t, .3, 1.5), fired = s.shot >= 0;
  g.globalAlpha = .55 * Math.min(1, s.t * 2); g.fillStyle = '#07060e'; g.fillRect(0, -2, W, H + 4); g.globalAlpha = 1;
  if (boss) v.boss(boss, { flash: new Map(), calm: true }, game);
  const seat = [[-58, 8], [58, 8], [x > W - 120 ? -92 : 92, -84]], used = v.friends.length - s.n;
  v.friends.forEach((f, i) => {
    const here = i >= used, fly = f.id === 'squirrel', sx = Math.max(30, Math.min(W - 30, x + seat[i][0])), sy = Math.min(H - 34, y + seat[i][1]);
    if (here) pal(v, f.id, sx + (1 - k) * (i ? 160 : -160), sy + (fly ? Math.sin(T * 3) * 6 : 0), { glide: fly, hop: fired || fly ? 0 : Math.abs(Math.sin(T * 5 + i)) * 4, glow: .7, alpha: Math.min(1, k * 1.5) });
    else { const a = T * 1.6 + i * 2.1, r = 46 - (fired ? 0 : k * 8); v.glow(x + Math.cos(a) * r, y - 12 + Math.sin(a) * r * .6, 26, f.color, .9 * k); g.globalAlpha = k; v.put(v.lamp, x + Math.cos(a) * r, y - 12 + Math.sin(a) * r * .6, .9); g.globalAlpha = 1; } // 건넨 등불도 곁을 돈다
  });
  hare(v, x, y - 12, 0);
  const bx = boss ? boss.x : W / 2, by = boss ? boss.y : 100, p = fired ? Math.min(1, (s.shot / .75) ** 2) : 0, ox = x, oy = y - 74, cx = ox + (bx - ox) * p, cy = oy + (by - oy) * p, r = 8 + k * 14 + (fired ? p * 26 : Math.sin(T * 8) * 2);
  v.friends.forEach((f, i) => { const a = T * 5 + i * 2.09; v.glow(cx + Math.cos(a) * r * .9, cy + Math.sin(a) * r * .9, r * 2.4, f.color, .7 * k); });
  v.glow(cx, cy, r * 3, '#fff4d0', .8 * k);
  g.fillStyle = '#fffbe8'; g.globalAlpha = k; g.beginPath(); g.arc(cx, cy, r * .72, 0, 7); g.fill(); g.globalAlpha = 1;
  if (!fired) {
    v.lines(s.text, 310).forEach((l, i) => v.label(l, W / 2, 232 + i * 26, 18, '#fff4e0', 6));
    if (s.t > 1.5) { g.globalAlpha = .7 + .3 * Math.sin(T * 6); v.label('화면을 눌러 마지막 한 발!', W / 2, 292, 23, '#ffd25a', 7); g.globalAlpha = 1; }
  }
}

// 장과 장 사이: n 0 묘지에서 호수로, 1 호수에서 달로
export function gap(v, s) {
  const t = s.t, g = v.g, T = v.time;
  sky(v, s.n ? .35 : 0, s.n ? 118 : 150, 0);
  if (!s.n) {
    const a = span(t, .5, 2) * (1 - span(t, 7.6, 9)), go = span(t, 8.6, 12.4);
    v.put(v.crypt, 74, 402); v.glow(74, 420, 90, '#7be6d2', .5 + .15 * Math.sin(T * 3)); // 열린 문
    g.globalAlpha = a; v.put(v.elder, 120, 372 - span(t, 7.6, 9) * 60, 1.15); g.globalAlpha = 1; v.glow(120, 380, 90, '#c9d8ff', .4 * a);
    g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { g.globalAlpha = span(t, 8, 10) * (.25 + .2 * Math.sin(T * 3 + i)); g.fillStyle = '#4fb8ff'; g.fillRect(250 + Math.sin(T + i) * 8, 446 + i * 7, 110, 3); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; // 멀리 보이는 호수
    hare(v, 196 + go * 110, 424 - (go > 0 && go < 1 ? Math.abs(Math.sin(t * 9)) * 7 : 0), go ? .3 : -.3);
  } else {
    const k = span(t, 7.4, 11.6), at = i => [70 + i * 13, 424 - i * 30]; // 달길을 밟고 오른다
    for (let i = 0; i < 10; i++) { const [x, y] = at(i), a = span(t, 5 + i * .22, 6 + i * .22); v.glow(x, y + 34, 34, '#fff3b8', .55 * a); g.globalAlpha = a; g.fillStyle = '#fff3b8'; g.fillRect(x - 20, y + 32, 40, 5); g.fillStyle = '#ffd25a'; g.fillRect(x - 16, y + 37, 32, 2); g.globalAlpha = 1; }
    const f = k * 9, i = Math.min(8, Math.floor(f)), u = f - i, [ax, ay] = at(i), [bx, by] = at(i + 1), z = k > 0 ? 1 - k * .45 : 1;
    g.save(); g.translate(ax + (bx - ax) * u, ay + (by - ay) * u - Math.sin(Math.PI * u) * 18); g.scale(z, z); hare(v, 0, 0, .2); g.restore();
  }
  if (t > s.end - .8) { g.globalAlpha = span(t, s.end - .8, s.end); g.fillStyle = '#05040a'; g.fillRect(0, -2, W, H + 4); g.globalAlpha = 1; }
  caption(v, s.lines, t);
}
