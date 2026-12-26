// 실시간 전투: 몬스터 하강, 자동 발사, 공 받기, 능력, 경험치, 점수. 화면 코드 없이 그대로 테스트할 수 있다.
import { Rng } from './rng.js';
import { moveBall, floorY, lineY } from './physics.js';
import { makeCards, canReroll, applyCard, level, has, synergy } from './cards.js';
import { makeDice } from './dice.js';
import { record } from './stats.js';
import { phaseOf, gather, surge, stepLaser, launch, stepBodies, curve } from './moon.js';
import { giveTraits, stepTraits, turnFace, traitKill, blink } from './traits.js';
import { stepWeapons, stepSwarm } from './weapons.js';
import { spawnBoss, stepBoss, stepShots, bossOf, bossBreach, weakSpot } from './boss.js';
import { stepMissiles } from './missiles.js';
import { chapterAt, bossAt, placeOf, stepOf, monsterHp } from './chapters.js';

const KEEP = ['phase', 'time', 'wave', 'hp', 'safe', 'score', 'broken', 'caught', 'combo', 'comboT', 'bestCombo', 'nextId', 'mobs', 'queue', 'untilRow', 'x', 'y', 'tx', 'aim', 'manual', 'hand', 'point', 'cool', 'balls',
  'level', 'xp', 'gems', 'owned', 'evolved', 'rerolls', 'cards', 'todo', 'dice', 'uniq', 'magnet', 'reborn', 'poisonT', 'stormT', 'sparkT', 'judgeT', 'shots', 'won', 'continues', 'proj', 'orbs', 'timers', 'spin', 'time2', 'swarmT', 'dealt', 'since', 'power5', 'slowT', 'stopT', 'guard', 'guardT', 'quakeT', 'goldT', 'fireT', 'rolls', 'seen', 'charge', 'bodies', 'laser', 'chargeT'];

export class Game {
  constructor(cfg, seed = Date.now()) {
    this.c = cfg.balance;
    this.d = cfg; // abilities, synergies, evolutions, dice, boss, story, weapons, waves
    this.w = cfg.waves;
    this.events = [];
    this.reset(seed);
  }

  reset(seed) {
    const c = this.c;
    this.rng = new Rng(seed);
    this.events = [];
    Object.assign(this, {
      phase: 'play', time: 0, wave: 1, hp: c.playerHp, safe: 0, score: 0, broken: 0, caught: 0,
      combo: 0, comboT: 0, bestCombo: 0, nextId: 1, mobs: [], queue: [], untilRow: 0,
      x: c.cols * c.cell / 2, tx: c.cols * c.cell / 2, y: this.home, stick: { x: 0, y: 0 }, manual: this.manual || false, hand: Math.PI / 2, aim: Math.PI / 2, point: null, cool: .4, balls: [],
      level: 1, xp: 0, gems: [], owned: {}, evolved: [], rerolls: c.startRerolls, cards: null, todo: [], dice: null, uniq: [], magnet: c.gemMagnet, reborn: false, poisonT: 1, stormT: c.stormEvery, sparkT: 1, judgeT: c.judgeEvery, shots: [], swing: 0, won: false, continues: c.continues, proj: [], orbs: [], timers: {}, spin: 0, time2: 0, swarmT: 4, dealt: {}, since: {}, power5: [], slowT: 0, stopT: 0, guard: 0, guardT: 0, quakeT: 0, goldT: this.d.traits.gold.first + this.rng.next() * 15, fireT: 3, rolls: 0, seen: [], charge: 0, bodies: [], laser: null, chargeT: 0, lock: null,
    });
    this.addBalls(c.startBalls);
    // 처음부터 두 무리가 내려와 있는 상태로 시작한다.
    for (let y = 190; y > -40;) { const gap = this.nextRow(y); y -= gap; if (y <= -40) this.untilRow = -26 - y; }
  }

  emit(type, data) { this.events.push({ type, ...data }); }
  takeEvents() { const e = this.events; this.events = []; return e; }
  addBalls(n) { for (let i = 0; i < n; i++) this.balls.push({ x: this.x, y: 0, vx: 0, vy: 0, s: 'ready', moon: false, t: 0 }); }
  heal() { this.hp = Math.min(this.c.playerHp, this.hp + 1); }
  get chapter() { return chapterAt(this.d, this.wave); } // 0부터: 묘지, 호수, 달의 뒷면
  get last() { return this.chapter === this.d.chapters.list.length - 1; }
  get boss() { return bossAt(this.d, this.chapter); } // 이번 장 보스의 수치
  get place() { return placeOf(this.d, this.wave); } // 화면에 보여 줄 "2-3"
  get stage() { return this.w.stages.find(s => this.wave <= s.to) || this.w.stages.at(-1); }
  get muzzle() { return { x: this.x, y: this.y - 4 }; }
  get guardEvery() { return has(this, 'armor') ? this.c.guardEveryArmor : this.c.guardEvery; }
  get home() { return floorY(this.c) - 14; } // 자동 조작일 때 토끼가 서는 높이
  get needXp() { return this.c.xpBase + this.c.xpStep * (this.level - 1); }
  get power() { return 1 + this.c.powerPerWave * stepOf(this.d, this.wave); } // 독과 번개는 웨이브에 맞춰 강해진다.
  get lunar() { return phaseOf(this); } // 이번 웨이브의 달
  surge(angle = this.aim) { this.lock = null; return surge(this, angle); }
  get chill() { return this.stopT > 0 ? 0 : this.slowT > 0 ? this.c.frostRate : 1; } // 냉기로 느려진 정도
  value(id) { const lv = level(this, id); return lv ? this.d.abilities.find(a => a.id === id).v[lv - 1] : 0; }

  hpAt(wave) { return monsterHp(this.c, this.d, wave); }

  // 대형의 다음 한 줄을 y에 놓고, 그다음 줄까지의 거리를 돌려준다.
  nextRow(y) {
    const c = this.c, st = this.stage;
    if (!this.queue.length) {
      const rows = this.w.formations[st.sets[this.rng.int(0, st.sets.length - 1)]], flip = this.rng.next() < .5;
      this.queue = rows.map(r => (flip ? [...r].reverse().join('') : r));
    }
    const hp = this.hpAt(this.wave), row = [];
    [...this.queue.shift()].forEach((k, i) => { if (k === 'x') row.push({ id: this.nextId++, x: (i + .5) * c.cell, y, hp, max: hp, w: this.wave, psn: 0 }); });
    giveTraits(this, row);
    this.mobs.push(...row);
    return c.cell + (this.queue.length ? 0 : st.gap);
  }

  moveTo(x) { const m = 26; this.tx = Math.max(m, Math.min(this.c.cols * this.c.cell - m, x)); }
  clampAngle(a) { const m = this.c.minAimDeg * Math.PI / 180; return Math.max(m, Math.min(Math.PI - m, a)); }

  // 수동 조작: 스틱 방향(-1~1)으로 앞뒤좌우 이동, 손으로 정한 각도로 발사
  setManual(on) { this.manual = on; this.point = null; this.stick = { x: 0, y: 0 }; this.hand = this.aim; this.tx = this.x; }
  // 스틱을 앞으로 튕긴 직후 잠깐은 받아치기가 된다. 계속 밀고 있으면 되지 않는다.
  setStick(x, y) {
    const d = Math.max(1, Math.hypot(x, y)), was = this.stick.y;
    this.stick = { x: x / d, y: y / d };
    if (was > -this.c.swingPush && this.stick.y <= -this.c.swingPush) this.swing = this.c.swingTime;
  }
  setHand(a) { this.hand = Math.sin(a) < 0 ? this.clampAngle(Math.cos(a) >= 0 ? 0 : Math.PI) : this.clampAngle(a); }
  walk(dt) {
    const c = this.c, go = c.heroSpeed * dt, to = (v, t) => v + Math.max(-go, Math.min(go, t - v));
    if (!this.manual) { this.x = to(this.x, this.tx); this.y = to(this.y, this.home); return; }
    this.moveTo(this.x + this.stick.x * c.stickSpeed * dt);
    this.x = this.tx;
    this.y = Math.max(c.heroTop, Math.min(this.home, this.y + this.stick.y * c.stickSpeed * dt));
  }

  // 조준 고정 지점이 있으면 그곳을, 없으면 붉은 룬에 가장 가까운 몬스터를 노린다.
  aimAngle() {
    if (this.laser) return this.laser.a;
    if (this.lock !== null) return this.lock; // 몰아치기를 겨누는 중
    if (this.manual) return this.hand;
    const o = this.muzzle; let t = this.point;
    if (!t) for (const m of this.mobs) if (!m.small && m.y > -10 && (!t || m.y > t.y + 4 || (m.y > t.y - 4 && Math.abs(m.x - o.x) < Math.abs(t.x - o.x)))) t = m;
    const gold = !this.point && this.mobs.find(m => m.gold && m.x > 0 && m.x < this.c.cols * this.c.cell); // 여유가 있으면 황금 몬스터부터
    if (gold && (!t || t.y < 250)) t = gold;
    if (t?.boss && weakSpot(t)) t = weakSpot(t);
    return t ? this.clampAngle(Math.atan2(o.y - t.y, t.x - o.x)) : Math.PI / 2;
  }

  step(dt) {
    if (this.phase !== 'play') return;
    const c = this.c, W = Math.floor(this.time / c.waveTime);
    const boss = bossOf(this);
    if (!boss) this.time += dt; // 보스전에서는 웨이브 시계가 멈춘다.
    this.swing = Math.max(0, this.swing - dt);
    this.safe = Math.max(0, this.safe - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    this.stopT = Math.max(0, this.stopT - dt);
    if (this.guard < this.value('guard') && (this.guardT -= dt) <= 0) { this.guard++; this.guardT = this.guardEvery; this.emit('guardup'); }
    if (this.combo && (this.comboT -= dt) <= 0) this.combo = 0;
    if (Math.floor(this.time / c.waveTime) > W) {
      if (this.d.dice.afterWaves.includes(this.wave)) this.todo.push('dice');
      this.wave++;
      const more = this.d.chapters.list[this.chapter].balls;
      this.addBalls(more);
      this.emit('wave', { wave: this.wave, lunar: this.lunar, more });
      for (const v of this.gems) v.pull = true; // 웨이브가 끝나면 남은 보석이 모두 빨려 온다.
      if (this.wave === this.boss.wave) this.todo.push('boss');
    }

    this.walk(dt);
    const turn = (this.manual ? 24 : 9) * dt, da = this.aimAngle() - this.aim;
    this.aim += Math.max(-turn, Math.min(turn, da));

    // 몬스터 하강과 등장
    const front = Math.max(-99, ...this.mobs.filter(m => !m.small).map(m => m.y));
    const fall = this.stage.speed * dt * (this.uniq.includes('sand') ? c.sandRate : 1) * (front < c.rushUntil && !boss ? c.rushRate : 1) * this.chill; // 전장이 비면 다음 무리가 빨리 내려온다.
    for (const m of this.mobs) if (!m.boss && !m.small) m.y += fall;
    stepSwarm(this, dt);
    stepTraits(this, dt);
    stepMissiles(this, dt);
    if (boss) { if (!this.stopT) stepBoss(this, boss, dt); }
    else if (!this.todo.includes('boss')) {
      this.untilRow -= fall;
      if (this.untilRow <= 0) this.untilRow += this.nextRow(-26 - this.untilRow);
    }
    stepShots(this, dt);
    if (this.phase !== 'play') return;
    this.breach();
    this.touch();
    if (this.phase !== 'play') return;

    this.shoot(dt);
    this.fly(dt);
    if (this.phase === 'play') stepBodies(this, dt);
    if (this.phase === 'play') stepLaser(this, dt);
    this.overTime(dt);
    this.relics(dt);
    if (this.phase === 'play') stepWeapons(this, dt);
    if (this.phase !== 'play') return;
    this.mobs = this.mobs.filter(m => m.hp > 0);
    this.collect(dt);
    this.openNext();
  }

  // 장전된 공을 하나씩 자동 발사. 황금 공과 달빛탄이 먼저 나간다.
  shoot(dt) {
    const c = this.c;
    this.cool -= dt;
    if (this.cool > 0) return;
    const ready = this.balls.filter(v => v.s === 'ready'), b = ready.find(v => v.gold) || ready.find(v => v.moon) || ready[0];
    if (!b) return;
    const o = this.muzzle, lance = has(this, 'lance');
    Object.assign(b, { x: o.x, y: o.y, vx: Math.cos(this.aim), vy: -Math.sin(this.aim), s: 'fly', smash: false, halved: false, r: this.lunar === 'full' ? this.d.moon.phases.full.radius : 0, hop: false, thru: 0, t: 0, last: -1, in: [], pierce: lance ? (b.moon ? 99 : 5) : this.value('pierce') });
    this.cool = c.fireInterval * (synergy(this, 'volley') ? .5 : 1);
    this.emit('shoot', { moon: b.moon });
  }

  fly(dt) {
    const c = this.c, hy = this.y, R = c.catchRadius, bend = this.value('homing') && (b => this.homeIn(b));
    for (const b of [...this.balls]) {
      if (b.temp && (b.temp -= dt) <= 0) { b.s = 'gone'; continue; } // 주사위 몬스터가 준 공은 잠시 뒤 사라진다.
      if (b.s === 'fly') {
        b.t += dt;
        if (this.lunar === 'crescent' && !b.small) curve(this, b, dt);
        const end = moveBall(b, c.ballSpeed * dt, this.mobs, c, m => this.strike(m, b), v => !v.small && v.vy > 0 && (v.x - this.x) ** 2 + (v.y - hy) ** 2 < R * R, bend);
        if (b.small) { if (end || b.t > c.smallLife) b.s = 'gone'; } else if (end === 'stop' && this.swing > 0) this.counter(b); else if (end === 'stop') { // 직접 받은 공은 달빛탄이 된다.
          Object.assign(b, { s: 'ready', moon: true });
          this.caught++;
          gather(this);
          this.emit('catch', { x: b.x, y: b.y });
        } else if (end === 'floor' && b.t <= c.maxFlight && this.value('bounce') && this.rng.next() * 100 < (has(this, 'quake') ? c.bounceQuake : this.value('bounce'))) this.hop(b);
        else if (end === 'floor' || b.t > c.maxFlight) Object.assign(b, { s: 'roll', moon: false });
      } else if (b.s === 'roll') { // 놓친 공은 바닥을 굴러 천천히 돌아온다.
        const gx = this.x - b.x, gy = Math.min(floorY(c), hy + 14) - b.y, s = c.rollSpeed * dt, up = c.hopSpeed * dt;
        if (Math.hypot(gx, gy) <= s + 14) b.s = 'ready';
        else if (Math.abs(gx) < 18) { b.x += gx * .2; b.y += Math.max(-up, Math.min(up, gy)); } // 토끼 바로 아래에서는 튀어 올라 장전된다.
        else { b.x += Math.sign(gx) * s; b.y = Math.min(floorY(c), b.y + up); }
      }
    }
    this.balls = this.balls.filter(b => b.s !== 'gone');
  }

  // 유도: 벽에 튕긴 공을 가까운 몬스터 쪽으로 정해진 각도까지 꺾는다.
  nearest(x, y, except) {
    let best = null, bd = 1e9;
    for (const m of this.mobs) { const d = (m.x - x) ** 2 + (m.y - y) ** 2; if (m !== except && !m.hide && m.hp > 0 && m.y > 0 && d < bd) { bd = d; best = m; } }
    return best;
  }
  homeIn(b) {
    const m = this.nearest(b.x, b.y);
    if (!m) return;
    const a = Math.atan2(b.vy, b.vx), want = Math.atan2(m.y - b.y, m.x - b.x), d = Math.atan2(Math.sin(want - a), Math.cos(want - a)), max = this.value('homing') * Math.PI / 180, t = a + Math.max(-max, Math.min(max, d));
    b.vx = Math.cos(t); b.vy = Math.sin(t);
  }

  // 바닥 반동: 놓친 공이 다시 튀어 오른다. 진화하면 땅이 울린다.
  hop(b) {
    const c = this.c, vy = Math.max(.6, Math.abs(b.vy));
    Object.assign(b, { y: floorY(c) - 1, vy: -vy, vx: Math.sign(b.vx || 1) * Math.sqrt(1 - vy * vy), hop: true });
    this.emit('hop', { x: b.x, y: b.y });
    if (!has(this, 'quake') || this.time2 < this.quakeT) return;
    this.quakeT = this.time2 + c.quakeGap;
    this.emit('quake', { x: b.x, y: b.y });
    for (const m of [...this.mobs]) if (m.hp > 0 && m.y > -20) this.hurt(m, Math.round(c.quakeDamage * this.power), 'quake', null, 'quake');
  }

  // 받아치기: 공을 장전하지 않고 그 자리에서 조준 방향으로 되받아친다.
  counter(b) {
    const lance = has(this, 'lance');
    Object.assign(b, { y: Math.min(b.y, this.y - 8), vx: Math.cos(this.aim), vy: -Math.sin(this.aim), smash: true, moon: true, hop: false, thru: 0, t: 0, last: -1, in: [], pierce: this.c.smashPierce + (lance ? 5 : this.value('pierce')) });
    this.caught++;
    gather(this);
    this.emit('smash', { x: b.x, y: b.y });
  }

  // 공이 직접 맞힘: 피해, 중독, 번개, 분열
  strike(m, b) {
    if (b.t - (b.last ?? -1) < (m.boss ? this.c.hitGapBoss : this.c.hitGap)) return; // 좁은 틈에 낀 공이 순식간에 여러 번 때리지 않게 한다.
    b.last = b.t;
    const c = this.c, blade = this.uniq.includes('sword') ? 2 : 1, spot = m.boss && weakSpot(m);
    let rate = b.small ? c.smallRate : b.gold ? c.goldRate : 1;
    if (b.moon && !b.gold) rate = (b.smash ? c.smashRate : c.moonRate) * blade;
    const weak = spot && Math.abs(b.x - spot.x) < 25 + c.ballRadius && Math.abs(b.y - spot.y) < 25 + c.ballRadius;
    if (weak) rate *= this.boss.weakRate;
    if (this.value('poison')) m.psn = Math.min(c.poisonMax, m.psn + 1);
    if (b.small && !b.burst && synergy(this, 'shard')) { b.burst = true; this.blast(m.x, m.y, m.max, this.value('blast') / 100, m.id); }
    if (this.lunar === 'half' && !b.small && !b.halved) { b.halved = true; this.shards(b.x, b.y, 1, 'lunar'); }
    if (this.value('split') && !b.small && this.rng.next() * 100 < this.value('split')) this.shards(b.x, b.y, 1);
    if (this.value('bolt') && this.rng.next() < c.boltChance) this.bolt(m);
    // 강타, 되치기, 치명타를 차례로 곱하고, 조합 분석에는 늘어난 몫만큼 나눠 적는다.
    const base = c.ballDamage * rate, heavy = this.value('heavy') ? (1 + this.value('heavy') / 100) * (1 + c.heavyGrow * stepOf(this.d, this.wave)) : 1, hop = b.hop && synergy(this, 'rebound') ? c.reboundRate : 1;
    const crit = this.value('crit') && this.rng.next() * 100 < this.value('crit') + (synergy(this, 'snipe') ? c.snipeStep * (b.thru || 0) : 0), big = b.r ? this.d.moon.phases.full.rate : 1, times = crit ? (has(this, 'hunter') ? c.critRateHunter : c.critRate) : 1;
    const guarded = m.trait === 'shield' && b.y > m.y + 12, src = b.small ? b.from || 'split' : b.smash ? 'smash' : b.in?.includes(m.id) ? 'pierce' : b.gold ? 'gold' : b.moon ? 'moon' : 'ball';
    if (crit && has(this, 'hunter')) { const to = this.nearest(b.x, b.y, m), d = to && Math.hypot(to.x - b.x, to.y - b.y); if (d > 1) { b.vx = (to.x - b.x) / d; b.vy = (to.y - b.y) / d; } }
    if (guarded) this.emit('clang', { x: b.x, y: b.y });
    const dx = b.in?.includes(m.id) ? b.vx : m.x - b.x, dy = b.in?.includes(m.id) ? b.vy : m.y - b.y, dl = Math.hypot(dx, dy) || 1;
    if (!m.boss) m.push = { x: dx / dl, y: dy / dl, chain: 1 }; // 이번 공에 쓰러지면 이 방향으로 날아간다.
    this.hurt(m, Math.max(1, Math.round(base * heavy * hop * big * times * (guarded ? this.d.traits.shieldRate : 1))), crit ? 'crit' : weak ? 'weak' : b.gold ? 'gold' : b.smash ? 'smash' : b.moon ? 'moon' : 'ball', b,
      heavy * hop * big * times > 1 ? { [src]: base, heavy: base * (heavy - 1), bounce: base * heavy * (hop - 1), lunar: base * heavy * hop * (big - 1), crit: base * heavy * hop * big * (times - 1) } : src);
    delete m.push;
  }

  shards(x, y, n, from) {
    if (y < 20) return; // 문 안쪽에서는 나오지 않는다.
    const r = this.c.ballRadius;
    x = Math.max(r, Math.min(this.c.cols * this.c.cell - r, x));
    for (let i = 0; i < n && this.balls.filter(b => b.small).length < this.c.smallMax; i++) {
      const a = .35 + this.rng.next() * (Math.PI - .7), up = this.rng.next() < .7 ? -1 : 1;
      this.balls.push({ x, y, vx: Math.cos(a), vy: Math.sin(a) * up, s: 'fly', t: 0, small: true, moon: false, from });
    }
  }

  bolt(from) {
    const shock = synergy(this, 'shock'), near = (a, b) => (a.x - from.x) ** 2 + (a.y - from.y) ** 2 - (b.x - from.x) ** 2 - (b.y - from.y) ** 2;
    const live = this.mobs.filter(m => m !== from && m.hp > 0 && m.y > -20).sort(near), sick = shock ? live.filter(m => m.psn) : [];
    const to = [...sick.slice(0, 6), ...live.filter(m => !sick.includes(m))].slice(0, Math.max(this.value('bolt'), Math.min(6, sick.length)));
    if (!to.length) return;
    this.emit('bolt', { pts: [[from.x, from.y], ...to.map(m => [m.x, m.y])] });
    for (const m of to) this.hurt(m, Math.round(this.c.boltDamage * this.power), 'bolt');
  }

  blast(x, y, max, rate, except, src = 'blast') {
    if (src === 'blast' && this.chill < 1 && synergy(this, 'shatter')) rate *= 2;
    this.emit('blast', { x, y, big: rate >= 1 });
    const R = this.c.blastRange;
    for (const m of [...this.mobs]) if (m.id !== except && m.hp > 0 && Math.abs(m.x - x) < R + (m.hw || 24) - 24 && Math.abs(m.y - y) < R + (m.hh || 24) - 24) this.hurt(m, Math.round(max * rate * (m.boss ? this.boss.blastRate : 1)), 'blast', null, src);
  }

  overTime(dt) {
    const c = this.c;
    if (this.value('poison') && (this.poisonT -= dt) <= 0) {
      this.poisonT += 1;
      for (const m of [...this.mobs]) if (m.psn && m.hp > 0) this.hurt(m, Math.round(m.psn * this.value('poison') * this.power), 'poison');
    }
    if (has(this, 'storm') && (this.stormT -= dt) <= 0) {
      this.stormT += c.stormEvery;
      const sick = this.mobs.filter(m => m.psn && m.hp > 0 && m.y > -20);
      if (sick.length) this.emit('storm', { at: sick.map(m => [m.x, m.y]) });
      for (const m of sick) this.hurt(m, Math.round(c.stormDamage * this.power), 'bolt');
    }
  }

  // 최대 체력 비례 피해. 보스에게는 10%만 들어간다.
  share(m, rate) { return Math.round(m.max * rate * (m.boss ? this.boss.percentRate : 1)); }

  // 초유니크: 태초의 번개, 보름달의 심판
  relics(dt) {
    const c = this.c, live = () => this.mobs.filter(m => m.hp > 0 && m.y > -20);
    if (this.uniq.includes('spark') && (this.sparkT -= dt) <= 0) {
      this.sparkT += 1;
      const to = live().sort((a, b) => b.y - a.y).slice(0, 5), o = this.muzzle;
      if (to.length) this.emit('bolt', { pts: [[o.x, o.y], ...to.map(m => [m.x, m.y])] });
      for (const m of to) this.hurt(m, this.share(m, c.sparkRate), 'bolt', null, 'spark');
    }
    if (this.uniq.includes('judge') && (this.judgeT -= dt) <= 0) {
      this.judgeT += c.judgeEvery;
      this.emit('judge');
      for (const m of live()) this.hurt(m, this.share(m, c.judgeRate), 'moon', null, 'judge');
    }
  }

  // by: 숫자 색을 정하는 종류, src: 조합 분석에서 피해를 모을 능력
  hurt(m, amount, by, at, src = { star: 'meteor' }[by] || by) {
    if (m.hp <= 0 || m.hide > 0 || (m.boss && this.phase === 'finale')) return;
    if (this.chill < 1 && this.value('frost')) { // 느려진 적은 더 아프다.
      const more = Math.round(amount * this.c.frostHurt), was = typeof src === 'object' ? src : { [src]: amount }, sum = Object.values(was).reduce((a, v) => a + v, 0);
      src = { ...was, frost: sum * more / amount }; amount += more;
    }
    record(this, src, Math.min(amount, m.hp), amount >= m.hp); // 남은 체력보다 큰 피해는 세지 않는다.
    m.hp -= amount;
    this.emit('hit', { id: m.id, x: m.x, y: m.y, amount, by, combo: this.combo, px: at?.x, py: at?.y });
    if (m.boss && m.hp <= 0) { this.finale(m); return; }
    if (m.hp <= 0) this.kill(m); else if (m.trait === 'dice' && by !== 'poison') turnFace(this, m); else if (m.trait === 'fox' && !m.blinked) blink(this, m);
  }

  // 보스의 마지막 순간: 전투를 멈추고, 곁에 남은 친구들과 마지막 한 발을 쏜다.
  finale(m) {
    Object.assign(m, { hp: 1, weak: -1, psn: 0 });
    this.shots = [];
    this.bodies = []; this.laser = null;
    this.phase = 'finale';
    this.emit('finale', { friends: this.continues });
  }
  lastShot() { const m = bossOf(this); if (this.phase === 'finale' && m) this.kill(m); }

  kill(m) {
    const c = this.c;
    if (m.boss) { // 승리
      const last = this.last;
      this.score += this.boss.score + (last ? this.d.story.friendScore * this.continues : 0); // 마지막 보스에서는 곁에 남은 친구 수만큼 더한다.
      this.broken++;
      this.emit('bossdown', { x: m.x, y: m.y, at: this.mobs.filter(v => v !== m).map(v => [v.x, v.y]) });
      this.mobs = []; this.shots = []; this.todo = [];
      if (!last) { this.phase = 'clear'; this.emit('clear'); return; } // 다음 장으로 가는 이야기를 기다린다.
      this.won = true; this.phase = 'over';
      this.emit('over');
      return;
    }
    this.combo++;
    this.comboT = c.comboTime;
    this.broken++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const gain = Math.round(c.scorePerMonster * m.w * (m.gold ? 10 : m.trait ? 2 : 1) * (1 + this.d.moon.body.score * ((m.push?.chain || 1) - 1)) * Math.min(c.comboMax, 1 + c.comboStep * (this.combo - 1)));
    this.score += gain;
    this.gems.push({ id: this.nextId++, x: m.x, y: Math.max(0, m.y), t: 0 });
    this.emit('break', { id: m.id, x: m.x, y: m.y, w: m.w, gain, combo: this.combo, small: m.small, mini: m.mini, trait: m.trait, gold: m.gold, face: m.face });
    if (this.value('frost') && this.rng.next() * 100 < this.value('frost')) { if (!this.slowT) this.emit('frost'); this.slowT = Math.min(c.frostMax, this.slowT + c.frostTime); }
    const comet = has(this, 'comet');
    if (this.value('blast')) this.blast(m.x, m.y, m.max, comet ? 1 : this.value('blast') / 100, m.id);
    if (comet) this.shards(m.x, m.y, 3);
    if (m.push) launch(this, m, m.push);
    traitKill(this, m);
  }

  // 다음 장: 능력은 그대로, 체력을 모두 채우고 등불을 건넨 친구 하나가 돌아온다. 보상으로 주사위를 굴린다.
  nextChapter() {
    if (this.phase !== 'clear') return false;
    const c = this.c, R = this.d.chapters.reward;
    this.wave = this.d.chapters.list[this.chapter + 1].first;
    this.time = (this.wave - 1) * c.waveTime;
    // 능력, 레벨, 공, 초유니크를 모두 처음 상태로 되돌린다. 점수와 이어하기만 가져간다.
    const keep = { score: this.score, broken: this.broken, caught: this.caught, bestCombo: this.bestCombo, seen: this.seen, wave: this.wave, time: this.time, nextId: this.nextId, continues: Math.min(c.continues, this.continues + R.friend), safe: 2 };
    const events = this.events; this.reset(this.rng.s); Object.assign(this, keep, { events, mobs: [], queue: [], untilRow: 0 });
    this.phase = 'play';
    for (let y = 150; y > -40;) { const gap = this.nextRow(y); y -= gap; if (y <= -40) this.untilRow = -26 - y; }
    this.emit('chapter', { n: this.chapter });
    return true;
  }

  // 경험치 보석: 떨어져 바닥에 잠시 남는다. 토끼가 가까이 가면 끌려온다.
  collect(dt) {
    const c = this.c, hy = this.y;
    for (const g of this.gems) {
      const dx = this.x - g.x, dy = hy - g.y, d = Math.hypot(dx, dy);
      if (d < c.gemTouch) { g.got = true; this.xp++; this.emit('gem', { x: g.x, y: g.y }); continue; }
      if (g.pull || d < this.magnet) { const v = (g.pull ? 760 : 420) * dt; g.x += dx / d * v; g.y += dy / d * v; continue; }
      if (g.y < floorY(c) - 2) g.y = Math.min(floorY(c) - 2, g.y + c.gemFall * dt); else g.t += dt;
    }
    this.gems = this.gems.filter(g => !g.got && g.t < c.gemLife);
    while (this.xp >= this.needXp) { this.xp -= this.needXp; this.level++; this.todo.unshift('card'); }
  }

  // 전투를 멈추고 여는 화면: 카드, 능력 강화, 운명의 주사위
  openNext() {
    while (this.phase === 'play' && this.todo.length) {
      const k = this.todo.shift();
      if (k === 'boss') { spawnBoss(this); continue; }
      if (k === 'dice' || k === 'gold') {
        if (this.rolls >= this.d.dice.perChapter) continue; // 운명의 주사위는 장마다 두 번까지
        this.rolls = (this.rolls || 0) + 1; this.rerolls++; this.dice = makeDice(k === 'gold'); this.phase = 'dice'; this.emit('dice'); return; }
      this.cards = { up: k === 'up', list: makeCards(this, k === 'up') };
      if (!this.cards.list.length) { this.cards = null; this.addBalls(1); continue; } // 올릴 능력이 없으면 공 +1
      this.phase = 'card';
      this.emit('card');
    }
  }
  pick(i) {
    const card = this.phase === 'card' && this.cards.list[i];
    if (!card) return null;
    applyCard(this, card);
    this.cards = null;
    this.phase = 'play';
    this.emit('pick', { card });
    this.openNext();
    return card;
  }
  reroll() {
    if (!canReroll(this)) return false;
    this.rerolls--;
    const key = l => l.map(v => v.id).sort().join(), was = key(this.cards.list);
    for (let i = 0; i < 12; i++) { this.cards.list = makeCards(this, this.cards.up); if (key(this.cards.list) !== was) break; } // 방금 본 카드와 똑같이 나오지 않게 한다.
    return true;
  }

  // 붉은 룬을 넘은 몬스터는 사라지고 체력이 1 준다. 직후 잠깐은 더 줄지 않는다.
  breach() {
    const c = this.c, boss = bossOf(this), out = this.mobs.filter(m => !m.boss && !m.small && !m.mini && m.y + c.monsterHalf >= lineY(c));
    if (boss && bossBreach(this, boss)) { this.hp = 1; this.safe = 0; this.lose([boss], true); return; } // 보스가 룬에 닿으면 패배
    if (!out.length) return;
    this.mobs = this.mobs.filter(m => !out.includes(m));
    if (this.safe > 0) { this.emit('blocked', { at: out.map(m => [m.x, m.y]) }); return; }
    this.lose(out);
  }

  // 앞으로 나간 토끼가 몬스터에 닿으면 체력이 1 줄고 뒤로 밀려난다.
  touch() {
    if (this.safe > 0 || this.phase !== 'play') return;
    const h = this.c.monsterHalf, m = this.mobs.find(v => !v.small && !v.hide && Math.abs(v.x - this.x) < (v.hw || h) + 11 && Math.abs(v.y - this.y) < (v.hh || h) + 13);
    if (!m) return;
    this.y = Math.min(this.home, this.y + 70);
    this.lose([{ x: this.x, y: this.y - 40 }]);
  }

  // pierce: 보호막으로 막을 수 없는 피해(보스가 룬에 닿음)
  lose(at, pierce = false) {
    const c = this.c;
    if (this.guard > 0 && !pierce) {
      if (this.guard === this.value('guard')) this.guardT = this.guardEvery;
      this.guard--;
      this.safe = c.safeTime;
      this.emit('guard', { left: this.guard, at: at.map(m => [m.x, m.y]) });
      if (has(this, 'armor')) { this.stopT = c.freezeTime; this.emit('freeze'); }
      return;
    }
    this.hp--;
    this.safe = c.safeTime;
    this.combo = 0;
    this.emit('hurt', { at: at.map(m => [m.x, m.y]) });
    if (this.hp <= 0 && this.uniq.includes('phoenix') && !this.reborn) { // 불사조 깃털
      this.reborn = true;
      this.hp = c.playerHp;
      this.safe = 3;
      this.emit('phoenix', { at: this.mobs.map(m => [m.x, m.y]) });
      this.mobs = this.mobs.filter(m => m.boss);
      for (const m of this.mobs) m.y = this.boss.enterY; // 보스는 위로 밀려난다.
      this.shots = [];
    }
    if (this.hp <= 0) { this.phase = this.continues > 0 ? 'down' : 'over'; this.emit(this.phase); }
  }

  // 이어하기: 능력과 점수는 그대로, 체력을 모두 채우고 가까운 몬스터를 치운다. 보스는 위로 밀려난다.
  revive() {
    if (this.phase !== 'down') return false;
    const c = this.c, near = this.mobs.filter(m => !m.boss && !m.gold && m.y > c.reviveClear);
    this.continues--;
    this.hp = c.playerHp;
    this.safe = c.reviveSafe;
    this.shots = [];
    this.mobs = this.mobs.filter(m => !near.includes(m));
    for (const m of this.mobs) if (m.boss) m.y = this.boss.enterY;
    this.phase = 'play';
    this.emit('revive', { at: near.map(m => [m.x, m.y]) });
    return true;
  }
  giveUp() { if (this.phase === 'down') { this.phase = 'over'; this.emit('over'); } }

  save() { return JSON.parse(JSON.stringify({ ...Object.fromEntries(KEEP.map(k => [k, this[k]])), seed: this.rng.s })); }
  load(d) {
    const { seed, bonus, ...rest } = JSON.parse(JSON.stringify(d));
    Object.assign(this, rest, { events: [] });
    this.uniq = this.uniq.map(id => (id === 'blade' ? 'sword' : id)); // 예전 이름
    if (this.phase === 'bonus') this.phase = 'play'; // 예전 보너스 판에서 저장된 상태
    this.todo = this.todo.map(k => (k === 'bonus' ? 'dice' : k));
    this.rng = new Rng(seed);
  }
}
