// 파편, 폭발, 섬광, 빛, 흔들림. 규칙에는 영향을 주지 않는다.
const age = (list, dt) => { for (const p of list) p.t += dt; return list.filter(p => p.t < p.life); };
const add = (list, max, v) => { if (list.length >= max) list.shift(); list.push({ t: 0, ...v }); };

export class Effects {
  constructor() { this.calm = matchMedia('(prefers-reduced-motion:reduce)').matches; this.clear(); }
  clear() {
    Object.assign(this, { bits: [], texts: [], rings: [], bolts: [], sparks: [], puffs: [], ghosts: [], booms: [], marks: [], beams: [], rays: [], souls: [], wisps: [], lanes: [], visitor: null, trails: new Map(), flash: new Map() });
    this.shake = this.red = this.kick = this.punch = this.white = 0;
    this.combo = { n: 0, t: 0 }; this.focus = 1; // focus: 몰아치기를 겨눌 수 있는 남은 시간(0~1)
  }
  burst(x, y, colors, n = 14, power = 1) {
    for (let i = 0; i < n && this.bits.length < (this.lite ? 90 : 220); i++) {
      const a = Math.random() * 6.283, v = (60 + Math.random() * 240) * power;
      this.bits.push({ x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, s: 2 + 2 * Math.floor(Math.random() * 4), t: 0, life: .4 + Math.random() * .35, color: colors[i % colors.length] });
    }
  }
  ring(x, y, color = '#fff', size = 30) { add(this.rings, 26, { x, y, color, size, life: .28 }); }
  spark(x, y, color, size = 8) { add(this.sparks, 40, { x, y, color, size, life: .13 }); }            // 타격 섬광
  ghost(kind, x, y) { add(this.ghosts, 20, { kind, x, y, life: .2 }); }                                // 처치 순간의 잔상
  boom(x, y, big, hue = 'fire', size = big ? 1.45 : 1.05) { add(this.booms, 30, { x, y, hue, size, life: .42 }); add(this.marks, 14, { x, y, r: big ? 40 : 28, life: 2.6 }); }
  puffAt(x, y, color, r) { if (this.lite && Math.random() < .55) return; add(this.wisps, this.lite ? 60 : 130, { x, y, color, r, life: .34 }); }                         // 미사일 꼬리
  beam(x, y, color, wide = 70) { add(this.beams, 6, { x, y, color, wide, life: .8 }); }                  // 빛기둥
  lane(y, color) { add(this.lanes, 4, { y, color, life: .35 }); }                                         // 가로로 지나가는 빛줄기
  soul(x, y) { add(this.souls, 12, { x, y, k: Math.floor(Math.random() * 3), sway: Math.random() * 6, life: 1.7 }); } // 빛을 되찾은 주민의 영혼
  visit(v) { this.visitor = { t: 0, life: 2.4, ...v }; }                                                    // 등불을 건네러 온 친구, 문에서 풀려난 스승
  burstRays(x, y, color, life = 1.3) { add(this.rays, 3, { x, y, color, life }); }                      // 회전하는 빛살
  smoke(x, y, n = 4, color = '#5a4a5c', power = 1) {
    for (let i = 0; i < n; i++) add(this.puffs, 60, { x: x + (Math.random() - .5) * 26, y: y + (Math.random() - .5) * 14, vx: (Math.random() - .5) * 70 * power, vy: -20 - Math.random() * 50 * power, r: 5 + Math.random() * 6, color, life: .4 + Math.random() * .35 });
  }
  // 번개: 점을 잇는 지그재그 선
  bolt(pts, color) {
    if (this.bolts.length > 14) return;
    const line = [];
    for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 6; k++) { const t = k / 6, j = k ? 9 : 0; line.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t + (Math.random() - .5) * 2 * j, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t + (Math.random() - .5) * 2 * j]); }
    line.push(pts.at(-1));
    this.bolts.push({ line, color, t: 0, life: .2 });
    for (const [x, y] of pts.slice(1)) this.spark(x, y, color, 14);
  }
  text(x, y, s, size = 15, color = '#fff', life = .5) { if (this.texts.length > (this.lite ? 18 : 32)) this.texts.shift(); this.texts.push({ x, y, s, size, color, life, t: 0 }); }
  bump(v) { if (!this.calm) this.shake = Math.min(1, Math.max(this.shake, v)); }
  zoom(v) { if (!this.calm) this.punch = Math.max(this.punch, v); }
  flashAll(v) { this.white = Math.max(this.white, this.calm ? v * .3 : v); }
  trace(balls) {
    if (this.trails.size > 90) this.trails.clear();
    for (const b of balls) {
      if (b.s !== 'fly') { this.trails.delete(b); continue; }
      let t = this.trails.get(b);
      if (!t) this.trails.set(b, t = []);
      t.push([b.x, b.y]);
      if (t.length > 9) t.shift();
    }
  }
  step(dt) {
    for (const b of this.bits) { b.vy += 680 * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    for (const p of this.puffs) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 3 * dt; p.vy *= 1 - 2 * dt; }
    for (const k of ['bits', 'texts', 'rings', 'bolts', 'sparks', 'puffs', 'ghosts', 'booms', 'marks', 'beams', 'rays', 'souls', 'wisps', 'lanes']) this[k] = age(this[k], dt);
    for (const [k, v] of this.flash) v - dt > 0 ? this.flash.set(k, v - dt) : this.flash.delete(k);
    if (this.visitor && (this.visitor.t += dt) > this.visitor.life) this.visitor = null;
    const down = (k, v) => { this[k] = Math.max(0, this[k] - v * dt); };
    down('shake', 4); down('red', 2); down('kick', 8); down('punch', 6); down('white', 1.6);
    this.combo.t = Math.max(0, this.combo.t - dt);
  }
}
