// 도트 그림을 코드로 그린다. 여기 있는 캐릭터와 배경은 모두 이 게임을 위해 새로 만든 것이다.
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
const R = { // 어두운 색에서 밝은 색 순서
  bone: ['#5d4a4c', '#94806f', '#cdb997', '#f3e7cb'],
  teal: ['#12404c', '#1d6a70', '#35a59c', '#7be6d2'],
  green: ['#1d4a2c', '#35803a', '#6cc24a', '#c6f57c'],
  amber: ['#a3431f', '#e07b25', '#ffc648', '#fff3b8'],
  flesh: ['#4f1538', '#8e264f', '#d64c6e', '#ff9a9c'],
  steel: ['#2a2350', '#473c80', '#7564bd', '#b6a3f2'],
  brown: ['#33202a', '#5a3632', '#8c5a41', '#c08a5a'],
  cape: ['#1a2a4a', '#27477a', '#3f74ad', '#78b4dd'],
  bronze: ['#3b1d18', '#6e3a22', '#a8652f', '#dc9a48', '#ffdc92'],
  horn: ['#3a2430', '#6b4248', '#a87860', '#e2c08c'],
};
const INK = '#0c0812';

export class Px {
  constructor(w, h) { this.w = w; this.h = h; this.p = new Array(w * h).fill(null); }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.p[y * this.w + x] = c; return this; }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.p[y * this.w + x] : null; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  // 왼쪽 위에서 빛을 받는 타원. 색 사이는 점묘로 섞는다.
  ell(cx, cy, rx, ry, ramp, keep = () => true) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const nx = (x - cx) / rx, ny = (y - cy) / ry, q = nx * nx + ny * ny;
      if (q > 1 || !keep(x, y)) continue;
      if (typeof ramp === 'string') { this.set(x, y, ramp); continue; }
      const l = (-.5 * nx - .62 * ny + .6 * Math.sqrt(1 - q)) * .55 + .42;
      const d = (BAYER[y & 3][x & 3] / 16 - .47) * .55;
      this.set(x, y, ramp[Math.max(0, Math.min(ramp.length - 1, Math.round(l * (ramp.length - 1) + d)))]);
    }
    return this;
  }
  taper(pts, r0, r1, ramp) { // 뿔, 촉수
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n, [a, b, c] = pts, u = 1 - t;
      this.ell(u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1], r0 + (r1 - r0) * t, r0 + (r1 - r0) * t, ramp);
    }
    return this;
  }
  outline(c = INK) {
    const s = this.p.slice(), g = (x, y) => x >= 0 && y >= 0 && x < this.w && y < this.h && s[y * this.w + x];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!g(x, y) && (g(x - 1, y) || g(x + 1, y) || g(x, y - 1) || g(x, y + 1))) this.set(x, y, c);
    return this;
  }
  map(row, x0, y0, colors) { row.forEach((r, y) => [...r].forEach((k, x) => colors[k] && this.set(x0 + x, y0 + y, colors[k]))); return this; }
  white() { const o = new Px(this.w, this.h); o.p = this.p.map(c => c && '#fff'); return o; }
  canvas(scale = 1) {
    const o = document.createElement('canvas'); o.width = this.w * scale; o.height = this.h * scale;
    const g = o.getContext('2d');
    this.p.forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect((i % this.w) * scale, Math.floor(i / this.w) * scale, scale, scale); } });
    return o;
  }
}

const eyes = (p, y, a, b, c = INK) => { for (const x of [a, b]) p.rect(x, y, 2, 3, c).set(x, y, '#fff'); };
export const monsters = {
  mushroom() { // 포자 버섯병
    const p = new Px(26, 26);
    p.ell(8, 22, 3, 2, R.bone).ell(18, 22, 3, 2, R.bone).ell(13, 17, 7, 6.5, R.bone);
    p.ell(13, 10.5, 11.6, 9, R.teal, (x, y) => y <= 12);
    for (let x = 3; x < 24; x++) p.set(x, 13, x % 3 ? '#12404c' : '#1d6a70');
    p.ell(8, 6, 2.3, 1.8, '#f3e7cb').ell(17, 5, 1.8, 1.4, '#f3e7cb').ell(20, 10, 1.7, 1.3, '#f3e7cb').ell(12, 10, 1.4, 1, '#cdb997');
    eyes(p, 15, 9, 15); p.rect(11, 20, 4, 1, '#5d4a4c').set(11, 19, '#f3e7cb');
    return p.outline();
  },
  slime() { // 뼈를 삼킨 점액
    const p = new Px(26, 26);
    p.ell(13, 15, 11.5, 11, R.green, (x, y) => y <= 23);
    p.ell(15, 17, 4, 3.4, '#a9d98a').rect(13, 16, 2, 2, '#35803a').rect(17, 16, 2, 2, '#35803a').rect(14, 20, 4, 1, '#6cc24a');
    p.ell(8, 8, 2.6, 1.6, '#eaffc4').set(5, 12, '#eaffc4');
    eyes(p, 9, 10, 16); p.rect(11, 13, 6, 1, '#1d4a2c').set(12, 14, '#fff').set(15, 14, '#fff');
    p.ell(3, 22, 2.4, 1.8, R.green).ell(23, 22, 2.4, 1.8, R.green);
    return p.outline();
  },
  lantern() { // 떠도는 등불
    const p = new Px(26, 26), b = R.bronze;
    p.ell(13, 3, 3, 2.6, b[2]).ell(13, 3.4, 1.4, 1.2, INK);
    p.ell(13, 14, 9.5, 8.6, R.amber);
    p.ell(13, 7, 8.5, 3.4, b, (x, y) => y <= 8).rect(4, 8, 18, 2, b[1]).rect(5, 8, 16, 1, b[3]);
    p.rect(5, 21, 16, 3, b[2]).rect(5, 21, 16, 1, b[4]).rect(7, 24, 12, 1, b[1]);
    for (const x of [3, 21]) p.rect(x, 9, 2, 13, b[2]).rect(x, 9, 1, 13, b[3]);
    p.rect(8, 12, 3, 4, '#6b1f18').rect(15, 12, 3, 4, '#6b1f18').set(8, 12, '#fff3b8').set(15, 12, '#fff3b8');
    p.map(['a.a.a.a', 'aaaaaaa', '.a.a.a.'], 10, 17, { a: '#6b1f18' });
    return p.outline();
  },
  skull() { // 뿔 해골
    const p = new Px(26, 26);
    p.taper([[6, 9], [0, 8], [2, 1]], 2.8, .7, R.horn).taper([[20, 9], [26, 8], [24, 1]], 2.8, .7, R.horn);
    p.ell(13, 11.5, 9.6, 8.6, R.bone).rect(8, 18, 10, 5, R.bone[2]).rect(8, 18, 10, 1, R.bone[1]);
    for (let x = 9; x < 18; x += 2) p.rect(x, 20, 1, 3, R.bone[0]);
    p.ell(9, 12.5, 3, 3, INK).ell(17, 12.5, 3, 3, INK).rect(9, 12, 2, 2, '#ff5a4a').rect(16, 12, 2, 2, '#ff5a4a').set(9, 12, '#ffd0a0').set(16, 12, '#ffd0a0');
    p.rect(12, 15, 1, 2, INK).rect(14, 15, 1, 2, INK).rect(13, 14, 1, 2, INK);
    p.set(15, 4, R.bone[0]).set(16, 5, R.bone[0]).set(16, 6, R.bone[0]).set(17, 7, R.bone[0]);
    return p.outline();
  },
  eye() { // 외눈 마수
    const p = new Px(26, 26);
    p.taper([[5, 19], [1, 21], [3, 24]], 2.4, 1, R.flesh).taper([[21, 19], [25, 21], [23, 24]], 2.4, 1, R.flesh);
    for (const [x, y] of [[4, 5], [13, 1.8], [22, 5]]) p.ell(x, y, 2, 2.4, R.horn);
    p.ell(13, 13, 11, 10.5, R.flesh);
    p.ell(13, 11, 7, 6, INK).ell(13, 11, 6.2, 5.2, R.bone.slice(1)).ell(13.5, 11.5, 3.4, 3.6, '#e0a020').ell(13.5, 11.5, 1.6, 3, INK).rect(11, 9, 2, 2, '#fff');
    p.rect(7, 19, 12, 2, '#3a0d28'); for (let x = 7; x < 19; x += 3) p.rect(x, 19, 2, 1, '#f3e7cb').set(x, 20, '#f3e7cb');
    return p.outline();
  },
  knight() { // 빈 갑옷
    const p = new Px(26, 26);
    p.taper([[13, 5], [19, -1], [23, 6]], 2.6, 1.2, R.flesh);
    p.ell(5, 20, 4.4, 4.2, R.steel).ell(21, 20, 4.4, 4.2, R.steel).rect(7, 18, 12, 6, R.steel[1]);
    p.ell(13, 12, 9, 9, R.steel).rect(12, 3, 2, 18, R.steel[3]).rect(14, 4, 1, 17, R.steel[1]);
    p.rect(5, 11, 16, 4, INK).rect(7, 12, 4, 2, '#7ef0ff').rect(15, 12, 4, 2, '#7ef0ff').set(7, 12, '#fff').set(15, 12, '#fff');
    p.rect(4, 10, 18, 1, R.bronze[3]).rect(4, 15, 18, 1, R.bronze[2]);
    for (const x of [8, 10, 15, 17]) p.rect(x, 17, 1, 3, INK);
    return p.outline();
  },
};

// 특성 몬스터와 황금 몬스터: 실루엣만 봐도 구별되게 그린다.
export const traits = {
  jelly: () => jelly(), fox: () => fox(),
  hard() { // 바위 골렘
    const p = new Px(26, 26), S = ['#2c333f', '#4d5866', '#7d8a98', '#b9c5cf'];
    p.ell(4, 17, 4, 5, S).ell(22, 17, 4, 5, S).ell(8, 23, 3.6, 2.4, S).ell(18, 23, 3.6, 2.4, S);
    p.ell(13, 13, 10, 10.5, S).rect(5, 5, 16, 3, S[2]).rect(5, 5, 16, 1, S[3]);
    for (const [x, y] of [[7, 17], [8, 18], [8, 19], [9, 20], [18, 7], [17, 8], [18, 9], [17, 10], [12, 21], [13, 20]]) p.set(x, y, S[0]);
    p.rect(3, 9, 3, 2, '#4c9a7c').rect(18, 4, 4, 2, '#4c9a7c').set(20, 6, '#2f6d5f');
    p.rect(6, 11, 14, 4, S[0]).rect(8, 12, 3, 2, '#ffb52e').rect(15, 12, 3, 2, '#ffb52e').set(8, 12, '#fff3b8').set(15, 12, '#fff3b8');
    return p.outline();
  },
  bomb() { // 심지에 불이 붙은 폭탄 벌레
    const p = new Px(26, 26), B = ['#17131f', '#2a2438', '#4a4160', '#8a80a8'];
    for (const x of [6, 12, 18]) p.taper([[x, 20], [x - 1, 23], [x + (x - 12) / 4, 25]], 1.2, .8, '#6b2a2a');
    p.taper([[16, 6], [18, 2], [21, 3]], 1.1, .9, R.brown).ell(13, 14.5, 10, 9.2, B).rect(11, 4, 6, 3, '#6e3a22').rect(11, 4, 6, 1, '#dc9a48');
    p.ell(22, 3, 2.6, 2.6, ['#ef5a24', '#ffb52e', '#fff3b8']).set(22, 0, '#ffb52e').set(25, 3, '#ffb52e');
    p.rect(3, 18, 20, 2, '#c8323c').rect(3, 18, 20, 1, '#ff6a5a').ell(8, 9, 2.4, 1.6, '#cfc6e8');
    p.rect(8, 12, 3, 4, '#ff5a4a').rect(15, 12, 3, 4, '#ff5a4a').set(8, 12, '#ffd0a0').set(15, 12, '#ffd0a0').rect(8, 11, 2, 1, INK).rect(16, 11, 2, 1, INK);
    return p.outline();
  },
  heal() { // 초록 두건의 치유 사제
    const p = new Px(26, 26), H = ['#124034', '#1f7a58', '#3fc48a', '#b8ffd8'];
    p.taper([[13, 8], [10, 3], [14, 1]], 5, 1.4, H).ell(13, 17, 9.5, 8.5, H, (x, y) => y <= 24).ell(13, 11, 8, 7, H);
    p.ell(13, 12.5, 5.6, 4.6, '#12161f').rect(9, 11, 3, 3, '#b8ffd8').rect(15, 11, 3, 3, '#b8ffd8').set(9, 11, '#fff').set(15, 11, '#fff');
    p.rect(11, 17, 4, 8, '#fff8f0').rect(9, 19, 8, 4, '#fff8f0').rect(12, 18, 2, 6, '#ff5a7a').rect(10, 20, 6, 2, '#ff5a7a');
    p.rect(22, 6, 2, 18, '#a8652f').ell(23, 5, 2.6, 2.6, H);
    return p.outline();
  },
  shield() { // 큰 방패를 앞세운 병사. 방패는 아래쪽(토끼 쪽)을 가린다.
    const p = new Px(26, 26), b = R.bronze;
    p.ell(13, 9, 8, 7.6, R.steel).rect(12, 1, 2, 6, '#c8323c').rect(11, 1, 1, 4, '#ff6a5a').rect(6, 8, 14, 3, INK).rect(8, 9, 3, 1, '#ffd25a').rect(15, 9, 3, 1, '#ffd25a');
    p.rect(1, 13, 24, 10, b[2]).rect(1, 13, 24, 2, b[4]).rect(1, 21, 24, 2, b[1]).rect(1, 13, 2, 10, b[3]).rect(23, 13, 2, 10, b[1]).rect(3, 15, 20, 6, '#3f74ad').rect(3, 15, 20, 1, '#78b4dd');
    p.ell(13, 18, 3.6, 3.4, b.slice(1)).set(12, 16, '#fff'); for (const x of [2, 23]) for (const y of [14, 21]) p.set(x, y, INK);
    return p.outline();
  },
  gold() { // 보물을 이고 달아나는 황금 도깨비불
    const p = new Px(30, 26), A = ['#8a4a10', '#dc8a1c', '#ffd23e', '#fff8c0'];
    p.ell(9, 23, 3.4, 2, A).ell(20, 23, 3.4, 2, A).ell(15, 15.5, 9.5, 8.4, A).taper([[7, 11], [3, 9], [2, 5]], 2.2, .8, A).taper([[23, 11], [27, 9], [28, 5]], 2.2, .8, A);
    p.rect(8, 1, 14, 7, R.brown[2]).rect(8, 1, 14, 2, R.brown[3]).rect(8, 4, 14, 1, R.bronze[4]).rect(14, 3, 3, 3, '#ffdc92').set(15, 4, INK);
    p.rect(10, 12, 3, 5, INK).rect(18, 12, 3, 5, INK).rect(10, 12, 2, 2, '#fff').rect(18, 12, 2, 2, '#fff').rect(13, 18, 5, 2, '#8a2a1c').rect(14, 18, 3, 1, '#fff');
    p.set(8, 16, '#ff9a6a').set(22, 16, '#ff9a6a');
    return p.outline();
  },
};
const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
export function diceMob(n) { // 다리 달린 주사위. 지금 보이는 눈이 곧 효과다.
  if (pictures.dice) { // 그림의 빈 앞면에 눈을 찍는다.
    const p = new Px(pictures.dice.w, pictures.dice.h), c = n === 1 ? '#5ae08a' : n === 6 ? '#ffd23e' : '#fff', r = n === 1 ? 6 : 4; p.p = [...pictures.dice.p];
    for (const [i, j] of PIPS[n]) p.ell(10 + i * 8, 25 + j * 8.5, r + 1, r + 1, '#3a1a5a').ell(10 + i * 8, 25 + j * 8.5, r, r, c);
    return p;
  }
  const p = new Px(26, 26), v = ['#3a1a5a', '#6a3aa0', '#a06ae0', '#dcc0ff'], c = n === 1 ? '#5ae08a' : n === 6 ? '#ffd23e' : '#fff';
  for (const x of [7, 18]) p.rect(x, 21, 3, 4, v[1]).rect(x - 1, 24, 4, 1, v[2]);
  p.taper([[5, 5], [2, 3], [2, 0]], 1.6, .7, R.horn).taper([[20, 5], [23, 3], [23, 0]], 1.6, .7, R.horn);
  p.rect(3, 4, 20, 18, v[2]).rect(4, 3, 18, 20, v[2]).rect(4, 3, 18, 2, v[3]).rect(3, 4, 2, 17, v[3]).rect(21, 5, 2, 16, v[1]).rect(4, 21, 18, 2, v[1]);
  const at = PIPS[n];
  for (const [i, j] of at) { const x = 7 + i * 5, y = 5 + j * 5, r = n === 1 ? 7 : 4; p.rect(x - (r - 3) / 2, y - (r - 3) / 2, r, r, v[0]).rect(x - (r - 3) / 2, y - (r - 3) / 2, r - 1, r - 1, c); }
  return p.outline();
}

// 사용자가 준 그림(img/*.png)을 도트 그대로 읽는다. 읽지 못하면 아래의 코드 그림을 대신 쓴다.
const pictures = {};
export const pictured = id => !!pictures[id];
export async function loadPictures(names) {
  await Promise.all(names.map(async id => {
    const im = new Image(); im.src = `img/${id}.png`;
    try { await im.decode(); } catch { return; }
    const o = document.createElement('canvas'); o.width = im.width; o.height = im.height;
    const g = o.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, o.width, o.height).data, p = new Px(o.width, o.height);
    for (let i = 0; i < p.p.length; i++) if (d[i * 4 + 3] > 127) p.p[i] = `rgb(${d[i * 4]},${d[i * 4 + 1]},${d[i * 4 + 2]})`;
    pictures[id] = p;
  }));
}
const mix = (c, to, k) => { const f = v => (v.startsWith('rgb') ? v.match(/\d+/g).map(Number) : [1, 3, 5].map(i => parseInt(v.length === 4 ? v[(i + 1) / 2] .repeat(2) : v.slice(i, i + 2), 16))), a = f(c), b = f(to), l = (a[0] * .3 + a[1] * .59 + a[2] * .11) / 150; return `rgb(${a.map((v, i) => Math.round(Math.min(255, v * (1 - k) + b[i] * l * k))).join()})`; };
const tinted = (px, color, k = .72) => { const o = new Px(px.w, px.h); o.p = px.p.map(c => c && (c === INK ? c : mix(c, color, k))); return o; };
// img/<이름>.png를 넣고 theme.json의 pictures에 이름을 적으면 그 그림을 쓴다. 아래 모습은 그림을 읽지 못했을 때의 대역이다.
const STAND = { crab: ['eye', '#ff8a5a'], lily: ['mushroom', '#ff8ac8'], frog: ['slime', '#5ac8f0'], rock: ['skull', '#c8c4e8'], moth: ['lantern', '#b07aff'], mask: ['knight', '#ffb0dc'] };
export function monster(id) {
  if (pictures[id]) return pictures[id];
  if (STAND[id]) return tinted(monsters[STAND[id][0]](), STAND[id][1]);
  return (monsters[id] || traits[id])();
}
export function jelly() { // 물방울 해파리 (대역)
  const p = new Px(26, 26), J = ['#1a5a8a', '#3aa0d0', '#8ae8ff', '#e8ffff'];
  for (const x of [6, 11, 16, 20]) p.taper([[x, 14], [x + 2, 19], [x - 1, 24]], 1.6, .8, J);
  p.ell(13, 11, 11, 9.5, J, (x, y) => y <= 15).ell(13, 9, 4, 3, '#ff9ad0').rect(8, 12, 2, 3, INK).rect(17, 12, 2, 3, INK).set(8, 12, '#fff').set(17, 12, '#fff');
  return p.outline();
}
export function fox() { // 그림자 여우 (대역)
  const p = new Px(26, 26), F = ['#1c1238', '#38246a', '#6a4ab0', '#b08af0'];
  p.taper([[7, 9], [4, 5], [4, 1]], 3.4, .8, F).taper([[19, 9], [22, 5], [22, 1]], 3.4, .8, F).taper([[20, 21], [26, 18], [23, 11]], 3, 1.2, F);
  p.ell(13, 19, 8, 5.6, F).ell(13, 12.5, 9.4, 7.6, F).ell(13, 16.5, 4, 3, F[3]).rect(12, 15, 3, 2, INK).rect(7, 11, 4, 2, '#ffd25a').rect(16, 11, 4, 2, '#ffd25a').rect(9, 11, 1, 2, INK).rect(17, 11, 1, 2, INK);
  return p.outline();
}
export function carp(mad) { // 보스 월영 잉어 (대역)
  const p = new Px(78, 52), B = mad ? ['#2a1040', '#5a2a78', '#a04a9a', '#ff9ac0'] : ['#0e2c5a', '#1c5a9a', '#3a9ad0', '#a8f0ff'], y = '#fff3b8';
  p.taper([[14, 22], [4, 14], [1, 6]], 7, 2, B).taper([[64, 22], [74, 14], [77, 6]], 7, 2, B).taper([[12, 32], [5, 38], [2, 46]], 6, 2, B).taper([[66, 32], [73, 38], [76, 46]], 6, 2, B);
  p.ell(39, 26, 31, 23, B);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const x = 12 + i * 7 + (r % 2) * 3, Y = 9 + r * 5; if (p.get(x, Y) && p.get(x + 4, Y)) p.rect(x, Y, 5, 1, B[3]).set(x, Y + 1, B[3]).set(x + 4, Y + 1, B[3]); }
  p.ell(39, 9, 6, 6, y).ell(42, 7, 5.4, 5.4, B[1]);
  for (const x of [22, 56]) p.ell(x, 23, 7, 6.5, INK).ell(x, 23, 5.6, 5.2, mad ? '#ff4a5a' : '#ffd25a').ell(x, 23, 2.4, 3.6, INK).set(x - 2, 20, '#fff').set(x - 1, 20, '#fff');
  p.ell(39, 38, 13, 6.5, B[2]).ell(39, 39, 10, 4.2, INK).ell(39, 40, 6, 2, mad ? '#ffb0d8' : '#c8f8ff');
  p.taper([[24, 37], [14, 40], [12, 49]], 1.6, .8, y).taper([[54, 37], [64, 40], [66, 49]], 1.6, .8, y);
  if (mad) for (const c of [[[30, 12], [26, 18], [32, 28]], [[50, 14], [46, 22], [52, 30]]]) for (let i = 1; i < c.length; i++) for (let t = 0; t <= 8; t++) p.set(c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t / 8, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t / 8, '#ffffff');
  return p.outline();
}
export function eclipse(mad) { // 마지막 보스 그믐 (대역)
  const p = new Px(76, 66), N = ['#05040c', '#120c26', '#241a48', '#4a3a8a'], y = mad ? '#fff3b8' : '#c9b8ff';
  p.ell(8, 46, 7, 9, N).ell(68, 46, 7, 9, N); for (const x of [3, 7, 11, 65, 69, 73]) p.rect(x, 53, 2, 5, y);
  p.ell(38, 35, 29, 28, N).ell(38, 35, 29, 28, y, (x, Y) => (x - 38) ** 2 + (Y - 39) ** 2 > 29 ** 2 && Y < 40); // 초승달 왕관
  let s = 9; for (let i = 0; i < 46; i++) { s = (s * 16807) % 2147483647; const x = 14 + s % 48, Y = 16 + (s >> 8) % 42; if (p.get(x, Y) && p.get(x, Y) !== y) p.set(x, Y, i % 5 ? '#8a7ac8' : '#fff'); }
  for (const [x, k] of [[25, 1], [51, -1]]) { p.ell(x, 29, 7, 4.5, mad ? '#ff5a8a' : '#ffd25a').ell(x + k, 29, 2, 4, INK); for (let i = 0; i < 14; i++) p.rect(x - 7 + i, 23 + Math.round((k > 0 ? i : 13 - i) * .3), 1, 3, N[0]); }
  p.ell(38, 46, 18, 9, INK, (x, Y) => Y >= 43); if (mad) p.ell(38, 48, 12, 5, ['#ffd25a', '#fff3b8', '#fff']);
  for (let i = 0; i < 7; i++) { const x = 22 + i * 5; p.rect(x, 43, 3, 2, '#fff').set(x + 1, 45, '#fff'); }
  return p.outline(mad ? '#7a4ab8' : '#3a2a6a');
}
export const bossArt = (i, mad) => pictures[`${['gate', 'carp', 'eclipse'][i]}${mad ? '-mad' : ''}`] || [gate, carp, eclipse][i](mad);

// 눈 감은 모습: 눈 자리를 털색으로 덮고 감은 선을 긋는다.
export function rabbitBlink() {
  const q = pictures.hero, p = new Px(q.w, q.h); p.p = q.p.slice();
  const fur = p.get(30, 34);
  for (const x of [20, 34]) p.rect(x, 31, 8, 7, fur).rect(x + 1, 35, 6, 1, INK).set(x, 34, INK).set(x + 7, 34, INK);
  return p;
}

// 주인공: 망토를 두른 토끼 포수. 눈동자는 render.js가 조준 방향에 맞춰 그린다.
export function rabbit(eyesOn = false) {
  if (pictures.hero) return pictures.hero;
  const p = new Px(28, 34), F = ['#6f6480', '#a89db4', '#ddd3dc', '#fff8f0'];
  p.taper([[9, 14], [6, 8], [8, 3]], 3.6, 2.4, F).taper([[9, 13], [7, 8], [8, 4]], 1.5, 1, '#f09aa8');
  p.taper([[19, 14], [21, 6], [25, 8]], 3.6, 2.3, F).taper([[19, 13], [21, 8], [23, 7]], 1.4, .9, '#f09aa8');
  p.ell(14, 28, 11, 7.5, R.cape, (x, y) => y <= 32).ell(14, 29, 4.6, 5, F, (x, y) => y <= 32);
  p.ell(8, 32, 4, 2, F, (x, y) => y <= 32).ell(20, 32, 4, 2, F, (x, y) => y <= 32);
  p.ell(14, 17.5, 9.8, 7.6, F).ell(7, 20, 1.8, 1.2, '#f4b0b4').ell(21, 20, 1.8, 1.2, '#f4b0b4');
  p.rect(6, 24, 16, 2, R.cape[3]).rect(6, 25, 16, 1, R.cape[1]).ell(14, 25, 1.8, 1.6, R.bronze);
  p.rect(13, 19, 3, 1, '#e0607c').set(14, 20, '#e0607c').rect(13, 21, 3, 2, '#fff').set(14, 22, F[1]);
  if (eyesOn) for (const x of [9, 17]) p.rect(x, 15, 3, 4, INK).rect(x, 15, 1, 2, '#fff');
  return p.outline();
}
// 세 친구
const G = { gold: ['#6b3a1c', '#a8652f', '#dc9a48', '#ffd08a'], cream: ['#a89078', '#d8c4a8', '#f6e8cf', '#fffaf0'], tan: ['#4a3226', '#7a5540', '#a87d5c', '#d0a884'], ash: ['#3a3846', '#5e5c70', '#8a889e', '#b8b8cc'] };
const face = (p, a, b, y, w = 3, h = 4) => { for (const x of [a, b]) p.rect(x, y, w, h, INK).rect(x, y, 1, 2, '#fff'); };
export const friend = id => pictures[id] || friends[id]();
export const friends = {
  hamster() { // 볼이 빵빵한 햄스터
    const p = new Px(28, 26);
    for (const x of [6, 21]) p.ell(x, 6, 3.4, 3.4, G.gold).ell(x, 6.6, 1.8, 1.8, '#f09aa8');
    p.ell(14, 18, 10, 6.6, G.gold, (x, y) => y <= 23).ell(14, 19, 6, 5, G.cream, (x, y) => y <= 23).ell(9, 23.4, 3, 1.4, '#f0b8a8').ell(19, 23.4, 3, 1.4, '#f0b8a8');
    p.ell(14, 11.5, 11, 8, G.gold).ell(6.6, 14, 4.6, 4, G.cream).ell(21.4, 14, 4.6, 4, G.cream).ell(14, 15, 4, 3, G.cream).rect(13, 4, 3, 5, '#a8652f');
    face(p, 8, 18, 9); return p.rect(13, 13, 3, 1, '#e0607c').set(14, 14, '#e0607c').rect(13, 16, 3, 2, '#fff').set(14, 17, '#d8c4a8').ell(5.4, 15, 1.4, .9, '#f4a8a0').ell(22.6, 15, 1.4, .9, '#f4a8a0').outline();
  },
  quokka() { // 늘 웃는 쿼카
    const p = new Px(28, 32);
    p.taper([[21, 27], [26, 28], [27, 22]], 1.8, .8, G.tan);
    for (const x of [6, 21]) p.ell(x, 5.4, 3.6, 4, G.tan).ell(x, 6, 2, 2.4, '#c88a78');
    p.ell(14, 24, 9, 8, G.tan, (x, y) => y <= 30).ell(14, 25.5, 5, 5.6, G.cream, (x, y) => y <= 30).ell(8, 30, 3.6, 1.4, G.tan).ell(20, 30, 3.6, 1.4, G.tan).ell(8, 21, 1.8, 2.8, G.tan).ell(20, 21, 1.8, 2.8, G.tan);
    p.ell(14, 11.5, 10, 8.4, G.tan).ell(14, 14.6, 6, 4.4, G.cream);
    face(p, 7, 18, 8); p.ell(14, 11.6, 2.4, 1.6, INK).set(13, 11, '#8a889e');
    for (let i = -4; i <= 4; i++) p.set(14 + i, 16 - Math.round(Math.abs(i) * .55), '#6b2a2a'); // 웃는 입
    return p.rect(12, 16, 5, 1, '#6b2a2a').rect(13, 17, 3, 1, '#f08a90').ell(6, 14, 1.5, 1, '#f0907a').ell(22, 14, 1.5, 1, '#f0907a').outline();
  },
  squirrel() { // 큰 눈의 날다람쥐
    const p = new Px(30, 28);
    p.taper([[23, 23], [29, 18], [26, 7]], 2.6, 3.4, G.ash);
    for (const x of [8, 19]) p.taper([[x, 7], [x, 4], [x + (x < 12 ? -1 : 1), 2]], 2.4, 1, G.ash);
    p.ell(13.5, 20, 9.6, 6.4, G.ash, (x, y) => y <= 25).ell(13.5, 21, 5.4, 5, G.cream, (x, y) => y <= 25).taper([[5, 16], [1, 20], [5, 25]], 1.6, 1, G.cream).taper([[22, 16], [25, 20], [22, 25]], 1.4, 1, G.cream);
    p.ell(13.5, 10.8, 9.6, 7.4, G.ash).ell(13.5, 14, 4.6, 3.2, G.cream);
    for (const x of [8, 19]) p.ell(x, 10.6, 2.9, 3.1, INK).rect(x - 2, 9, 2, 2, '#fff').set(x + 1, 12, '#5e5c70');
    return p.rect(13, 12, 2, 1, '#e0607c').rect(13, 14, 2, 1, '#5e4a50').ell(4.8, 14, 1.4, .9, '#f4a8a0').ell(22, 14, 1.4, .9, '#f4a8a0').outline();
  },
};
export function glide() { // 비막을 펼친 날다람쥐
  if (pictures.glide) return pictures.glide;
  const p = new Px(44, 28);
  p.taper([[31, 16], [38, 14], [42, 8]], 3, 2.4, G.ash);
  for (let y = 0; y < 20; y++) { const h = Math.round(17 * Math.sin(Math.PI * (y + 3) / 25)); p.rect(20 - h, 5 + y, h * 2, 1, y < 3 ? G.ash[3] : y > 15 ? G.cream[1] : G.cream[2]).set(20 - h, 5 + y, G.ash[1]).set(19 + h, 5 + y, G.ash[1]); }
  p.ell(20, 14, 7.5, 10, G.ash).ell(20, 9, 8.4, 6.6, G.ash).ell(20, 12, 4, 2.8, G.cream);
  for (const [x, y] of [[4, 6], [36, 6], [6, 23], [34, 23]]) p.ell(x, y, 2, 1.8, '#f0b8a8');
  for (const x of [15, 25]) p.ell(x, 9, 2.7, 2.9, INK).rect(x - 2, 7, 2, 2, '#fff');
  return p.rect(19, 11, 2, 1, '#e0607c').outline();
}
// 당근 미사일(오른쪽을 향함), 별, 초승달 칼날, 박쥐
export function missile(k) {
  const p = new Px(20, 11), C = ['#8a3416', '#d9601e', '#ff9a3c', '#ffd08a'];
  for (let x = 5; x < 18; x++) { const h = x < 14 ? 3.4 - Math.max(0, 8 - x) * .3 : (18 - x) * .8; for (let y = -Math.round(h); y <= Math.round(h); y++) p.set(x, 5 + y, C[y < -h / 3 ? 3 : y < h / 3 ? 2 : 1]); }
  p.rect(9, 3, 1, 2, C[0]).rect(12, 6, 1, 2, C[0]).taper([[5, 4], [3, 2], [1, 1]], 1.3, .6, '#6cc24a').taper([[5, 6], [3, 8], [1, 9]], 1.3, .6, '#35803a');
  p.outline(); return k ? p : p;
}
export function star(hue) {
  const p = new Px(17, 17), [a, b, c] = { gold: ['#ffb52e', '#ffe25a', '#fff8d0'], moon: ['#2fb0c0', '#7bf0e6', '#e8fffc'], pink: ['#e0459a', '#ff8ac8', '#fff0f8'] }[hue];
  for (let i = 0; i < 5; i++) { const t = -Math.PI / 2 + i * 1.2566; p.taper([[8, 8], [8 + Math.cos(t) * 4, 8 + Math.sin(t) * 4], [8 + Math.cos(t) * 7.4, 8 + Math.sin(t) * 7.4]], 3, .5, a); }
  return p.ell(8, 8, 3.8, 3.8, b).ell(7, 7, 1.8, 1.8, c).outline('#2a1833');
}
export function crescent() { const p = new Px(26, 26); p.ell(13, 13, 11, 11, ['#3a9ad0', '#7be0f4', '#d0faff', '#ffffff']); return cut(p, 18, 9, 9.6).outline('#1a3a66'); }
export function bat(up) {
  const own = pictures[up ? 'bat0' : 'bat1']; if (own) return own;
  const p = new Px(22, 16), V = ['#2f1a52', '#5a3390', '#8f5ad0', '#c9a0ff'], y = up ? 3 : 11;
  for (const s of [-1, 1]) { p.taper([[11 + s * 3, 8], [11 + s * 7, up ? 1 : 9], [11 + s * 9, y]], 2.6, .8, V); for (const k of [5, 8]) p.taper([[11 + s * k, up ? 5 : 9], [11 + s * k, up ? 7 : 11], [11 + s * (k + .6), up ? 9 : 13]], 1.2, .4, V[1]); }
  p.ell(11, 8.5, 4, 4, V).taper([[9, 5], [8, 3], [8, 2]], 1.2, .5, V[2]).taper([[13, 5], [14, 3], [14, 2]], 1.2, .5, V[2]);
  return p.rect(9, 7, 2, 2, '#ffe25a').rect(12, 7, 2, 2, '#ffe25a').set(10, 11, '#fff').set(12, 11, '#fff').outline();
}
export function lamp() { const p = new Px(11, 15), b = R.bronze; return p.rect(4, 1, 3, 1, b[3]).set(3, 2, b[3]).set(7, 2, b[3]).rect(3, 3, 5, 2, b[2]).rect(3, 3, 5, 1, b[4]).rect(2, 5, 7, 6, '#ffd25a').rect(4, 6, 3, 4, '#fff8d8').rect(2, 5, 1, 6, b[2]).rect(8, 5, 1, 6, b[2]).rect(2, 11, 7, 2, b[2]).rect(2, 11, 7, 1, b[3]).outline(); }
export function elder() { // 옛 스승: 수염이 긴 늙은 토끼
  if (pictures.elder) return pictures.elder;
  const p = new Px(30, 40), F = ['#7f8cc0', '#aab8e4', '#d4defa', '#ffffff'];
  p.taper([[10, 16], [6, 12], [4, 18]], 3.4, 2.2, F).taper([[20, 16], [22, 7], [21, 2]], 3.4, 2.2, F);
  p.ell(15, 31, 12, 9, ['#4a5a9c', '#6b7cc0', '#93a4dc', '#c0ccf4'], (x, y) => y <= 38).ell(15, 20, 9.8, 7.6, F);
  p.rect(8, 16, 5, 2, '#fff').rect(18, 16, 5, 2, '#fff').rect(9, 20, 4, 1, '#3a4678').rect(18, 20, 4, 1, '#3a4678').rect(14, 22, 3, 1, '#8a6ac0');
  for (let y = 0; y < 13; y++) { const h = Math.max(0, 5 - Math.floor(y * .42)); p.rect(15 - h, 24 + y, h * 2 + 1, 1, y % 3 ? '#ffffff' : '#d4defa'); }
  return p.outline('#4a5a9c');
}
// 빛을 되찾아 올라가는 주민의 영혼
export function soul(i) {
  const p = new Px(14, 17), F = ['#8fd8e0', '#c4f4f4', '#f0ffff', '#ffffff'];
  i === 0 ? p.taper([[4, 6], [3, 3], [4, 1]], 1.6, 1, F).taper([[9, 6], [10, 3], [9, 1]], 1.6, 1, F) : i === 1 ? p.ell(3, 4, 2, 2, F).ell(10, 4, 2, 2, F) : p.taper([[7, 5], [8, 2], [11, 2]], 1.4, .8, F);
  p.ell(6.5, 8, 5, 4.6, F).taper([[6, 11], [6, 14], [10, 15]], 3.4, .8, F);
  return p.rect(4, 7, 1, 2, '#2a5a78').rect(8, 7, 1, 2, '#2a5a78').set(5, 10, '#2a5a78').set(6, 11, '#2a5a78').set(7, 10, '#2a5a78').outline('#5ab0c4');
}
// 이야기 배경
export function sky() {
  const w = 182, h = 262, p = new Px(w, h), C = ['#070918', '#0d1230', '#151d48', '#202c60', '#30407a', '#465a94'];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.p[y * w + x] = C[Math.min(5, Math.max(0, Math.floor(y / h * 5.4 + (BAYER[y & 3][x & 3] / 16 - .5) * .9)))];
  return p;
}
export function hill() {
  const w = 182, h = 262, p = new Px(w, h); let s = 31; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const far = x => 182 + Math.round(Math.sin(x * .035 + 1) * 10 + Math.sin(x * .09) * 4), near = x => 224 + Math.round(Math.cos(x * .03 - 2.6) * 4);
  for (let x = 0; x < w; x++) { for (let y = far(x); y < h; y++) p.set(x, y, y < far(x) + 2 ? '#2c3a6e' : '#18214a'); }
  for (const [x, y, r] of [[18, 184, 1], [36, 189, .8], [58, 193, .9], [142, 176, .8], [162, 180, 1]]) { const W2 = Math.round(14 * r), H2 = Math.round(10 * r); for (let i = 0; i < H2; i++) p.rect(x - i, y - H2 - 4 + i, i * 2 + 1, 1, '#0f1534'); p.rect(x - W2 / 2, y - 5, W2, 12, '#131a3e').rect(x - 2, y - 1, 3, 3, '#ffcf70').set(x - 1, y, '#fff3b8'); }
  for (let x = 0; x < w; x++) for (let y = near(x); y < h; y++) p.set(x, y, y < near(x) + 1 ? '#4a6a6a' : y < near(x) + 3 ? '#24403f' : BAYER[y & 3][x & 3] < 3 && rnd() < .5 ? '#1d3436' : '#14242a');
  for (let i = 0; i < 70; i++) { const x = rnd() * w, y = near(Math.round(x)); p.rect(x, y - 1 - rnd() * 2, 1, 3, rnd() < .5 ? '#4a6a6a' : '#365654'); }
  return p;
}
export function moon(lit) {
  const p = new Px(66, 66), M = lit ? ['#a9b6e0', '#d4ddf6', '#f4f7ff', '#ffffff'] : ['#0b0e22', '#12173a', '#1a2148', '#222b58'], c = lit ? '#bccaee' : '#0e1330';
  p.ell(32, 32, 30, 30, M);
  for (const [x, y, r] of [[22, 22, 6], [42, 18, 4], [44, 40, 8], [24, 45, 5], [34, 31, 3], [14, 34, 3]]) p.ell(x, y, r, r * .9, c).ell(x + 1, y + 1, r * .72, r * .62, lit ? '#dbe4fa' : '#161c42');
  return p;
}
export function crypt() { // 묘지 입구
  const p = new Px(54, 62), S = ['#1b2140', '#283058', '#38426e', '#4c5888'];
  for (let i = 0; i < 16; i++) p.rect(26 - i * 1.6, 3 + i, i * 3.2 + 2, 1, S[i < 2 ? 3 : 2]);
  p.rect(3, 19, 48, 42, S[1]).rect(2, 18, 50, 3, S[3]); for (let y = 24; y < 60; y += 6) for (let x = 3 + (y / 6 % 2) * 5; x < 50; x += 10) p.rect(x, y, 9, 5, S[2]);
  p.ell(27, 40, 14, 16, S[3], (x, y) => y < 41).rect(13, 40, 28, 21, S[3]).ell(27, 41, 11.6, 13.4, '#05060f', (x, y) => y < 42).rect(16, 41, 23, 20, '#05060f');
  return p.ell(27, 12, 4, 4, '#7f8cc0').ell(29, 11, 3.4, 3.4, S[2]).outline('#0a0d20');
}
// 당근 대포
export function barrel() {
  if (pictures.cannon) return pictures.cannon;
  const p = new Px(15, 26), C = ['#8a3416', '#c9551c', '#f08a2c', '#ffc46a'];
  p.taper([[7, 22], [5, 24], [4, 25]], 1.3, .6, '#6cc24a').taper([[7, 22], [9, 24], [11, 25]], 1.3, .6, '#35803a');
  for (let y = 3; y < 22; y++) { const h = Math.round(5.2 - y * .16); for (let x = -h; x <= h; x++) p.set(7 + x, y, C[x < -h / 2 ? 3 : x < 1 ? 2 : x < h * .7 ? 1 : 0]); }
  for (const [x, y] of [[4, 10], [8, 13], [5, 17]]) p.rect(x, y, 3, 1, C[0]);
  p.rect(1, 1, 13, 4, R.bronze[2]).rect(1, 1, 13, 1, R.bronze[4]).rect(1, 4, 13, 1, R.bronze[1]).rect(4, 1, 7, 1, INK);
  return p.outline();
}
export function ball(kind) {
  const p = new Px(9, 9), [ramp, line] = { moon: [['#1d8f86', '#4fdcc4', '#c8fff0', '#ffffff'], '#0f4a55'], gold: [['#a8652f', '#ffb52e', '#ffe88a', '#ffffff'], '#6e3a22'], smash: [['#c22d6e', '#ff6fae', '#ffd0e4', '#ffffff'], '#4f1538'], small: [['#b8431f', '#ff8a3c', '#ffd08a', '#ffffff'], '#5a1f18'] }[kind] || [['#7f86c8', '#c4cdf5', '#f4fbff', '#ffffff'], '#2a2350'];
  return p.ell(4, 4, 3.4, 3.4, ramp).outline(line);
}
export function gem() { return new Px(9, 11).map(['...a...', '..aab..', '.aaabb.', 'caaabbd', '.caabd.', '..cbd..', '...d...'], 1, 2, { a: '#f0c4ff', b: '#c46bf2', c: '#ffffff', d: '#7a34b0' }).outline('#2a1040'); }
// 능력 아이콘 20×20
const orb = (p, x, y, r, ramp) => p.ell(x, y, r, r, ramp);
const W = ['#7f86c8', '#c4cdf5', '#f4fbff', '#ffffff'], FIRE = ['#a3271f', '#ef5a24', '#ffb52e', '#fff3b8'], VIO = ['#2f1a52', '#5a3390', '#8f5ad0', '#c9a0ff'];
export const icons = {
  split() { const p = new Px(20, 20); p.taper([[4, 16], [7, 12], [9, 9]], 1, .8, '#c4cdf5'); return orb(orb(orb(p, 6, 14, 4, W), 14, 13, 2.8, FIRE), 11, 5, 2.8, FIRE).outline(); },
  blast() { const p = new Px(20, 20); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .2, r = i % 2 ? 7 : 8.5; p.taper([[10, 10], [10, 10], [10 + Math.cos(a) * r, 10 + Math.sin(a) * r]], 3, .5, '#ef5a24'); } return p.ell(10, 10, 5.4, 5.4, FIRE).ell(9, 9, 2, 2, '#fff').outline(); },
  pierce() { const p = new Px(20, 20); p.taper([[3, 17], [8, 12], [13, 7]], 1.1, 1.1, R.brown); for (let i = 0; i < 7; i++) p.rect(11 + i, 2 + Math.max(0, i - 1), 1, 8 - i, i < 3 ? '#c4cdf5' : '#fff').rect(11, 9 - i, 6 - i + 1, 1, '#c4cdf5'); return p.taper([[12, 8], [15, 5], [18, 2]], 2.4, .5, W).outline(); },
  poison() { const p = new Px(20, 20); p.taper([[10, 9], [10, 5], [10, 2]], 4, .5, R.green).ell(10, 12, 6.6, 6, R.green); return p.rect(6, 11, 3, 3, INK).rect(11, 11, 3, 3, INK).rect(8, 16, 1, 2, INK).rect(10, 16, 1, 2, INK).rect(12, 16, 1, 1, INK).outline(); },
  bolt() { return new Px(20, 20).map(['......aaaab', '.....aaaab.', '....aaaab..', '...aaaab...', '..aaaaaaaab', '.bbbbaaaab.', '....aaaab..', '...aaaab...', '...aaab....', '..aaab.....', '..aab......', '.aab.......', '.ab........', '.b.........'], 4, 3, { a: '#ffe25a', b: '#e08a1c' }).outline(); },
  balls() { const p = new Px(20, 20); return orb(orb(orb(p, 6, 7, 4, W), 14, 7, 4, W), 10, 13.5, 4.4, W).outline(); },
  comet() { const p = new Px(20, 20); p.taper([[2, 3], [5, 7], [12, 13]], .6, 4.6, FIRE).taper([[2, 9], [5, 11], [10, 14]], .4, 2, '#ef5a24').taper([[9, 2], [10, 6], [14, 10]], .4, 2, '#ef5a24'); return p.ell(13, 13, 4.6, 4.6, FIRE).ell(12, 12, 1.8, 1.8, '#fff').outline(); },
  storm() { const p = new Px(20, 20); p.ell(6, 7, 4.4, 3.8, VIO).ell(13, 6, 5, 4.4, VIO).ell(10, 9, 7.6, 3, VIO); return p.map(['..aab', '.aab.', 'aaaab', '.aab.', '.ab..', '.b...'], 8, 12, { a: '#c6f57c', b: '#6cc24a' }).map(['.ab', 'aab', '.b.'], 3, 13, { a: '#c6f57c', b: '#6cc24a' }).outline(); },
  lance() { const p = new Px(20, 20); p.ell(8, 11, 7, 7, R.teal).ell(11, 8, 6, 6, INK); for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) if (p.get(x, y) === INK) p.p[y * 20 + x] = null; return p.taper([[4, 17], [10, 11], [17, 3]], 1.4, .6, W).ell(16, 4, 2.2, 2.2, W).outline(); },
};
// 초유니크 아이콘
const cut = (p, x, y, r) => { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if ((i - x) ** 2 + (j - y) ** 2 <= r * r) p.p[j * p.w + i] = null; return p; };
Object.assign(icons, {
  sword() { const p = new Px(20, 20); p.ell(9, 8, 7.4, 7.4, R.teal); cut(p, 12, 5, 6.4); return p.taper([[9, 13], [12, 15], [16, 18]], 1.5, 1.3, R.bronze).outline(); },
  twin() { const p = new Px(20, 20), q = new Px(20, 20); p.ell(7, 8, 6, 6, R.amber); cut(p, 10, 6, 4.8); q.ell(13, 12, 6, 6, R.teal); cut(q, 10, 14, 4.8); q.p.forEach((c, i) => c && (p.p[i] = c)); return p.outline(); },
  sand() { const p = new Px(20, 20); for (let y = 0; y < 14; y++) { const h = Math.round(Math.abs(6.5 - y) * .8) + 1; p.rect(10 - h, 3 + y, h * 2, 1, y < 4 || (y > 7 && y < 10) ? '#cfe6f2' : '#ffc648'); } return p.rect(3, 1, 14, 2, R.bronze[3]).rect(3, 17, 14, 2, R.bronze[2]).outline(); },
  missile() { const p = new Px(20, 20), q = missile(); for (let y = 0; y < 11; y++) for (let x = 0; x < 20; x++) { const c = q.get(x, y); if (c && c !== INK) { const u = (x - 10) * .72, v = (y - 5) * .72; for (const o of [0, .5]) p.set(10 + u + v + o, 9.5 - u + v, c); } } return p.taper([[3, 17], [2, 18], [1, 19]], 1.6, .6, '#ffe25a').outline(); },
  meteor() { const p = new Px(20, 20); p.taper([[18, 1], [13, 6], [8, 12]], .6, 3, '#ff8ac8').taper([[18, 1], [13, 6], [8, 12]], .3, 1.6, '#fff0f8'); const q = star('gold'); q.p.forEach((c, i) => c && p.set(i % 17 * .76, 6.5 + Math.floor(i / 17) * .76, c)); return p.outline(); },
  blade() { const p = new Px(20, 20); p.ell(10, 10, 8.4, 8.4, ['#3a9ad0', '#7be0f4', '#d0faff', '#ffffff']); return cut(p, 14, 7, 7.6).outline('#1a3a66'); },
  orbit() { const p = new Px(20, 20); for (let i = 0; i < 40; i++) { const a = i * .157; p.set(10 + Math.cos(a) * 8, 10 + Math.sin(a) * 8, i % 4 < 2 ? '#a8652f' : '#dc9a48'); } for (const [x, y] of [[10, 2.6], [16.4, 13.6], [3.6, 13.6]]) p.ell(x, y, 2.8, 2.8, '#ffd25a').ell(x, y, 1.2, 1.2, '#fff8d8'); return p.ell(10, 10, 2.4, 2.4, '#fff8f0').outline(); },
  barrage() { const p = icons.meteor(), q = icons.missile(); for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) { const c = q.get(x, y); if (c && x > 7 && y < 13) p.set(x, y + 1, c); } return p; },
  cyclone() { const p = new Px(20, 20); for (let k = 0; k < 3; k++) for (let i = 0; i < 26; i++) { const a = k * 2.094 + i * .1, r = 2 + i * .27; p.ell(10 + Math.cos(a) * r, 10 + Math.sin(a) * r, .5 + i * .05, .5 + i * .05, i > 18 ? '#ffffff' : i > 9 ? '#a8f0ff' : '#3a9ad0'); } return p.ell(10, 10, 2, 2, '#fff8d8').outline('#1a3a66'); },
  spark() { const p = icons.bolt(); for (const [x, y] of [[2, 4], [17, 3], [2, 14], [17, 13]]) p.rect(x - 1, y, 3, 1, '#7be6d2').rect(x, y - 1, 1, 3, '#7be6d2'); return p; },
  phoenix() { const p = new Px(20, 20); p.taper([[4, 17], [7, 9], [15, 3]], 1.6, 3.6, FIRE).taper([[5, 14], [10, 12], [16, 8]], .6, 2, '#ef5a24'); return p.taper([[3, 18], [8, 11], [15, 4]], .6, .6, '#fff3b8').outline(); },
  judge() { const p = new Px(20, 20); return p.ell(10, 10, 8.4, 8.4, R.amber).ell(10, 10, 6.4, 3.8, INK).ell(10, 10, 5.6, 3, '#fff8f0').ell(10, 10, 2.4, 2.8, '#c22d6e').rect(9, 9, 1, 1, '#fff').outline(); },
});
// 새 능력 6종과 진화 3종
const flake = (p, x, y, r, c) => { for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6, dx = Math.cos(a), dy = Math.sin(a); for (let i = 0; i <= r; i += .5) p.set(x + dx * i, y + dy * i, c); for (const s of [-1, 1]) for (let i = 0; i < r * .35; i += .5) p.set(x + dx * r * .6 + Math.cos(a + s * .9) * i, y + dy * r * .6 + Math.sin(a + s * .9) * i, c); } return p; };
const ICE = ['#1a5a90', '#3aa0d8', '#9ae4ff', '#ffffff'];
const shieldShape = (p, ramp, edge) => { for (let y = 0; y < 17; y++) { const w = y < 8 ? 8 : Math.round(8 * Math.sqrt(1 - ((y - 8) / 9) ** 2)); p.rect(10 - w, 2 + y, w * 2, 1, edge); if (y > 1 && w > 2) p.rect(12 - w, 2 + y, w - 2, 1, ramp[2]).rect(10, 2 + y, w - 2, 1, ramp[1]); } return p.rect(4, 4, 4, 2, ramp[3]).rect(4, 6, 2, 3, ramp[3]); };
Object.assign(icons, {
  frost() { return flake(new Px(20, 20), 10, 10, 8.4, '#c8f4ff').ell(10, 10, 2.2, 2.2, '#fff').outline('#1a5a90'); },
  heavy() { const p = new Px(20, 20); p.taper([[4, 17], [8, 13], [12, 9]], 1.4, 1.4, R.brown); for (let i = 0; i < 9; i++) p.rect(6 + i, 6 - Math.round(i * .5) + i, 5, 6, i < 2 ? '#dfe6f2' : i < 6 ? '#98a4b8' : '#5e6a80'); return p.set(16, 2, '#ffd25a').set(18, 4, '#ffd25a').set(3, 6, '#ffd25a').set(5, 3, '#ffd25a').outline(); },
  crit() { const p = new Px(20, 20); p.taper([[10, 10], [10, 6], [10, 0]], 3, .4, FIRE).taper([[10, 10], [10, 14], [10, 20]], 3, .4, FIRE).taper([[10, 10], [6, 10], [0, 10]], 3, .4, FIRE).taper([[10, 10], [14, 10], [20, 10]], 3, .4, FIRE); return p.ell(10, 10, 3, 3, '#fff').outline(); },
  homing() { const p = new Px(20, 20); for (let i = 0; i < 40; i++) { const a = i * .157; p.ell(12 + Math.cos(a) * 6, 8 + Math.sin(a) * 6, .8, .8, '#ff5a4a'); } p.rect(11, 0, 2, 4, '#ff5a4a').rect(11, 12, 2, 4, '#ff5a4a').rect(4, 7, 4, 2, '#ff5a4a').rect(16, 7, 4, 2, '#ff5a4a').ell(12, 8, 1.6, 1.6, '#ffd0a0'); return orb(p.taper([[2, 12], [2, 17], [6, 17]], .8, .8, '#c4cdf5'), 7, 16, 3, W).outline(); },
  bounce() { const p = new Px(20, 20); p.rect(1, 17, 18, 2, R.bronze[2]).rect(1, 17, 18, 1, R.bronze[4]); for (let i = 0; i <= 12; i++) { p.set(3 + i * .45, 6 + i * .85, '#c4cdf5'); p.set(9 + i * .4, 16 - i * .75, '#ffd25a').set(9.8 + i * .4, 16 - i * .75, '#ffd25a'); } return orb(p, 14, 5, 4, W).outline(); },
  guard() { return shieldShape(new Px(20, 20), R.teal, R.bronze[3]).ell(10, 9, 3, 3, '#fff8d8').outline(); },
  quake() { const p = new Px(20, 20); p.rect(1, 12, 18, 7, '#6e3a22').rect(1, 12, 18, 2, '#dc9a48'); for (const [x, y] of [[10, 12], [9, 13], [10, 14], [11, 15], [10, 16], [9, 17], [10, 18], [5, 13], [4, 14], [5, 15], [15, 13], [16, 14], [15, 15]]) p.rect(x, y, 1, 1, '#fff3b8'); for (const x of [2, 16]) p.taper([[x + 1, 11], [x + 1, 8], [x + (x > 9 ? 2 : -1), 4]], 1.4, .5, FIRE); return orb(p, 10, 7, 5, FIRE).outline(); },
  hunter() { const p = new Px(20, 20); p.ell(10, 10, 9, 6, R.amber).ell(10, 10, 7.4, 4.8, INK).ell(10, 10, 6.6, 4.2, '#fff3b8').ell(10, 10, 3.6, 4, '#e0352c').ell(10, 10, 1.2, 3.4, INK).set(8, 8, '#fff'); for (const [x, y] of [[10, 1], [10, 17]]) p.rect(x - 1, y, 2, 2, '#ff5a4a'); return p.outline(); },
  armor() { const p = shieldShape(new Px(20, 20), ICE, '#dff8ff'); return flake(p, 10, 9, 5, '#fff').outline('#1a5a90'); },
});
// 달의 모양과 달빛 몰아치기, 당구 처치
export function lunar(k) {
  const p = new Px(20, 20), L = ['#8fa0d8', '#c9d6f6', '#f4f7ff', '#ffffff'];
  p.ell(10, 10, 8.6, 8.6, k ? L : ['#1a2148', '#222b58', '#2c386e', '#3a4886']);
  if (k === 'crescent') cut(p, 13.5, 8, 7.6);
  if (k === 'half') for (let y = 0; y < 20; y++) for (let x = 10; x < 20; x++) if (p.get(x, y)) p.set(x, y, '#222b58');
  if (k === 'full') p.ell(7, 7, 1.8, 1.6, '#aebde6').ell(13, 11, 2.2, 2, '#aebde6').ell(8, 14, 1.3, 1.1, '#aebde6');
  return p.outline('#0e1330');
}
Object.assign(icons, {
  lunar: () => lunar('full'),
  surge() { const p = new Px(20, 20); for (const [x, y] of [[3, 3], [10, 1], [17, 3]]) p.taper([[10, 17], [10, 11], [x, y + 3]], 1.6, .8, '#35a59c'); for (const [x, y, r] of [[3.5, 5, 2.8], [10, 3.6, 3], [16.5, 5, 2.8], [10, 16, 3.4]]) orb(p, x, y, r, R.teal); return p.outline(); },
  body() { const p = new Px(20, 20); p.taper([[1, 17], [5, 14], [9, 11]], .5, 2, '#ffd25a').taper([[2, 12], [5, 10], [8, 9]], .4, 1.2, '#ff9a4a'); p.ell(12, 9, 6.4, 6, R.flesh).rect(9, 7, 2, 2, '#fff').rect(14, 7, 2, 2, '#fff').rect(10, 11, 5, 1, INK); return p.outline(); },
});
// 주사위 면. hot이면 같은 눈으로 맞은 금색 주사위
export function die(n, hot) {
  const p = new Px(28, 28), [hi, mid, lo, edge] = hot ? ['#fff3b8', '#ffd25a', '#dc9a48', '#8a4a1c'] : ['#fff8f0', '#eadfd0', '#c0ab98', '#6b5560'];
  p.rect(3, 1, 22, 26, mid).rect(1, 3, 26, 22, mid).rect(2, 2, 24, 24, mid).rect(3, 1, 22, 2, hi).rect(1, 3, 2, 22, hi).rect(3, 25, 22, 2, lo).rect(25, 3, 2, 22, lo).rect(3, 23, 22, 2, lo);
  const at = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] }[n];
  for (const [i, j] of at) { const r = n === 1 ? 4 : 2, c = n === 1 ? '#c8323c' : '#2a1833', x = 14 + (i - 1) * 7, y = 13 + (j - 1) * 7; p.rect(x - r, y - r + 1, r * 2 + 1, r * 2 - 1, c).rect(x - r + 1, y - r, r * 2 - 1, r * 2 + 1, c).rect(x - r + 1, y + r, r * 2 - 1, 1, edge); }
  return p.outline();
}
// 보스 "철문": 묘지의 문이 통째로 걸어 나온 모습. angry면 금이 가고 눈이 붉어진다.
export function gate(angry) {
  const p = new Px(82, 60), I = ['#1a1626', '#2c2740', '#443c5e', '#645a82'], b = R.bronze, eye = angry ? ['#6b0f1f', '#ff3b30', '#ffd0a0'] : ['#6b3a12', '#ffb52e', '#fff3b8'];
  p.taper([[10, 12], [2, 8], [5, 1]], 4.5, 1, R.horn).taper([[71, 12], [79, 8], [76, 1]], 4.5, 1, R.horn);
  for (let y = 5; y < 56; y++) { const cut = Math.max(0, 9 - (y - 5) * 1.2); p.rect(3 + cut, y, 76 - cut * 2, 1, I[1]); }
  for (let x = 8; x < 76; x += 7) for (let y = 9; y < 54; y++) if (p.get(x + 5, y)) p.rect(x, y, 6, 1, I[2]).set(x, y, I[3]).set(x + 5, y, I[1]); // 쇠판
  p.rect(40, 7, 2, 48, I[0]);
  for (const y of [8, 49]) { p.rect(5, y, 72, 5, b[1]).rect(5, y, 72, 1, b[4]).rect(5, y + 1, 72, 2, b[2]); for (let x = 8; x < 76; x += 8) p.rect(x, y + 1, 2, 2, b[4]).set(x + 1, y + 2, b[0]); }
  for (const x of [4, 74]) p.rect(x, 12, 4, 40, b[2]).rect(x, 12, 1, 40, b[4]).rect(x + 3, 12, 1, 40, b[0]);
  // 눈
  for (const [x, s] of [[25, 1], [57, -1]]) {
    p.ell(x, 25, 11, 9, b[1]).ell(x, 25, 9.6, 7.8, INK).ell(x, 26, 6.4, 5.2, eye[0]).ell(x, 26, 4.8, 4, eye[1]).ell(x - 1, 25, 1.8, 1.8, eye[2]);
    for (let i = 0; i < 21; i++) p.rect(x - 10 + i, 14 + Math.round((s > 0 ? i : 20 - i) * .32), 1, 4, i % 5 ? b[2] : b[3]);
  }
  // 창살 이빨이 난 입
  p.rect(20, 37, 42, 11, INK).rect(20, 37, 42, 1, b[3]).rect(20, 47, 42, 1, b[2]);
  for (let x = 22; x < 61; x += 6) for (let i = 0; i < 6; i++) p.rect(x + Math.floor(i / 2), 38 + i, Math.max(1, 5 - i), 1, i < 2 ? '#f3e7cb' : '#cdb997').rect(x + Math.floor(i / 2), 46 - i, Math.max(1, 5 - i), 1, i < 2 ? '#cdb997' : '#94806f');
  if (angry) for (const c of [[[12, 14], [16, 19], [13, 24], [18, 31], [15, 38]], [[70, 45], [65, 40], [69, 34], [64, 28]], [[40, 13], [44, 18], [39, 23], [43, 30]]]) for (let i = 1; i < c.length; i++) for (let t = 0; t <= 8; t++) { const x = c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t / 8, y = c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t / 8; p.set(x, y, INK).set(x + 1, y, '#ff7a3c'); }
  return p.outline();
}
// 폭발 6장면: 흰 섬광에서 불꽃, 연기로 바뀐다.
const HUES = { // 폭발 색: 0 섬광 ~ 5 연기
  pink: [['#ffb8e0', '#ffe0f2', '#ffffff', '#ffffff'], ['#e0459a', '#ff7ac0', '#ffd0ea', '#ffffff'], ['#8e2270', '#e0459a', '#ff7ac0', '#ffd0ea'], ['#4a1a56', '#8e2270', '#e0459a', '#ff7ac0'], ['#24163a', '#42205a', '#6e2a78', '#9a3a90'], ['#1a1430', '#2c2148', '#403060', '#564478']],
  moon: [['#a8fff0', '#d8fffa', '#ffffff', '#ffffff'], ['#1f9ab0', '#4fe0dc', '#c0fff4', '#ffffff'], ['#1a5a90', '#1f9ab0', '#4fe0dc', '#c0fff4'], ['#1a2f66', '#1a5a90', '#1f9ab0', '#4fe0dc'], ['#141a3c', '#1c2f5c', '#24507c', '#2a7090'], ['#11162e', '#1c2444', '#2c385e', '#3e4e78']],
  gold: [['#fff0a8', '#fff8d8', '#ffffff', '#ffffff'], ['#e8961c', '#ffcf3e', '#fff4b0', '#ffffff'], ['#a85a14', '#e8961c', '#ffcf3e', '#fff4b0'], ['#6a3414', '#a85a14', '#e8961c', '#ffcf3e'], ['#33202a', '#543224', '#7e4a22', '#a86a24'], ['#1f1826', '#322634', '#473848', '#5c4a5a']],
};
export function boom(i, hue) {
  const p = new Px(44, 44), ramp = HUES[hue]?.[i] || [['#ffd98a', '#fff3b8', '#ffffff', '#ffffff'], ['#ef5a24', '#ffb52e', '#fff3b8', '#ffffff'], ['#a3271f', '#ef5a24', '#ffb52e', '#fff3b8'], ['#5a1f22', '#a3271f', '#ef5a24', '#ffb52e'], ['#2a1c2e', '#4a2a34', '#7a3a32', '#a3471f'], ['#1d1626', '#2f2538', '#453748', '#5a4a5c']][i];
  const R0 = [7, 11, 14, 15.5, 16.5, 17][i], blob = [6, 8.5, 9, 8, 7, 5.5][i];
  for (let k = 0; k < 9; k++) { const a = k * .698 + i * .16, d = (R0 - blob * .55) * (k % 2 ? .82 : 1); p.ell(22 + Math.cos(a) * d, 22 + Math.sin(a) * d, blob * (k % 3 ? .8 : 1), blob * (k % 3 ? .8 : 1), ramp); }
  if (i < 3) p.ell(22, 22, R0 * .72, R0 * .72, ramp);
  const hole = [0, 0, 0, 5, 9, 12][i], core = [0, 0, 0, 5, 9, 12][i]; // 뒤로 갈수록 가운데부터 비고 성겨진다.
  for (let y = 0; y < 44; y++) for (let x = 0; x < 44; x++) if (Math.hypot(x - 22, y - 22) < core + (BAYER[y & 3][x & 3] - 8) * .3 && hole || BAYER[y & 3][x & 3] < hole - 3) p.p[y * 44 + x] = null;
  return p;
}
export function rocket(back) { // 몬스터가 쏘는 미사일(오른쪽을 향함)
  const p = new Px(20, 13), C = back ? ['#c22d6e', '#ff6fae', '#ffd0e4', '#ffffff'] : ['#5a1020', '#c8323c', '#ff7a5a', '#ffd0a0'];
  p.taper([[5, 6], [2, 2], [1, 1]], 2, .8, C[0]).taper([[5, 6], [2, 10], [1, 11]], 2, .8, C[0]);
  for (let x = 3; x < 19; x++) { const h = x < 13 ? 3 : (19 - x) * .55; for (let y = -Math.round(h); y <= Math.round(h); y++) p.set(x, 6 + y, C[y < -1 ? 3 : y < 1 ? 2 : 1]); }
  return p.rect(12, 5, 3, 3, INK).set(12, 5, '#fff').rect(7, 3, 1, 7, C[0]).outline();
}
export function shot(back) { const p = new Px(13, 13); return p.ell(6, 6, 5.2, 5.2, back ? ['#c22d6e', '#ff6fae', '#ffd0e4', '#ffffff'] : ['#7a1020', '#e0352c', '#ff9a4a', '#fff3b8']).outline(); }
export function heart(on) {
  const c = on ? { a: '#ff5a5a', b: '#a81f3c', c: '#ffd0c0' } : { a: '#3a2c3c', b: '#281e2c', c: '#4a3a4c' };
  return new Px(11, 10).map(['.aa...aa.', 'acca.aaab', 'acaaaaaab', 'aaaaaaaab', '.aaaaaab.', '..aaaab..', '...aab...', '....b....'], 1, 1, c).outline();
}
// 청동 테두리. CSS border-image로 늘려 쓴다.
export function frame() {
  const n = 24, p = new Px(n, n), b = R.bronze, m = n - 1;
  p.rect(0, 0, n, n, '#17121d');
  for (let i = 0; i < n; i++) for (const [k, c] of [[1, INK], [2, b[2]], [3, b[1]], [4, INK]]) p.set(i, k, c).set(i, m - k, c).set(k, i, c).set(m - k, i, c);
  for (let i = 2; i < n - 2; i++) p.set(i, 2, b[3]).set(2, i, b[3]);
  for (const x of [0, n - 8]) for (const y of [0, n - 8]) {
    p.rect(x, y, 8, 8, INK).rect(x + 1, y + 1, 6, 6, b[2]).rect(x + 1, y + 1, 6, 1, b[4]).rect(x + 1, y + 1, 1, 6, b[3]).rect(x + 1, y + 6, 6, 1, b[1]).rect(x + 6, y + 2, 1, 5, b[1]);
    p.rect(x + 3, y + 3, 2, 2, INK).set(x + 3, y + 3, '#7be6d2');
  }
  return p;
}

function rug(p, fx, fy, fw, fh, th, rnd) {
  const rw = 40, rx = fx + Math.floor((fw - rw) / 2), G = th.rug;
  for (let y = fy; y < fy + fh; y++) for (let x = 0; x < rw; x++) {
    if (rnd() < .05 || ((x < 1 || x > rw - 2) && rnd() < .4)) continue;
    p.set(rx + x, y, x === 2 || x === rw - 3 ? '#8c5a41' : x < 5 || x > rw - 6 ? G[0] : G[(x + y) % 7 && rnd() > .06 ? 1 : 0]);
  }
  for (let y = fy + 20; y < fy + fh - 20; y += 44) { p.ell(rx + 20, y, 8, 8, G[2]); p.ell(rx + 24, y - 2, 7, 7, G[1]); p.ell(rx + 28, y - 5, 1.2, 1.2, '#a8652f'); }
}
function water(p, fx, fy, fw, fh, th, rnd) { // 거울 호수: 잔물결, 물에 비친 달, 연잎
  const S = th.stone, M = th.moss;
  for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) {
    const v = Math.sin((x - fx) * .07 + Math.sin(y * .11) * 1.8) + Math.sin(y * .34 + (x - fx) * .03) + (BAYER[y & 3][x & 3] / 16 - .5) * .7;
    p.set(x, y, S[v > 1.55 ? 3 : v > .5 ? 2 : v > -.9 ? 1 : 0]);
  }
  const cx = fx + fw / 2, cy = fy + fh * .4; // 물결에 부서진 달
  for (let y = -34; y <= 34; y++) { const r = Math.sqrt(34 * 34 - y * y) + Math.sin(y * .9) * 5; if (y % 5 === 0) continue; for (let x = -r; x < r; x++) if (rnd() > .12 + Math.abs(y) / 90) p.set(cx + x + Math.sin(y * .5) * 3, cy + y, y % 5 === 1 || rnd() < .25 ? S[4] : S[3]); }
  for (const [u, v, r] of [[.1, .14, 9], [.9, .22, 11], [.07, .5, 10], [.93, .58, 8], [.12, .8, 11], [.88, .84, 9]]) {
    const x = fx + fw * u, y = fy + fh * v;
    p.ell(x, y + 1, r + 1, r * .62 + 1, S[0]).ell(x, y, r, r * .62, [M[0], M[1], M[2]], (X, Y) => !(X > x && Math.abs(Y - y) < (X - x) * .35) && X >= fx && X < fx + fw);
    if (r > 9) p.ell(x - 2, y - 3, 3, 2.4, ['#c2487e', '#ff8ac0', '#ffe0f0']);
  }
}
function surface(p, fx, fy, fw, fh, th, rnd) { // 달의 뒷면: 고운 흙과 구덩이
  const S = th.stone;
  for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) { const v = Math.sin(x * .05 + y * .02) + Math.sin(y * .06 - x * .03) + (BAYER[y & 3][x & 3] / 16 - .5) * 1.4; p.set(x, y, S[v > .9 ? 2 : v > -1 ? 1 : 0]); if (rnd() < .012) p.set(x, y, S[3]); }
  for (const [u, v, r] of [[.2, .12, 15], [.75, .2, 22], [.35, .38, 11], [.9, .47, 13], [.14, .58, 20], [.6, .66, 16], [.86, .82, 12], [.3, .86, 13]]) {
    const x = fx + fw * u, y = fy + fh * v, on = (X, Y) => X >= fx && X < fx + fw && Y < fy + fh;
    p.ell(x, y, r, r * .72, S[3], on).ell(x - .8, y - .8, r - 1, r * .72 - 1, S[0], on).ell(x + 1.4, y + 1.6, r - 3, r * .72 - 2.6, S[1], on);
  }
}

// 달빛 지하묘지: 낭떠러지 위로 난 돌길과 몬스터가 나오는 문
export function scenery(w, h, fx, fy, fw, fh, th, rows, look = 'crypt') {
  const p = new Px(w, h); let s = 77;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, A = th.abyss, S = th.stone, B = th.bronze;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.p[y * w + x] = A[Math.min(2, Math.floor((y / h) * 1.7 + BAYER[y & 3][x & 3] / 16))];
  // 양옆 절벽 벽돌과 빛나는 버섯
  for (let y = 0; y < h; y += 8) for (let x = -((y / 8) % 2) * 6; x < w; x += 12) if (rnd() < .5) { p.rect(x, y, 11, 7, A[2]).rect(x, y, 11, 1, '#2a2145'); }
  // 돌길
  for (let r = 0, y = fy; y < fy + fh; y += 13, r++) for (let x = fx - (r % 2) * 13; x < fx + fw; x += 26) {
    const c = 1 + (rnd() < .55 ? 1 : 0), tw = 26;
    for (let j = 0; j < 13 && y + j < fy + fh; j++) for (let i = 0; i < tw; i++) {
      const X = x + i; if (X < fx || X >= fx + fw) continue;
      let k = c;
      if (!j || !i) k = 0; else if (j === 1 || i === 1) k = c + 1; else if (rnd() < .035) k = c - 1; else if (rnd() < .02) k = c + 1;
      p.set(X, y + j, S[k]);
    }
    if (rnd() < .2) { let cx = x + 5 + rnd() * 14, cy = y + 2; for (let i = 0; i < 9; i++) { if (cx > fx && cx < fx + fw) p.set(cx, cy, S[0]); cx += Math.round(rnd() * 2 - 1); cy += 1; } }
  }
  if (look !== 'crypt') { look === 'lake' ? water(p, fx, fy, fw, fh, th, rnd) : surface(p, fx, fy, fw, fh, th, rnd); }
  // 닳은 융단과 초승달 무늬
  if (look === 'crypt') rug(p, fx, fy, fw, fh, th, rnd);
  // 이끼
  if (look !== 'moon') for (let i = 0; i < 30; i++) { const side = rnd() < .5, y = fy + rnd() * fh; for (let j = 0; j < 16; j++) { const d = rnd() * rnd() * 16, x = side ? fx + d : fx + fw - 1 - d; p.set(x, Math.min(fy + fh - 1, y + rnd() * 7), th.moss[Math.floor(rnd() * 3)]); } }
  // 청동 난간과 기둥
  for (const [x, dir] of [[fx - 5, 1], [fx + fw, -1]]) {
    p.rect(x, fy - 2, 5, fh + 4, INK).rect(x + 1, fy - 2, 3, fh + 4, B[2]).rect(x + 1, fy - 2, 1, fh + 4, B[3]).rect(x + 3, fy - 2, 1, fh + 4, B[1]);
    for (let y = fy + 6; y < fy + fh; y += 13) p.rect(x, y, 5, 3, INK).rect(x + 1, y, 3, 1, B[4]).rect(x + 1, y + 1, 3, 1, B[2]);
    const out = dir > 0 ? x - 6 : x + 10;
    for (let y = fy + 30, i = 0; y < fy + fh - 10; y += 62, i++) { // 바깥쪽 버섯 등불
      p.rect(out - 3, y + 6, 9, 2, S[2]).rect(out, y, 2, 6, R.bone[2]).ell(out + .5, y - 1, 4.4, 3.4, i % 2 ? R.flesh : R.teal, (X, Y) => Y <= y).set(out - 1, y - 3, '#fff').set(out + 2, y - 2, '#fff');
    }
  }
  p.rect(fx - 5, fy + fh, fw + 10, 4, INK).rect(fx - 5, fy + fh + 1, fw + 10, 2, B[2]).rect(fx - 5, fy + fh + 1, fw + 10, 1, B[3]);
  // 위쪽 문: 어둠 속의 눈
  const top = fy - 3;
  if (top > 6) {
    p.rect(fx - 5, 0, fw + 10, top, S[1]);
    for (let y = top - 9, r = 0; y > -9; y -= 9, r++) for (let x = fx - 5 - (r % 2) * 8; x < fx + fw + 5; x += 16) for (let j = 0; j < 9; j++) for (let i = 0; i < 16; i++) if (x + i >= fx - 5 && x + i < fx + fw + 5) p.set(x + i, y + j, !j || !i ? S[0] : j === 1 ? S[3] : S[rnd() < .06 ? 1 : 2]);
    const gh = Math.min(top - 3, 30), cx = fx + fw / 2;
    p.ell(cx, top, 74, gh, B[1], (x, y) => y < top).ell(cx, top, 72, gh - 1.5, B[3], (x, y) => y < top).ell(cx, top, 70, gh - 3, INK, (x, y) => y < top);
    for (const [dx, dy] of [[-44, 5], [-20, 9], [6, 6], [30, 10], [50, 4]]) if (gh > 14) { p.rect(cx + dx, top - dy, 2, 2, '#ff8a5c').rect(cx + dx + 5, top - dy, 2, 2, '#ff8a5c'); }
  }
  p.rect(fx - 5, fy - 3, fw + 10, 3, INK).rect(fx - 5, fy - 2, fw + 10, 1, B[3]);
  // 뚫리면 안 되는 룬 선
  const ly = fy + rows * 26;
  for (let x = fx + 4; x < fx + fw - 6; x += 13) p.map(['.a.a.', 'a.a.a', '.a.a.'], x, ly - 1, { a: '#b8323c' }).set(x + 2, ly, '#ffb08a');
  return p;
}
