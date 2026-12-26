// 화면 그리기. 논리 좌표: 전장 왼쪽 위가 (0,0), 한 칸 52. 도트 하나는 논리 좌표 2.
import { lineY, traceAim } from './core/physics.js';
import { weakSpot, angry } from './core/boss.js';
import { tripleOdds, canAgain } from './core/dice.js';
import * as art from './sprites.js';
import * as scenes from './scenes.js';
import { laserPath } from './core/moon.js';
export const HUE = { fire: '#ff9a4a', pink: '#ff6fbe', moon: '#4fe0dc', gold: '#ffcf3e' };
const FONT = 'Galmuri11,"Apple SD Gothic Neo",sans-serif', DOT = 2, SIDE = 22, FOOT = 10, HEAD = 8;

export class Renderer {
  constructor(canvas, cfg) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.c = cfg.balance; this.th = cfg.theme;
    this.W = this.c.cols * this.c.cell; this.H = (this.c.rows + 1) * this.c.cell;
    this.time = 0; this.friends = cfg.story.friends; this.calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    this.chapters = cfg.chapters.list;
    this.src = { ...Object.fromEntries([...this.chapters.flatMap(v => v.monsters), ...Object.keys(art.traits)].map(k => [k, art.monster(k)])), ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [`dice${n}`, art.diceMob(n)])) };
    this.resize();
  }

  resize() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1);
    const key = `${r.width}|${r.height}|${d}`;
    if (key === this.key) return;
    this.key = key; this.d = d;
    this.cw = Math.max(1, r.width); this.ch = Math.max(1, r.height);
    this.cv.width = Math.round(this.cw * d); this.cv.height = Math.round(this.ch * d);
    this.k = Math.min(this.cw / (this.W + SIDE * 2), this.ch / (this.H + HEAD + FOOT));
    this.ox = (this.cw - this.W * this.k) / 2;
    this.oy = this.ch - (this.H + FOOT) * this.k; // 남는 공간은 위쪽 문에 쓴다.
    this.s = this.k * d;
    this.glows = {}; this.shadows = [];
    this.booms = Object.fromEntries(['fire', 'pink', 'moon', 'gold'].map(h => [h, [0, 1, 2, 3, 4, 5].map(i => this.fit(art.boom(i, h)))]));
    this.carrot = this.fit(art.missile(), 1.7); this.rockets = [false, true].map(v => this.fit(art.rocket(v), 1.8)); this.stars = ['gold', 'moon', 'pink'].map(h => this.fit(art.star(h))); this.moonblade = this.fit(art.crescent()); this.bats = [true, false].map(v => this.fit(art.bat(v), this.dot('bat0', art.bat(v), 56, 40))); this.batHot = this.fit(art.bat(true).white(), this.dot('bat0', art.bat(true), 56, 40));
    this.pals = Object.fromEntries(Object.keys(art.friends).map(k => [k, this.fit(art.friend(k), this.dot(k, art.friend(k), 70, 60))]));
    this.lamp = this.fit(art.lamp(), 1.7); this.glide = this.fit(art.glide(), this.dot('glide', art.glide(), 84, 72)); this.elder = this.fit(art.elder(), this.dot('elder', art.elder(), 70, 86)); this.souls = [0, 1, 2].map(i => this.fit(art.soul(i)));
    this.sky = null; // 이야기 배경은 처음 쓸 때 그린다.
    // 배경은 한 번만 그린다.
    const fx = Math.ceil(this.ox / this.k / DOT) + 1, fy = Math.ceil(this.oy / this.k / DOT) + 1;
    this.backs = []; this.drawBack = i => { const { id } = this.chapters[i]; return this.fit(art.scenery(fx * 2 + this.W / DOT, fy + this.H / DOT + 8, fx, fy, this.W / DOT, this.H / DOT, { ...this.th, ...this.th.chapters[id] }, this.c.rows, id)); };
    this.bx = -fx * DOT; this.by = -fy * DOT;
    this.mon = {}; this.hot = {};
    for (const m in this.src) { const dot = this.dot(m.replace(/^dice\d/, 'dice'), this.src[m], 56, m === 'gold' ? 58 : 50); this.mon[m] = this.fit(this.src[m], dot); this.hot[m] = this.fit(this.src[m].white(), dot); }
    const own = art.pictured('hero'); this.hare = this.fit(art.rabbit(), own ? 1.05 : DOT); this.hareShut = own && this.fit(art.rabbitBlink(), 1.05); this.gun = this.fit(art.barrel(), art.pictured('cannon') ? .86 : DOT); this.pearl = this.fit(art.ball(), 1.8); this.moon = this.fit(art.ball('moon'), 2.1); this.gold = this.fit(art.ball('gold'), 2.6); this.small = this.fit(art.ball('small'), 1.3); this.smash = this.fit(art.ball('smash'), 2.8);
    this.bosses = []; this.orb = [false, true].map(v => this.fit(art.shot(v))); this.gem = this.fit(art.gem());
    this.dice = [1, 2, 3, 4, 5, 6].map(n => [this.fit(art.die(n), 3.2), this.fit(art.die(n, true), 3.2)]);
    this.relic = Object.fromEntries(['sword', 'twin', 'sand', 'spark', 'phoenix', 'judge'].map(k => [k, this.fit(art.icons[k](), 3.6)]));
  }

  // 최근 프레임 시간을 보고 이펙트 양을 스스로 조절한다.
  pace(ms) {
    this.avg = (this.avg ?? 16) * .96 + Math.min(80, ms) * .04;
    if (!this.lite && this.avg > 20.5) this.lite = true; else if (this.lite && this.avg < 17.2 && (this.calmT = (this.calmT || 0) + ms) > 5000) { this.lite = false; this.calmT = 0; }
  }

  // 정수배로 키운 뒤 줄여서, 어떤 화면 크기에서도 도트 크기가 고르게 보인다.
  // 사용자가 준 그림은 도트 수가 제각각이라 정해진 칸에 맞춘다. 칸보다 작은 그림은 도트 한 칸을 1로 둔다.
  dot(id, px, w, h, most = 1) { return art.pictured(id) ? Math.min(most, w / px.w, h / px.h) : DOT; }
  fit(px, dot = DOT) {
    const big = px.canvas(px.w > 60 ? 4 : 8), o = document.createElement('canvas');
    o.lw = px.w * dot; o.lh = px.h * dot;
    o.width = Math.max(1, Math.round(o.lw * this.s)); o.height = Math.max(1, Math.round(o.lh * this.s));
    const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, o.width, o.height);
    return o;
  }
  put(o, x, y, zx = 1, zy = zx) { this.g.drawImage(o, x - o.lw * zx / 2, y - o.lh * zy / 2, o.lw * zx, o.lh * zy); }

  stage() {
    if (this.sky) return;
    this.sky = this.fit(art.sky()); this.hill = this.fit(art.hill()); this.moonLit = this.fit(art.moon(true)); this.moonDark = this.fit(art.moon(false)); this.crypt = this.fit(art.crypt());
  }

  // 빛 번짐: 색마다 한 번 그려 두고 겹쳐 밝힌다.
  glow(x, y, r, color, a) {
    if (this.lite && r < 70) return; // 기기가 버거우면 작은 빛 번짐부터 생략한다.
    const g = this.g;
    if (color.length === 4) color = '#' + [...color.slice(1)].map(v => v + v).join(''); // '#fff'도 받는다.
    if (!this.glows[color]) {
      const o = document.createElement('canvas'), h = o.getContext('2d'); o.width = o.height = 64;
      const f = h.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, color); f.addColorStop(.4, color + '66'); f.addColorStop(1, color + '00');
      h.fillStyle = f; h.fillRect(0, 0, 64, 64); this.glows[color] = o;
    }
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.drawImage(this.glows[color], x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  // 겉모습만 정한다. 2웨이브마다 새 몬스터가 나오고, 바로 전 몬스터도 섞인다.
  kind(m) {
    if (m.gold) return 'gold';
    if (m.small) return 'bat';
    if (m.trait) return m.trait === 'dice' ? `dice${m.face || 1}` : m.trait;
    if (m.mini) return 'jelly';
    const v = this.chapters.findLast(c => m.w >= c.first) || this.chapters[0], t = Math.min(v.monsters.length - 1, Math.floor((m.w - v.first) / v.per));
    return v.monsters[Math.max(0, t - (m.id * 7 % 3 === 0 ? 1 : 0))];
  }

  label(s, x, y, size, fill, line = 4) {
    const g = this.g; g.font = `bold ${size}px ${FONT}`; g.lineWidth = line; g.lineJoin = 'round'; g.strokeStyle = this.th.outline;
    g.strokeText(s, x, y); g.fillStyle = fill; g.fillText(s, x, y);
  }

  draw(game, fx, dt, live, roll, scene) {
    this.time += dt;
    fx.lite = this.lite;
    const { g, c, th, W, H } = this, k = this.s, T = this.time, line = lineY(c);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const q = fx.shake * 4, sx = Math.round(Math.sin(T * 90) * q), sy = Math.round(Math.cos(T * 71) * q);
    g.fillStyle = th.abyss[0]; g.fillRect(0, 0, this.cv.width, this.cv.height);
    const z = 1 + fx.punch * .035, zx = W * k * (z - 1) / 2, zy = H * k * (z - 1) / 2; // 강한 타격에는 화면이 살짝 다가온다.
    g.setTransform(k * z, 0, 0, k * z, this.ox * this.d + sx * k - zx, this.oy * this.d + sy * k - zy);
    const back = (this.backs[game.chapter] ||= this.drawBack(game.chapter));
    g.drawImage(back, this.bx, this.by, back.lw, back.lh);

    g.save(); g.beginPath(); g.rect(0, -2, W, H + 2); g.clip();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (scene && scene.kind !== 'finale') { this.stage(); scenes[scene.kind](this, scene); this.over(fx); g.restore(); return; }
    if (game.phase === 'dice' && roll) { this.table(game, fx, roll); this.over(fx); g.restore(); return; }
    // 그을린 자국, 떠다니는 불티
    for (const m of fx.marks) { g.globalAlpha = .42 * (1 - m.t / m.life); g.fillStyle = '#08050c'; g.beginPath(); g.ellipse(m.x, m.y + 8, m.r, m.r * .62, 0, 0, 7); g.fill(); }
    if (!fx.calm) for (let i = 0; i < 22; i++) { const v = 14 + i % 5 * 7, y = H - (T * v + i * 71) % (H + 30), x = (i * 97 % W) + Math.sin(T * .8 + i) * 16; g.globalAlpha = .28 + .3 * Math.sin(T * 3 + i * 2); g.fillStyle = i % 3 ? '#ff9a4a' : th.moon; g.fillRect(x, y, 3, 3); }
    g.globalAlpha = 1;
    // 몬스터가 룬에 다가오면 룬이 달아오른다.
    const near = game.mobs.reduce((v, m) => m.small ? v : Math.max(v, 1 - (line - m.y - (m.hh || 24)) / 110), 0);
    if (near > 0) { const f = g.createLinearGradient(0, line - 34, 0, line + 6); f.addColorStop(0, th.danger + '00'); f.addColorStop(1, th.danger); g.globalAlpha = near * (.45 + .2 * Math.sin(T * 10)); g.fillStyle = f; g.fillRect(0, line - 34, W, 40); g.globalAlpha = 1; }
    for (const b of game.balls) if (b.s === 'roll') { g.globalAlpha = .75; this.put(this.pearl, b.x, b.y); g.globalAlpha = 1; }
    for (const m of game.mobs) {
      if (m.boss) { this.boss(m, fx, game); continue; }
      if (m.gold) continue; // 다른 몬스터에 가려지지 않게 나중에 그린다.
      if (m.small) { const f = fx.flash.get(m.id) > .12; g.fillStyle = '#0c081266'; g.fillRect(m.x - 9, m.y + 20, 18, 4); this.put(f ? this.batHot : this.bats[Math.floor(T * 11 + m.ph * 2) % 2], m.x, m.y + Math.sin(T * 9 + m.ph) * 3); continue; }
      const f = Math.max(0, (fx.flash.get(m.id) || 0) - .12), kind = this.kind(m), low = line - m.y < 90;
      const bob = fx.calm ? 0 : Math.sin(T * 6 + m.id * 1.7) * .025, x = m.x + (low && !fx.calm ? Math.sin(T * 18 + m.id) * 1.3 : 0), y = m.y;
      g.fillStyle = '#0c081288'; g.beginPath(); g.ellipse(x, y + 21, 23, 6, 0, 0, 7); g.fill();
      const z = m.mini ? .56 : 1; this.put(f > .01 ? this.hot[kind] : this.mon[kind], x, y - 1 - 26 * bob, (1 - bob - f) * z, (1 + bob - f) * z);
      if (m.psn) { g.fillStyle = th.poison; g.globalAlpha = .85; for (let i = 0; i < Math.min(5, Math.ceil(m.psn / 2)); i++) { const u = (T * .9 + i * .37 + m.id * .13) % 1; g.fillRect(x - 18 + (i * 17 + m.id * 5) % 36, y + 8 - u * 34, 4, 4); } g.globalAlpha = 1; }
      if (m.fire > 0) { const u = 1 - m.fire / game.d.chapters.missile.warn; this.glow(x, y, 50, th.danger, .5 + .5 * Math.sin(T * 26)); g.globalAlpha = .9; g.strokeStyle = th.danger; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 40 - 18 * u, 0, 7); g.stroke(); g.globalAlpha = 1; } // 쏘기 전 예고
      if (m.trait) this.aura(m, x, y, game);
      if (game.chill < 1) { g.globalAlpha = game.stopT > 0 ? .5 : .24; g.fillStyle = th.frost; g.fillRect(x - 24, y - 24, 48, 48); g.globalAlpha = .9; g.fillStyle = '#fff'; for (let i = 0; i < (game.stopT > 0 ? 5 : 2); i++) g.fillRect(x - 20 + (i * 23 + m.id * 11) % 40, y - 20 + (i * 17 + m.id * 7) % 34, 4, 4); g.globalAlpha = 1; }
      this.label(m.hp, x, y + (m.mini ? 12 : 17), m.mini ? 12 : m.hp > 9999 ? 13 : 14, m.hp < m.max ? '#ffd25a' : th.ink, 4);
    }
    const dark = game.mobs.find(m => m.dark > 0);
    if (dark) { // 그믐이 빛을 삼키면 토끼 둘레만 보인다. 공과 탄은 그대로 보인다.
      const a = Math.min(1, dark.dark * 2.5, (game.boss.darkTime - dark.dark) * 3) * .76, f = g.createRadialGradient(game.x, game.y, 60, game.x, game.y, 260);
      f.addColorStop(0, '#05030e00'); f.addColorStop(1, '#05030e'); g.globalAlpha = Math.max(0, a); g.fillStyle = f; g.fillRect(0, -2, W, H + 2); g.globalAlpha = 1;
    }
    for (const m of game.mobs) if (m.gold) this.treasure(m, fx, dt);
    for (const e of game.gems) if (e.t < 4 || Math.floor(e.t * 8) % 2) this.put(this.gem, e.x, e.y - 8 + (fx.calm ? 0 : Math.sin(T * 7 + e.id) * 2));
    for (const e of fx.ghosts) { const t = e.t / e.life; g.globalAlpha = (1 - t) * .9; this.put(e.kind === 'bat' ? this.batHot : this.hot[e.kind], e.x, e.y, 1 + t * .5, 1 + t * .15); }
    g.globalAlpha = 1;
    this.weapons(game, fx, dt);
    this.bodies(game, fx, dt);
    if (game.lock !== null) this.focus(game, fx.focus); else if (live) this.aimLine(game);
    g.lineCap = 'round';
    for (const b of game.balls) {
      const t = fx.trails.get(b);
      if (b.s !== 'fly') continue;
      const [img, col, wide] = b.small ? [this.small, th.fire, 4] : b.smash ? [this.smash, th.smash, 11] : b.hop && !b.gold && !b.moon ? [this.pearl, th.quake, 6] : b.gold ? [this.gold, th.gold, 9] : b.moon ? [this.moon, th.moon, 7] : [this.pearl, th.trail, 4];
      g.strokeStyle = col;
      for (let i = 1; t && i < t.length; i++) { g.globalAlpha = i / t.length * (wide > 4 ? .8 : .5); g.lineWidth = 1 + i / t.length * wide; g.beginPath(); g.moveTo(...t[i - 1]); g.lineTo(...t[i]); g.stroke(); }
      g.globalAlpha = 1; if (wide > 4) this.glow(b.x, b.y, 18 + wide * 2, col, .55);
      this.put(img, b.x, b.y, b.r ? b.r / this.c.ballRadius : 1);
    }
    this.laser(game, fx, dt);
    this.charge(game, fx);
    this.hero(game, fx);
    const boss = game.mobs.find(m => m.boss);
    if (boss) { // 보스 체력
      const w = W - 60, v = Math.max(0, boss.hp / boss.max);
      g.fillStyle = th.outline; g.fillRect(28, 6, w + 4, 18); g.fillStyle = '#3a1626'; g.fillRect(30, 8, w, 14); g.fillStyle = v < .5 ? '#ff5a4a' : '#dc9a48'; g.fillRect(30, 8, w * v, 14); g.fillStyle = '#ffffff40'; g.fillRect(30, 8, w * v, 4); g.fillStyle = th.ink; g.fillRect(29 + w / 2, 6, 2, 18);
      this.label(game.boss.name, W / 2, 15, 15, th.ink, 4);
    }

    this.over(fx);
    if (scene) { scenes.finale(this, scene, game); this.over(fx); }
    // 보스의 탄은 폭발에 가려지지 않게 맨 위에 그린다.
    for (const s of game.shots) { this.glow(s.x, s.y, 40, s.back ? th.smash : th.danger, .6); g.globalAlpha = .35; g.fillStyle = s.back ? th.smash : th.danger; g.beginPath(); g.arc(s.x, s.y, 17 + Math.sin(T * 20 + s.id) * 2, 0, 7); g.fill(); g.globalAlpha = 1; if (s.kind !== 'missile') { this.put(this.orb[+!!s.back], s.x, s.y); continue; }
      g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx)); const f = 9 + Math.sin(T * 60 + s.id) * 5; g.fillStyle = th.danger; g.fillRect(-16 - f, -3.5, f, 7); g.fillStyle = '#fff3b8'; g.fillRect(-16 - f * .6, -1.5, f * .6, 3); this.put(this.rockets[+!!s.back], 0, 0); g.restore();
    }
    g.restore();
  }

  // 당구공처럼 날아가는 몬스터
  bodies(game, fx, dt) {
    const { g } = this;
    for (const b of game.bodies) {
      const kind = this.kind(b), hue = b.chain > 2 ? '#ff6fae' : b.chain > 1 ? '#ffd25a' : '#ffb06a';
      if (dt) for (let i = 0; i < 2; i++) fx.puffAt(b.x - b.vx * (10 + i * 12) + (Math.random() - .5) * 16, b.y - b.vy * (10 + i * 12) + (Math.random() - .5) * 16, hue, 11 - i * 3);
      this.glow(b.x, b.y, 52, hue, .6);
      g.save(); g.translate(b.x, b.y); g.rotate(fx.calm ? 0 : b.t * 17 * Math.sign(b.vx || 1)); this.put(kind === 'bat' ? (b.t < .06 ? this.batHot : this.bats[0]) : b.t < .06 ? this.hot[kind] : this.mon[kind], 0, 0, b.mini ? .55 : .95); g.restore();
    }
  }
  // 토끼 둘레에 모인 달빛 구슬
  charge(game, fx) {
    const S = game.d.moon.surge, n = game.charge, full = n >= S.max, on = game.lock !== null, T = this.time;
    if (!n) return;
    if (full || on) this.glow(game.x, game.y, on ? 96 : 74 + Math.sin(T * 7) * 8, this.th.moon, .5);
    for (let i = 0; i < n; i++) {
      const a = T * (on ? 7 : full ? 3.4 : 2) + i * 2 * Math.PI / n, r = on ? 30 : 47;
      this.put(this.moon, game.x + Math.cos(a) * r, game.y - 2 + Math.sin(a) * r * .8, full ? .85 : .65);
    }
  }
  trace(path, w, color, alpha) { const { g } = this; g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = w; g.beginPath(); path.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.globalAlpha = 1; }
  // 달빛 포: 빛이 토끼에게 빨려 들었다가 굵은 레이저로 터진다.
  laser(game, fx, dt) {
    const L = game.laser, { g, W, H, th } = this, S = game.d.moon.surge, o = game.muzzle, T = this.time;
    if (!L) return;
    const path = laserPath(game), t = L.t - S.wind;
    g.fillStyle = L.full ? '#050818a0' : '#05081870'; g.fillRect(0, -2, W, H + 2);
    g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
    if (t < 0) { // 기를 모으는 순간
      const u = L.t / S.wind;
      this.trace(path, 2, '#fff', .8);
      for (let i = 0; i < 18; i++) { const a = i * .35 + T, r = (1 - u) * (90 + i % 4 * 26) + 12; g.fillStyle = i % 2 ? th.moon : '#fff'; g.fillRect(o.x + Math.cos(a) * r - 3, o.y + Math.sin(a) * r - 3, 6, 6); }
      this.glow(o.x, o.y, 60 + 70 * u, th.moon, .9);
    } else {
      const grow = Math.min(1, t / .06), fade = Math.min(1, (L.life - t) / .16), w = L.half * 2 * grow * Math.max(.05, fade) * (fx.calm ? 1 : 1 + Math.sin(T * 60) * .07);
      this.trace(path, w * 2, th.moon, .16); this.trace(path, w * 1.4, '#3f6ad8', .4); this.trace(path, w, th.moon, .75); this.trace(path, w * .58, '#ffffff', .95);
      if (!fx.calm) { // 빛줄기 속을 달리는 결과 가장자리의 번개
        g.setLineDash([26, 34]); g.lineDashOffset = -T * 1500; this.trace(path, w * .2, L.full ? '#ffd0f0' : '#c8fff0', .9); g.setLineDash([]);
        for (let k = 1; k < path.length; k++) { const [ax, ay] = path[k - 1], [bx, by] = path[k], d = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / d, ny = (bx - ax) / d, n = Math.ceil(d / 26);
          for (const s of [-1, 1]) { const line = []; for (let i = 0; i <= n; i++) { const r = s * (w * .55 + Math.random() * 13); line.push([ax + (bx - ax) * i / n + nx * r, ay + (by - ay) * i / n + ny * r]); } this.trace(line, 2.5, s > 0 ? '#c8fff0' : '#b9c8ff', .8); } }
      }
      this.glow(o.x, o.y, L.half * 4 * fade, '#ffffff', .9); path.slice(1).forEach(([x, y]) => this.glow(x, y, L.half * 4.2 * fade, th.moon, .95));
      if (dt) for (const [x, y] of path.slice(1)) { fx.burst(x, Math.max(4, y), [th.moon, '#fff', '#8fa0d8'], 2, 1.5); }
      if (dt && Math.random() < .6) { const u = Math.random(), k = 1 + Math.floor(Math.random() * (path.length - 1)); fx.puffAt(path[k - 1][0] + (path[k][0] - path[k - 1][0]) * u + (Math.random() - .5) * w * 1.4, path[k - 1][1] + (path[k][1] - path[k - 1][1]) * u, '#fff', 7); }
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  // 몰아치기를 겨누는 동안: 전장이 어두워지고 레이저가 지나갈 길이 보인다.
  focus(game, left) {
    const { g, W, H } = this, S = game.d.moon.surge, o = game.muzzle, n = game.charge, a0 = game.lock;
    g.fillStyle = '#060a1c85'; g.fillRect(0, -2, W, H + 2);
    const path = laserPath(game, a0), half = n >= S.max ? S.fullHalf : S.half + S.halfEach * n;
    g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; this.trace(path, half * 2, this.th.moon, .16 + .06 * Math.sin(this.time * 14)); g.globalCompositeOperation = 'source-over';
    g.setLineDash([8, 10]); g.lineDashOffset = -this.time * 70; this.trace(path, 3, '#c8fff0', .9); g.setLineDash([]);
    g.fillStyle = this.th.outline; g.fillRect(o.x - 32, game.y + 26, 64, 8); g.fillStyle = this.th.moon; g.fillRect(o.x - 30, game.y + 28, 60 * left, 4);
  }

  // 스스로 움직이는 무기. 꼬리는 도트 알갱이로 남긴다.
  weapons(game, fx, dt) {
    const { g } = this, T = this.time;
    for (const w of fx.wisps) { const t = w.t / w.life, r = Math.max(2, Math.round(w.r * (1 - t * .7) / 2) * 2); g.globalAlpha = (1 - t) * .9; g.fillStyle = t < .25 ? '#fffbe0' : w.color; g.fillRect(Math.round((w.x - r / 2) / 2) * 2, Math.round((w.y - r / 2) / 2) * 2, r, r); }
    g.globalAlpha = 1;
    for (const p of game.proj) {
      if (p.t < 0) continue;
      if (p.kind === 'missile') {
        const hue = ['#ff9a3c', '#ff6fbe', '#ffe25a', '#7bf0e6'][p.hue], bx = p.x - Math.cos(p.a) * 15, by = p.y + Math.sin(p.a) * 15;
        if (dt) for (let i = 0; i < 2; i++) fx.puffAt(bx - Math.cos(p.a) * i * 5 + (Math.random() - .5) * 5, by + Math.sin(p.a) * i * 5 + (Math.random() - .5) * 5, i ? '#8a7a90' : hue, 6 + Math.random() * 5);
        this.glow(bx, by, 26, hue, .75);
        g.save(); g.translate(p.x, p.y); g.rotate(-p.a); g.fillStyle = '#fff3b8'; const f = 7 + Math.sin(T * 60 + p.id) * 4; g.fillRect(-14 - f, -2.5, f, 5); g.fillStyle = hue; g.fillRect(-16 - f, -1.5, f, 3); this.put(this.carrot, 0, 0); g.restore();
      } else if (p.kind === 'star') {
        const hue = ['#ffe25a', '#7bf0e6', '#ff8ac8', '#ffe25a'][p.hue];
        if (dt) for (let i = 0; i < 3; i++) fx.puffAt(p.x + i * 6 + (Math.random() - .5) * 8, p.y - i * 13 + (Math.random() - .5) * 8, i === 1 ? '#fff' : hue, 5 + Math.random() * 6);
        g.globalAlpha = .5; g.strokeStyle = hue; g.lineWidth = 2; g.beginPath(); g.ellipse(p.tx, p.ty, 18, 9, 0, 0, 7); g.stroke(); g.globalAlpha = 1; // 떨어질 자리
        this.glow(p.x, p.y, 44, hue, .8); g.save(); g.translate(p.x, p.y); g.rotate(T * 9); this.put(this.stars[[0, 1, 2, 0][p.hue]], 0, 0); g.restore();
      } else {
        if (dt) for (let i = 0; i < 2; i++) { const a = T * 20 + i * 3.14; fx.puffAt(p.x + Math.cos(a) * 15, p.y + Math.sin(a) * 15, '#7be0f4', 6); }
        this.glow(p.x, p.y, 46, '#7be0f4', .6); g.save(); g.translate(p.x, p.y); g.rotate(T * 20); this.put(this.moonblade, 0, 0); g.restore();
      }
    }
    const whirl = game.evolved.includes('cyclone');
    game.orbs.forEach((o, i) => {
      const hue = whirl ? (i % 2 ? '#7be0f4' : '#ff8ac8') : '#ffcf70';
      if (dt) fx.puffAt(o.x + (Math.random() - .5) * 8, o.y + (Math.random() - .5) * 8, hue, whirl ? 9 : 6);
      this.glow(o.x, o.y, whirl ? 48 : 38, hue, .7);
      if (whirl) { g.save(); g.translate(o.x, o.y); g.rotate(T * 18 + i); this.put(this.moonblade, 0, 0); g.restore(); } else this.put(this.lamp, o.x, o.y, 1.15);
    });
  }

  // 특성마다 한눈에 보이는 표시
  aura(m, x, y, game) {
    const { g, th } = this, T = this.time;
    if (m.trait === 'bomb') { const v = 1 - m.hp / m.max; this.glow(x + 16, y - 21, 16 + 8 * Math.abs(Math.sin(T * (6 + v * 14))), '#ffb52e', .8); }
    if (m.trait === 'heal' && y > 0) { const u = 1 - Math.max(0, m.healT) / game.d.traits.healEvery; g.globalAlpha = .7; g.strokeStyle = th.mend; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 1, 28, -Math.PI / 2, -Math.PI / 2 + u * 2 * Math.PI); g.stroke(); g.globalAlpha = 1; }
    if (m.trait === 'fox' && !m.blinked) this.glow(x, y, 40, '#a06aff', .5);
    if (m.trait === 'dice') this.glow(x, y, 34, m.face === 1 ? th.mend : m.face === 6 ? th.gold : '#c9a0ff', .35);
  }
  // 황금 몬스터: 반짝이며 달아난다.
  treasure(m, fx, dt) {
    const { g, th } = this, T = this.time, hop = fx.calm ? 0 : Math.abs(Math.sin(T * 9)) * 7, f = fx.flash.get(m.id) > .12;
    if (dt && !fx.calm) fx.puffAt(m.x - m.vx * 16 + (Math.random() - .5) * 12, m.y + (Math.random() - .5) * 20, th.gold, 6);
    this.glow(m.x, m.y - hop, 62 + Math.sin(T * 8) * 6, th.gold, .75);
    g.fillStyle = '#0c081288'; g.beginPath(); g.ellipse(m.x, m.y + 23, 20 - hop, 5, 0, 0, 7); g.fill();
    this.put(f ? this.hot.gold : this.mon.gold, m.x, m.y - hop, 1.08);
    const w = 40, v = Math.max(0, m.hp / m.max); g.fillStyle = th.outline; g.fillRect(m.x - w / 2 - 2, m.y - 38 - hop, w + 4, 8); g.fillStyle = th.gold; g.fillRect(m.x - w / 2, m.y - 36 - hop, w * v, 4);
  }

  boss(m, fx, game) {
    const { g, th } = this, T = this.time, mad = angry(m), f = fx.flash.get(m.id) > .12, warn = m.shootT < game.boss.warn && m.y >= game.boss.enterY, [ex, ey] = game.boss.eyes, i = game.chapter;
    if (m.hide > 0) { // 물속에 숨은 잉어: 물결만 보인다.
      g.strokeStyle = '#a8f0ff'; for (let k = 0; k < 3; k++) { const u = (T * .9 + k / 3) % 1; g.globalAlpha = (1 - u) * .7; g.lineWidth = 3; g.beginPath(); g.ellipse(m.x, m.y + 10, 20 + u * 70, 8 + u * 26, 0, 0, 7); g.stroke(); } g.globalAlpha = 1; return;
    }
    const [body, hot] = ((this.bosses[i] ||= [])[+mad] ||= (px => [px, px.white()].map(p => this.fit(p, art.pictured(['gate', 'carp', 'eclipse'][i]) ? game.boss.dot : DOT)))(art.bossArt(i, mad)));
    const sway = fx.calm ? 0 : Math.sin(T * (mad ? 5 : 2.4)) * (mad ? 2.5 : 1.5), x = m.x + sway + (warn && !fx.calm ? Math.sin(T * 60) * 1.5 : 0);
    g.fillStyle = '#0c0812aa'; g.beginPath(); g.ellipse(x, m.y + m.hh + 2, m.hw + 4, 10, 0, 0, 7); g.fill();
    this.put(body, x, m.y - 4);
    if (f) { g.globalAlpha = .22; this.put(hot, x, m.y - 4); g.globalAlpha = 1; }
    if (mad && !fx.calm && Math.random() < .12) fx.smoke(x + (Math.random() - .5) * 130, m.y - 40, 1, '#3a2a3c');
    if (warn) for (const e of [-ex, ex]) this.glow(x + e, m.y + ey, 70, '#ff5a3c', .5);
    if (warn) for (const e of [-ex, ex]) { const z = 1 - m.shootT / game.boss.warn; g.globalAlpha = .35 + z * .5; g.fillStyle = '#ff5a3c'; g.beginPath(); g.arc(x + e, m.y + ey, 8 + z * 16, 0, 7); g.fill(); g.globalAlpha = 1; }
    const w = weakSpot(m);
    if (w) { // 빛나는 약점
      const z = 20 + Math.sin(T * 9) * 3;
      g.globalAlpha = .4; g.fillStyle = '#7be6d2'; g.beginPath(); g.arc(w.x, w.y, z, 0, 7); g.fill(); g.globalAlpha = 1;
      for (const [c, l, r] of [[th.outline, 7, z], ['#7be6d2', 3.5, z], ['#fff', 3, 7]]) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.arc(w.x, w.y, r, 0, 7); g.stroke(); }
      this.label('약점', w.x, w.y + (w.y > m.y ? 34 : -32), 14, '#7be6d2', 4);
    }
    if (game.chill < 1) { g.globalAlpha = game.stopT > 0 ? .4 : .18; g.fillStyle = th.frost; g.fillRect(x - m.hw, m.y - m.hh, m.hw * 2, m.hh * 2); g.globalAlpha = 1; }
    if (m.psn) { g.fillStyle = th.poison; for (let i = 0; i < 7; i++) { const u = (T * .8 + i * .29) % 1; g.fillRect(x - 60 + i * 19, m.y + 34 - u * 60, 5, 5); } }
  }

  // 전장 위에 겹치는 효과
  over(fx) {
    const { g, th, W, H } = this;
    for (const p of fx.puffs) { const t = p.t / p.life, r = Math.round(p.r * (1 + t) / 2) * 2; g.globalAlpha = (1 - t) * .6; g.fillStyle = p.color; g.fillRect(Math.round((p.x - r) / 2) * 2, Math.round((p.y - r * .6) / 2) * 2, r * 2, r * 1.2); g.fillRect(Math.round((p.x - r * .6) / 2) * 2, Math.round((p.y - r) / 2) * 2, r * 1.2, r * 2); }
    for (const e of fx.souls) { const t = e.t / e.life, x = e.x + Math.sin(e.t * 4 + e.sway) * 9; g.globalAlpha = Math.min(1, t * 6) * (1 - t) ** .7 * .95; this.put(this.souls[e.k], x, e.y - 14 - t * 120); }
    g.globalAlpha = 1;
    if (fx.visitor) this.visitor(fx.visitor);
    for (const e of fx.booms) { const t = e.t / e.life; if (t < .6) this.glow(e.x, e.y, 82 * e.size * (1 - t * .5), HUE[e.hue], .55 * (1 - t / .6)); this.put(this.booms[e.hue][Math.min(5, Math.floor(t * 6))], e.x, e.y - t * 6, e.size); }
    for (const e of fx.rays) { // 진화와 초유니크의 빛살
      const t = e.t / e.life, L = 340 * Math.min(1, t * 5), a = Math.sin(Math.PI * Math.min(1, t * 1.1)) * .3;
      g.save(); g.translate(e.x, e.y); g.rotate(fx.calm ? 0 : this.time * .5); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.max(0, a); g.fillStyle = e.color;
      for (let i = 0; i < 10; i++) { g.rotate(.6283); g.beginPath(); g.moveTo(0, 0); g.lineTo(L, -L * .11); g.lineTo(L, L * .11); g.fill(); }
      g.restore();
    }
    for (const e of fx.beams) { // 레벨업 빛기둥
      const t = e.t / e.life, w = e.wide * (1 - t) ** .6 / 2; g.globalCompositeOperation = 'lighter'; g.fillStyle = e.color;
      for (const [q, a] of [[1, .25], [.55, .35], [.2, .7]]) { g.globalAlpha = a * (1 - t); g.fillRect(e.x - w * q, -4, w * q * 2, e.y + 24); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    for (const e of fx.lanes) { const t = e.t / e.life; g.globalCompositeOperation = 'lighter'; g.fillStyle = e.color; for (const [w, a] of [[44, .3], [14, .7]]) { g.globalAlpha = a * (1 - t); g.fillRect(0, e.y - w * (1 - t) / 2, W, w * (1 - t)); } g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    for (const e of fx.sparks) { // 네 갈래 타격 섬광
      const t = e.t / e.life, r = e.size * (1 + t * 1.2), w = Math.max(2, e.size * .4 * (1 - t));
      if (e.size > 11) this.glow(e.x, e.y, r * 2, e.color, .5 * (1 - t));
      g.globalAlpha = 1 - t * .6; g.fillStyle = e.color; g.fillRect(e.x - r, e.y - w / 2, r * 2, w); g.fillRect(e.x - w / 2, e.y - r, w, r * 2); g.fillStyle = '#fff'; g.fillRect(e.x - w, e.y - w, w * 2, w * 2);
    }
    g.globalAlpha = 1;
    for (const r of fx.rings) { const a = 1 - r.t / .28; g.globalAlpha = a; g.strokeStyle = r.color; g.lineWidth = 7 * a; g.beginPath(); g.arc(r.x, r.y, 12 + (1 - a) * r.size, 0, 7); g.stroke(); }
    g.lineJoin = 'bevel';
    for (const p of fx.bolts) for (const [w, col] of [[9, p.color], [3.5, '#fff']]) { g.globalAlpha = (1 - p.t / .2) * (w > 5 ? .5 : 1); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); p.line.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q)); g.stroke(); }
    for (const p of fx.bits) { g.globalAlpha = Math.min(1, (p.life - p.t) * 5); g.fillStyle = p.color; const z = p.s; g.fillRect(Math.round(p.x / 2) * 2 - z / 2, Math.round(p.y / 2) * 2 - z / 2, z, z); }
    for (const t of fx.texts) { g.globalAlpha = Math.min(1, (t.life - t.t) * 6); this.label(t.s, t.x, t.y - 30 * (1 - (1 - t.t / t.life) ** 2), t.size, t.color); }
    g.globalAlpha = 1;
    if (fx.combo.t > 0) {
      const n = fx.combo.n, z = 1 + Math.max(0, fx.combo.t - .75) * 1.6;
      if (n >= 10) for (const x of [0, W]) this.glow(x, H * .55, 150, n >= 20 ? th.smash : th.gold, .35 * Math.min(1, fx.combo.t * 2)); // 콤보가 쌓이면 양옆이 달아오른다.
      g.globalAlpha = Math.min(1, fx.combo.t * 3);
      this.label(`${n} 콤보`, W / 2, H * .72, Math.min(56, 32 + n) * z, n >= 20 ? '#ff8ac0' : n >= 10 ? '#ffd25a' : th.ink, 9); g.globalAlpha = 1;
    }
    if (fx.white > 0) { g.globalAlpha = Math.min(.4, fx.white); g.fillStyle = '#fff8e8'; g.fillRect(0, -2, W, H + 2); g.globalAlpha = 1; }
    if (fx.red > 0) {
      const f = g.createLinearGradient(0, H, 0, H * .5);
      f.addColorStop(0, th.danger); f.addColorStop(1, th.danger + '00');
      g.globalAlpha = fx.red * .7; g.fillStyle = f; g.fillRect(0, H * .5, W, H * .5); g.globalAlpha = 1;
    }
  }

  visitor(e) {
    const g = this.g, t = e.t / e.life, a = Math.min(1, t * 6) * Math.min(1, (1 - t) * 2.4);
    if (e.id === 'elder') { this.glow(e.x, e.y - t * 40, 110, '#c9d8ff', .6 * a); g.globalAlpha = a; this.put(this.elder, e.x, e.y - t * 40, 1.15); g.globalAlpha = 1; } else scenes.pal(this, e.id, e.x, e.y - Math.max(0, t - .55) * 150, { hop: Math.abs(Math.sin(e.t * 7)) * 6 * (1 - t), alpha: a, glow: .9 * a });
    if (e.line) { g.globalAlpha = a; this.lines(e.line, 260).forEach((l, i) => this.label(l, Math.max(130, Math.min(this.W - 130, e.x)), e.y - 74 - (e.id === 'elder' ? -150 : 0) + i * 22, 17, '#fff4e0', 6)); g.globalAlpha = 1; }
  }

  // 보너스 판 "운명의 주사위". roll = { t: 굴린 뒤 시간, stops: 주사위마다 멈추는 시각 }
  table(game, fx, roll) {
    const { g, W, H } = this, s = game.dice, T = this.time, t = s.faces ? roll.t : -1, done = t >= roll.end, rest = roll.stops.filter(v => t < v).length;
    g.fillStyle = '#0b0914b8'; g.fillRect(0, -2, W, H + 2);
    this.label('운명의 주사위', W / 2, 46, 34, '#ffd25a', 8);
    const fixed = s.faces?.filter((_, i) => t >= roll.stops[i]) || [], tense = t >= 0 && rest === 1 && fixed[0] === fixed[1], again = done && canAgain(game);
    this.label(tense ? '제발, 한 번만 더!' : again ? '다시 굴릴 주사위를 누르세요' : '같은 눈 2개 42%, 3개 3%', W / 2, 84, 15, tense ? '#ff8a7a' : again ? '#7be6d2' : this.th.ink, 5);
    [0, 1, 2].forEach(i => {
      const x = W / 2 + (i - 1) * 112, stop = roll.stops[i], spin = t >= 0 && t < stop, since = t - stop;
      const hop = fx.calm ? 0 : spin ? Math.abs(Math.sin(t * 9 + i * 1.3)) * 46 * Math.min(1, (stop - t) * 2 + .25) : t < 0 ? Math.sin(T * 2.4 + i) * 4 : 0;
      const n = spin ? 1 + Math.floor(t * (stop - t < .5 ? 7 : 16) + i * 2.3) % 6 : s.faces ? s.faces[i] : [1, 2, 3][i];
      const hot = done && s.kind !== 'none' && n === s.n, z = hot ? 1 + Math.max(0, .35 - (t - roll.end)) * .8 + (fx.calm ? 0 : Math.sin(T * 6) * .025) : since >= 0 && since < .12 ? .9 : 1;
      g.fillStyle = '#0c081299'; g.beginPath(); g.ellipse(x, 252, 40 - hop * .3, 9, 0, 0, 7); g.fill();
      g.save(); g.translate(x, 206 - hop); if (spin && !fx.calm) g.rotate(Math.sin(t * 13 + i * 2) * .35); this.put(this.dice[n - 1][+hot], 0, 0, z); g.restore();
      if (again && s.pick.includes(i)) { const o = 47 + (fx.calm ? 0 : Math.sin(T * 7) * 2); g.strokeStyle = '#7be6d2'; g.lineWidth = 5; g.setLineDash([14, 9]); g.strokeRect(x - o, 206 - o, o * 2, o * 2); g.setLineDash([]); this.label('다시', x, 142, 17, '#7be6d2', 5); }
    });
    if (done) {
      const r = s.reward, big = s.kind === 'triple', top = big ? 372 : 322;
      if (big) this.put(this.relic[r.id] || this.gold, W / 2, 316, 1 + (fx.calm ? 0 : Math.sin(T * 5) * .05));
      this.label(big ? `초유니크! ${r.name}` : r.name, W / 2, top, big ? 27 : 30, s.kind === 'none' ? this.th.ink : '#ffd25a', 7);
      this.lines(r.text, 300).forEach((v, i) => this.label(v, W / 2, top + 34 + i * 22, 15, this.th.ink, 5));
      if (again && s.pick.length) this.label(`다시 굴리면 초유니크 확률 ${Math.round(tripleOdds(s, game.d.dice.luck) * 100)}%`, W / 2, 410, 15, '#7be6d2', 5);
    } else if (t < 0) this.lines('같은 눈 2개면 좋은 아이템, 3개면 초유니크 강화. 눈의 숫자마다 보상이 다릅니다.', 290).forEach((v, i) => this.label(v, W / 2, 330 + i * 24, 16, this.th.ink, 5));
    this.hero(game, fx, Math.PI / 2);
  }
  lines(text, max) {
    this.g.font = `bold 15px ${FONT}`;
    return text.split(' ').reduce((a, w) => { const v = a.length ? `${a.at(-1)} ${w}` : w; a.length && this.g.measureText(v).width <= max ? (a[a.length - 1] = v) : a.push(w); return a; }, []);
  }

  aimLine(game) {
    const g = this.g, o = game.muzzle, [a, b, c] = traceAim(o.x, o.y, game.aim, game.mobs, this.c);
    if (!b) return;
    const dots = (p, q, alpha, skip) => {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]); g.globalAlpha = alpha;
      for (let d = skip; d < L; d += 16) { g.fillStyle = '#ffd25a'; g.fillRect(p[0] + (q[0] - p[0]) * d / L - 2, p[1] + (q[1] - p[1]) * d / L - 2, 4, 4); }
      g.globalAlpha = 1;
    };
    dots(a, b, game.manual ? .95 : .6, 44); if (c) dots(b, c, game.manual ? .6 : .3, 12);
    const p = game.point;
    if (p) for (const [col, w] of [[this.th.outline, 6], ['#fff4e0', 2.5]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(p.x, p.y, 12, 0, 7); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(p.x + dx * 7, p.y + dy * 7); g.lineTo(p.x + dx * 18, p.y + dy * 18); } g.stroke(); }
  }

  // 토끼 그림. 발이 늘 같은 자리에 오도록 그림 크기에 맞춰 올려 그린다.
  rabbit(x, y, zx = 1, zy = zx, shut = false) { this.put(shut && this.hareShut || this.hare, x - (this.hareShut ? 2 : 0), y + 34 - this.hare.lh * zy / 2, zx, zy); }

  // 토끼 포수: 움직이면 깡충 뛰고, 눈과 당근 대포가 조준 방향을 따라간다.
  hero(game, fx, look) {
    const g = this.g, x = game.x, a = look ?? game.aim, st = game.stick, still = game.phase === 'dice', gap = still ? 0 : game.manual ? st.x : Math.max(-1, Math.min(1, (game.tx - x) / 12));
    const run = still ? 0 : game.manual ? Math.min(1, Math.hypot(st.x, st.y)) : Math.abs(gap), hop = fx.calm ? 0 : Math.abs(Math.sin(this.time * 13)) * 7 * run;
    const foot = game.y + 21, y = foot - 33 - hop, side = Math.cos(a) < -.15 ? -1 : 1, lean = fx.calm ? 0 : gap * .1;
    // 빠르게 움직이면 잔상과 먼지가 남는다.
    const w = this.shadows, last = w.at(-1);
    if (!fx.calm && (!last || Math.hypot(last.x - x, last.y - y) > 13)) { w.push({ x, y, t: this.time }); if (run > .5 && Math.random() < .5) fx.smoke(x, foot - 4, 1, '#7a8494', .5); }
    while (w.length && this.time - w[0].t > .16) w.shift();
    for (const v of w) if (Math.hypot(v.x - x, v.y - y) > 8) { g.globalAlpha = .26 * (1 - (this.time - v.t) / .16); this.rabbit(v.x, v.y); }
    g.globalAlpha = 1;
    if (game.manual && game.swing > 0) this.glow(x, y, 62, this.th.smash, .5); // 받아치기 가능한 순간
    if (game.safe > 0 && Math.floor(this.time * 14) % 2) g.globalAlpha = .45;
    g.fillStyle = '#0c081299'; g.beginPath(); g.ellipse(x, foot - 3, 25 - hop, 5, 0, 0, 7); g.fill();
    if (game.guard > 0 && !still) { // 보호막: 남은 수만큼 둘레에 구슬이 돈다.
      const r = 36 + (fx.calm ? 0 : Math.sin(this.time * 3)), hue = game.evolved.includes('armor') ? this.th.frost : this.th.moon;
      this.glow(x, y, r + 14, hue, .3); g.globalAlpha = .7; g.strokeStyle = hue; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
      g.globalAlpha = 1; for (let i = 0; i < game.guard; i++) { const t = this.time * 1.6 + i * 2 * Math.PI / game.guard; g.fillStyle = '#fff'; g.fillRect(x + Math.cos(t) * r - 4, y + Math.sin(t) * r - 4, 8, 8); }
    }
    g.save(); g.translate(x, y); g.rotate(lean);
    g.save(); g.translate(side * 24, 14); g.rotate(Math.PI / 2 - a); this.put(this.gun, 0, -18 + fx.kick * 6); g.restore();
    const blink = this.time % 3.4 < .11;
    this.rabbit(0, 0, 1 + fx.kick * .03, 1 - fx.kick * .05, blink);
    const ex = Math.round(Math.cos(a) * 1.4) * 2, ey = -Math.round(Math.sin(a)) * 2;
    if (!this.hareShut) for (const e of [-7, 9]) {
      g.fillStyle = '#0c0812';
      if (blink) g.fillRect(e - 3, 2, 6, 2); else { g.fillRect(e - 3 + ex, -2 + ey, 6, 8); g.fillStyle = '#fff'; g.fillRect(e - 3 + ex, -2 + ey, 2, 4); }
    }
    g.restore();
    const n = game.balls.filter(b => b.s === 'ready').length * (game.phase === 'play' || game.phase === 'card'), at = x > this.W - 84 ? -1 : 1;
    g.textAlign = at > 0 ? 'left' : 'right';
    if (n) this.label(`×${n}`, x + at * 38, foot - 12, 16, '#ffd25a', 5);
    g.textAlign = 'center'; g.globalAlpha = 1;
  }
}
