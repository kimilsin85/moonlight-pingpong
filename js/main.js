// 입력, 화면 전환, 게임 루프
import { Game } from './core/game.js';
import { slots, canReroll } from './core/cards.js';
import { analyze, keepBest, nextEvolution } from './core/stats.js';
import { placeOf } from './core/chapters.js';
import { makeDice, rollDice, takeDice, rollAgain, canAgain } from './core/dice.js';
import { Renderer, HUE } from './render.js';
import * as art from './sprites.js';
import * as scores from './music.js';
import { Effects } from './effects.js';
import { sfx, sound, unlock, sleep } from './sound.js';
import { loadSave, writeSave } from './storage.js';

const $ = id => document.getElementById(id);
const json = f => fetch(`data/${f}.json`).then(r => { if (!r.ok) throw Error(f); return r.json(); });
const PC = matchMedia('(hover:hover) and (pointer:fine)').matches;
const STEP = 1 / 60, num = n => n.toLocaleString('ko-KR');

async function boot(hot) {
  const names = ['balance', 'waves', 'theme', 'abilities', 'synergies', 'evolutions', 'dice', 'boss', 'story', 'weapons', 'traits', 'moon', 'chapters'], cfg = {};
  try { (await Promise.all(names.map(json))).forEach((v, i) => { cfg[names[i]] = v; }); }
  catch { $('best').textContent = '게임 데이터를 불러오지 못했습니다. 페이지를 새로 고쳐 주세요.'; $('start').hidden = true; return; }
  await Promise.race([document.fonts?.load('bold 20px Galmuri11', '콤보0123456789').catch(() => {}), new Promise(r => setTimeout(r, 2500))]);

  await art.loadPictures(cfg.theme.pictures);

  const { balance, theme } = cfg, save = loadSave();
  const game = new Game(cfg), fx = new Effects(), view = new Renderer($('view'), cfg);
  let mode = 'title', drag = null, last = 0, acc = 0, slow = 0, overAt = 0, lockAt = 0, freeze = 0, scene = null, roll = null; // mode: title, story, play, card, dice, finale, pause, down, result
  const pile = { n: 0, t: 0, color: '' }; // 보스에게 준 피해 모음
  const keys = new Set(), sticks = {}; // sticks: 수동 조작에서 누르고 있는 손가락 { L, R }
  game.setManual(save.manual);
  sound.on = save.sound; scores.music.on = save.music;
  const { story } = cfg, { friends } = story, music = scores.music;
  const hearts = [art.heart(false), art.heart(true)].map(p => p.canvas(3).toDataURL());
  document.documentElement.style.setProperty('--frame', `url(${art.frame().canvas(3).toDataURL()})`);
  const icon = Object.fromEntries([...Object.entries(art.icons), ['ball', art.icons.balls], ['heal', () => art.heart(true)], ...['moon', 'gold', 'smash'].map(k => [k, () => art.ball(k)]), ['base', () => art.ball()], ['rocket', () => art.rocket()], ...['crescent', 'half', 'full'].map(k => [`moon_${k}`, () => art.lunar(k)]), ['moon_', () => art.lunar()], ['bomb', art.traits.bomb], ['die', () => art.diceMob(6)], ...Object.keys({ ...art.traits, dice: 1 }).map(k => [`mob_${k}`, () => (k === 'dice' ? art.diceMob(5) : art.monster(k))])].map(([k, f]) => [k, f().canvas(3).toDataURL()]));
  $('poster').replaceChildren(...['hamster', null, 'quokka', 'squirrel'].map(m => { const c = (m ? art.friend(m) : art.rabbit(true)).canvas(8); if (!m) c.className = 'me'; return c; }));

  const on = {
    shoot(e) { const o = game.muzzle; fx.kick = 1; fx.spark(o.x + Math.cos(game.aim) * 30, o.y - Math.sin(game.aim) * 30, e.moon ? theme.moon : theme.gold, 9); sfx.shoot(); },
    hit(e) {
      const [size, color] = { moon: [20, theme.moon], gold: [26, theme.gold], bolt: [18, theme.bolt], blast: [18, theme.fire], poison: [14, theme.poison], body: [22, '#ffb06a'], laser: [23, '#c8fff0'], missile: [19, theme.missile], star: [21, theme.star], blade: [15, theme.blade], orbit: [14, theme.orbit], crit: [27, theme.crit], quake: [16, theme.quake], smash: [28, theme.smash], weak: [24, theme.weak] }[e.by] || [14, '#fff'];
      if (e.px !== undefined) { // 공이 닿은 자리의 섬광
        const big = { smash: 20, gold: 18, weak: 20, crit: 16, moon: 12 }[e.by] || 7;
        fx.spark(e.px, e.py, color, big);
        if (big > 17) { fx.burst(e.px, e.py, [color, '#fff'], 5, .8); fx.zoom(.5); }
      }
      // 연속으로 맞아도 점멸은 0.2초에 한 번
      if (e.by !== 'poison') { fx.flash.has(e.id) || fx.flash.set(e.id, .2); sfx.hit(Math.min(14, e.combo)); }
      if ((e.by === 'ball' && fx.texts.length > 16) || (e.by === 'quake' && fx.texts.length > 6)) return;
      if (e.by === 'laser') { fx.bump(game.laser?.full ? .75 : .45); fx.spark(e.x + (Math.random() - .5) * 30, e.y + (Math.random() - .5) * 30, theme.moon, 18); if (fx.texts.length > 9) return; } // 큰 숫자가 잘 보이도록 작은 숫자를 줄인다.
      if (game.mobs.some(m => m.boss && m.id === e.id)) { // 보스 피해는 모아서 하나의 숫자로 보여 준다.
        pile.n += e.amount;
        if (e.by !== 'weak' && e.by !== 'smash') return;
        pile.color = color;
        return;
      }
      fx.text(e.x + (Math.random() - .5) * 34, e.y - 12, e.by === 'crit' ? `${e.amount}!` : e.amount, size, color, .45);
      if (e.by === 'crit') sfx.crit();
    },
    launch(e) { for (let i = 0; i < Math.min(4, e.n); i++) fx.spark(game.x + (i - 1.5) * 16, game.y - 34, theme.missile, 13); fx.smoke(game.x, game.y - 20, 4, '#8a7a90'); fx.kick = 1; sfx.launch(); },
    slash() { fx.ring(game.x, game.y - 20, theme.blade, 50); sfx.slash(); },
    burst(e) { fx.boom(e.x, e.y, false, e.look, e.r / 46); fx.spark(e.x, e.y, HUE[e.look], 15); fx.ring(e.x, e.y, HUE[e.look], e.r); fx.burst(e.x, e.y, [HUE[e.look], '#fff'], 6, 1.1); fx.bump(.22); sfx.pop(); },
    block(e) { fx.spark(e.x, e.y, theme.orbit, 22); fx.burst(e.x, e.y, [theme.orbit, theme.danger], 8); sfx.catch(); },
    swarm() { fx.text(view.W / 2, view.H * .3, '박쥐 떼!', 26, '#c9a0ff', 1.3); sfx.swarm(); },
    blast(e) { fx.boom(e.x, e.y, e.big); fx.ring(e.x, e.y, theme.fire, e.big ? 84 : 64); fx.burst(e.x, e.y, ['#fff3b8', '#ffb52e', '#ef5a24'], e.big ? 10 : 6, 1.2); fx.bump(e.big ? .45 : .2); sfx.blast(); },
    bolt(e) { fx.bolt(e.pts, theme.bolt); sfx.bolt(); },
    storm(e) { for (const [x, y] of e.at.slice(0, 10)) fx.bolt([[x + 20, -10], [x, y]], theme.poison); fx.bump(.5); sfx.bolt(); },
    gem(e) { fx.spark(e.x, e.y, theme.gem, 10); fx.text(e.x, e.y - 20, '+1', 13, theme.gem, .4); sfx.gem(game.xp); },
    finale(e) { startFinale(e.friends); },
    card() { fx.red = 0; fx.beam(game.x, game.y, game.cards.up ? theme.gold : theme.gem); fx.ring(game.x, game.y, theme.gem, 90); sfx.level(); openCards(); },
    pick(e) { e.card.type === 'evolve' && (fx.text(view.W / 2, view.H * .5, `${e.card.name} 진화!`, 36, theme.gold, 1.8), fx.bump(1), fx.flashAll(.35), fx.burstRays(view.W / 2, view.H * .5, theme.gold), fx.beam(game.x, game.y, theme.gold, 130), fx.ring(game.x, game.y, theme.gold, 200)); },
    dice() { fx.combo.t = 0; fx.texts = []; fx.bits = []; roll = { t: 0, stops: [Infinity, Infinity, Infinity], end: Infinity, tick: 0 }; sfx.level(); show('dice'); },
    smash(e) { fx.ring(e.x, e.y, theme.smash, 70); fx.burst(e.x, e.y, [theme.smash, '#fff'], 12, 1.3); fx.spark(e.x, e.y, theme.smash, 26); fx.zoom(1); fx.text(e.x, e.y - 34, '받아치기!', 22, theme.smash, .7); fx.bump(.5); fx.kick = 1; freeze = .05; sfx.smash(); navigator.vibrate?.(25); },
    boss() { fx.text(view.W / 2, view.H * .5, game.boss.rise, 34, theme.danger, 2.6); fx.text(view.W / 2, view.H * .5 + 40, `"${lineOf().start}"`, 17, '#fff4e0', 3.6); fx.bump(1); fx.red = .6; for (let i = 0; i < 8; i++) fx.smoke(40 + i * 40, 20, 2, '#5a4a5c', 1.6); sfx.roar(); navigator.vibrate?.([80, 60, 160]); },
    warn(e) { fx.ring(e.x - 32, e.y - 10, theme.danger, 40); fx.ring(e.x + 32, e.y - 10, theme.danger, 40); },
    aimed() { if (save.warned) return; save.warned = true; writeSave(save); notice.push({ img: icon.rocket, name: '몬스터 미사일', text: '붉게 빛나면 발사. 피하거나 공으로 격추' }); },
    launch(e) { fx.spark(e.x, e.y, theme.danger, 16); fx.smoke(e.x, e.y, 3, '#7a3a32'); sfx.launch(); },
    popped(e) { fx.boom(e.x, e.y, false); fx.ring(e.x, e.y, theme.fire, 40); fx.text(e.x, e.y - 18, '격추!', 16, theme.gold, .5); sfx.catch(); },
    volley(e) { fx.spark(e.x, e.y, theme.danger, 26); fx.smoke(e.x, e.y, 5, '#7a3a32'); fx.bump(.4); sfx.shot(); },
    angry() { fx.text(view.W / 2, view.H * .55, '약점이 드러났다!', 30, theme.moon, 2); fx.bump(1); sfx.roar(); },
    half() { fx.text(view.W / 2, view.H * .55 + 38, `"${lineOf().half}"`, 17, '#fff4e0', 3.4); fx.bump(1); sfx.roar(); },
    bossdown(e) { for (let i = 0; i < 7; i++) { const x = e.x + (i % 3 - 1) * 52, y = e.y + (i % 2 ? 24 : -24); fx.burst(x, y, ['#ffdc92', '#dc9a48', '#645a82', '#fff'], 22, 1.8); fx.ring(x, y, i % 2 ? theme.gold : '#fff', 90 + i * 24); fx.boom(x, y, true); fx.smoke(x, y, 4, '#5a4a5c', 2); } fx.flashAll(.4); fx.zoom(1); fx.burstRays(e.x, e.y, theme.gold, 2.2); for (const [x, y] of e.at) fx.burst(x, y, ['#fff', theme.gold], 8); for (const [x, y] of e.at) fx.soul(x, y); game.chapter ? fx.text(view.W / 2, view.H * .45, `"${lineOf().end}"`, 19, '#fff4e0', 3) : fx.visit({ id: 'elder', x: e.x, y: e.y + 20, line: `"${lineOf().end}"`, life: 3.4 }); fx.bump(1); slow = 1.2; sfx.roar(); sfx.win(); },
    splash(e) { for (let i = 0; i < 5; i++) fx.ring(e.x + (i - 2) * 26, e.y + 20, i % 2 ? '#a8f0ff' : '#fff', 40 + i * 14); fx.burst(e.x, e.y + 10, ['#a8f0ff', '#4fb8ff', '#fff'], 34, 1.7); fx.bump(.5); sfx.splash(); },
    dark() { fx.text(view.W / 2, view.H * .6, '그믐이 빛을 삼킨다', 22, '#c9a0ff', 1.6); fx.bump(.6); sfx.roar(); },
    blink(e) { for (const x of [e.x, e.to]) { fx.ring(x, e.y, '#a06aff', 44); fx.smoke(x, e.y, 4, '#6a4ab0', 1.2); } fx.spark(e.to, e.y, '#ffd25a', 14); sfx.blink(); },
    part(e) { fx.ring(e.x, e.y, '#8ae8ff', 50); fx.burst(e.x, e.y, ['#8ae8ff', '#fff'], 10, 1.1); sfx.splash(); },
    clear() { overAt = 3.4; },
    chapter(e) { save.run = { chapter: e.n, score: game.score, continues: game.continues }; writeSave(save); fx.text(view.W / 2, view.H * .4, `${e.n + 1}장 ${cfg.chapters.list[e.n].name}`, 38, theme.gold, 2.6); fx.text(view.W / 2, view.H * .4 + 40, '능력을 처음부터 다시 키웁니다', 18, '#fff4e0', 2.6); sfx.wave(); },
    charge(e) {
      fx.spark(game.x, game.y - 40, theme.moon, 10); sfx.charge2(e.n);
      if (e.full) { fx.text(game.x, game.y - 62, '가득 찼다!', 20, theme.moon, 1); fx.ring(game.x, game.y, theme.moon, 90); sfx.ready(); }
      if (e.n === 5 && !save.surged && !told) { told = true; notice.push({ img: icon.surge, name: '달빛 포', text: save.manual ? (PC ? '클릭이나 스페이스로 레이저 발사' : '오른쪽 스틱을 톡 치면 레이저 발사') : '꾹 눌러 겨눈 뒤 놓으면 레이저 발사' }); }
    },
    surge() { if (!save.surged) { save.surged = true; writeSave(save); } sfx.surge(); },
    laser(e) {
      const o = game.muzzle, len = game.laser?.life || .8;
      for (const r of e.full ? [120, 210, 320] : [90, 150]) fx.ring(o.x, o.y, theme.moon, r);
      fx.boom(o.x, o.y - 8, true, 'moon', e.full ? 2 : 1.3); fx.burst(o.x, o.y - 8, [theme.moon, '#fff', '#8fa0d8'], e.full ? 38 : 20, 2.2); fx.flashAll(e.full ? .4 : .26);
      if (e.full) { fx.burstRays(o.x, o.y, theme.moon, 1.1); fx.text(view.W / 2, view.H * .36, '만월포!', 46, '#fff', 1.1); }
      fx.zoom(1); fx.bump(1); fx.kick = 1; freeze = e.full ? .11 : .07; sfx.laser(e.full, len); navigator.vibrate?.(e.full ? [40, 20, 260] : [30, 15, 110]);
    },
    knock(e) {
      fx.spark(e.x, e.y, '#ffd25a', 20); fx.ring(e.x, e.y, '#ffb06a', 46 + e.chain * 12); fx.burst(e.x, e.y, ['#ffd25a', '#fff'], 7, 1.3); fx.bump(Math.min(.8, .25 + e.chain * .12)); sfx.knock(Math.min(6, e.chain));
      const now = performance.now();
      if (e.chain > 1 && (e.chain > shown.n || now - shown.t > 500)) { Object.assign(shown, { n: e.chain, t: now }); fx.text(Math.max(84, Math.min(view.W - 84, e.x)), Math.max(60, e.y - 30), `당구 ${e.chain}연쇄!`, Math.min(32, 18 + e.chain * 3), e.chain > 2 ? theme.smash : theme.gold, .9); fx.zoom(.5); }
      if (e.chain > 2) freeze = .035;
    },
    trait(e) { const t = cfg.traits.list.find(v => v.id === e.id); notice.push({ img: icon[`mob_${e.id}`], name: t.name, text: t.text }); },
    gold() { fx.text(view.W / 2, view.H * .34, '황금 몬스터 출현!', 28, theme.gold, 1.8); sfx.gold(); },
    goldaway() { fx.text(view.W / 2, view.H * .34, '황금 몬스터가 달아났다', 18, '#c9b48a', 1.2); },
    clang(e) { fx.spark(e.x, e.y, '#dfe6f2', 13); sfx.clang(); },
    mend(e) { fx.ring(e.x, e.y, theme.mend, 70); for (const [x, y] of e.at.slice(0, 8)) { fx.spark(x, y - 6, theme.mend, 12); fx.text(x, y - 20, '+', 22, theme.mend, .6); } sfx.mend(); },
    face(e) { const [t, c] = [['회복...', theme.mend], ['폭발!', theme.fire], ['폭발!', theme.fire], ['공 +3!', theme.moon], ['공 +3!', theme.moon], ['십자 섬광!', theme.gold]][e.n - 1]; fx.text(e.x, e.y - 26, `${e.n} ${t}`, 22, c, .9); fx.ring(e.x, e.y, c, 60); },
    cross(e) { for (const [w, c] of [[1, theme.gold], [.5, '#fff']]) fx.bolt([[0, e.y], [view.W * w, e.y]], c); fx.beam(e.x, view.H, theme.gold, 54); fx.lane(e.y, theme.gold); fx.bump(.6); fx.zoom(.6); sfx.blast(); sfx.combo(); },
    frost() { fx.ring(view.W / 2, view.H * .4, theme.frost, 220); sfx.frost(); },
    freeze() { fx.text(view.W / 2, view.H * .45, '모두 얼어붙었다!', 28, theme.frost, 1.6); fx.flashAll(.25); for (const r of [140, 220, 300]) fx.ring(game.x, game.y, theme.frost, r); fx.bump(.6); sfx.frost(); },
    guard(e) { for (const [x, y] of e.at) fx.burst(x, y, [theme.moon, '#fff'], 8); fx.burst(game.x, game.y, [theme.moon, '#fff', theme.frost], 22, 1.5); fx.ring(game.x, game.y, theme.moon, 110); fx.text(game.x, game.y - 52, e.left ? `막았다! 남은 보호막 ${e.left}` : '막았다!', 19, theme.moon, 1.1); fx.bump(.5); sfx.guard(); navigator.vibrate?.(30); },
    guardup() { fx.ring(game.x, game.y, theme.moon, 60); sfx.catch(); },
    hop(e) { fx.spark(e.x, e.y, theme.quake, 12); fx.smoke(e.x, e.y, 2, '#8a6a50', .7); sfx.hop(); },
    quake(e) { for (let i = 0; i < 7; i++) fx.smoke(26 + i * 52, view.H - 16, 1, '#a07a58', 1.5); fx.lane(e.y - 4, theme.quake); fx.ring(e.x, e.y, theme.quake, 150); fx.bump(.4); sfx.quake(); },
    judge() { fx.flashAll(.22); fx.ring(view.W / 2, 200, theme.gold, 260); fx.ring(view.W / 2, 200, '#fff', 180); fx.bump(.6); sfx.blast(); },
    phoenix(e) { fx.text(view.W / 2, view.H * .5, '불사조 부활!', 40, theme.fire, 2); for (const [x, y] of e.at.slice(0, 16)) fx.burst(x, y, ['#fff3b8', '#ffb52e', '#ef5a24'], 12, 1.3); fx.beam(game.x, game.y, theme.fire, 150); fx.burstRays(game.x, game.y, theme.fire, 1.6); fx.flashAll(.35); fx.ring(game.x, game.y, theme.fire, 320); fx.bump(1); sfx.evolve(); },
    break(e) {
      fx.ghost(view.kind(e), e.x, e.y); fx.soul(e.x, e.y); if (Math.random() < .3) sfx.soul(); fx.smoke(e.x, e.y + 8, 3); fx.burst(e.x, e.y, theme.bits[view.kind(e).replace(/\d/, '')]); fx.ring(e.x, e.y);
      if (e.combo === 10 || e.combo === 20) { fx.zoom(1); fx.flashAll(.18); }
      fx.calm || $('score').getAnimations().length || $('score').animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], 140);
      fx.text(e.x, e.y, `+${e.gain}`, 21, '#ffd25a', .7);
      if (e.combo >= 3) fx.combo = { n: e.combo, t: .9 };
      if (e.gold) { fx.boom(e.x, e.y, true, 'gold', 1.8); fx.burst(e.x, e.y, [theme.gold, '#fff8c0', '#fff'], 40, 2); fx.burstRays(e.x, e.y, theme.gold, 1.4); fx.text(view.W / 2, view.H * .42, game.todo.includes('gold') ? '보물이다! 주사위 한 번 더' : '보물이다!', 25, theme.gold, 1.6); fx.zoom(1); sfx.evolve(); navigator.vibrate?.([40, 30, 60]); }
      e.combo % 10 === 0 ? (sfx.combo(), fx.bump(.7)) : sfx.break();
    },
    catch(e) { fx.spark(e.x, e.y, theme.moon, 13); fx.ring(e.x, e.y, theme.moon); sfx.catch(); },
    wave(e) { fx.text(view.W / 2, view.H * .55, `웨이브 ${placeOf(cfg, e.wave)}, 공 +${e.more}`, 26, '#ffd25a', 1.5); sfx.wave(); if (e.lunar) { const p = cfg.moon.phases[e.lunar]; notice.unshift({ img: icon[`moon_${e.lunar}`], name: p.name, text: p.text }); } },
    blocked(e) { for (const [x, y] of e.at) fx.burst(x, y, [theme.danger, '#ffb08a'], 8); },
    hurt(e) { on.blocked(e); fx.red = 1; fx.bump(1); slow = .3; sfx.hurt(); navigator.vibrate?.(60); },
    down() { overAt = .7; },
    revive(e) { on.blocked(e); const f = friends[used() - 1]; fx.visit({ id: f.id, x: Math.max(60, Math.min(view.W - 60, game.x + (game.x > view.W / 2 ? -54 : 54))), y: game.y - 4 }); fx.text(view.W / 2, view.H * .45, `${f.name}의 등불을 받았다!`, 25, f.color, 2); fx.beam(game.x, game.y, theme.moon, 130); fx.flashAll(.3); fx.ring(game.x, game.y, theme.moon, 260); fx.bump(.6); sfx.evolve(); },
    over() { overAt = game.won ? 3.2 : .8; },
  };

  const nameOf = id => [...cfg.abilities, ...cfg.evolutions, ...cfg.dice.triple].find(v => v.id === id)?.name || '';
  const lineOf = () => story.bosses[game.chapter];
  const used = () => balance.continues - game.continues; // 등불을 건넨 친구 수
  const palIcon = friends.map(f => art.friend(f.id).canvas(3).toDataURL());
  const BASE = { ball: '기본 공', moon: '달빛탄', smash: '받아치기', gold: '황금 공', weak: '약점 공격', bomb: '폭탄 벌레', die: '주사위 몬스터', surge: '달빛 포', body: '당구 처치', lunar: '달의 힘' };
  const label = id => BASE[id] || nameOf(id), pic = id => icon[id === 'ball' ? 'base' : id];
  const tint = id => ({ moon: theme.moon, smash: theme.smash, gold: theme.gold, split: '#ffb06a', blast: theme.fire, comet: theme.fire, poison: theme.poison, storm: '#c9a0ff', bolt: theme.bolt, spark: theme.bolt, pierce: '#c4cdf5', lance: theme.moon, missile: theme.missile, meteor: theme.star, barrage: '#ff8ac8', blade: theme.blade, cyclone: theme.blade, orbit: theme.orbit, judge: '#fff3b8', surge: '#a8fff0', body: '#ffb06a', lunar: '#c9d6f6', bomb: '#ff6a5a', die: '#c9a0ff', frost: theme.frost, armor: theme.frost, heavy: '#c2ccdc', bounce: theme.quake, quake: theme.quake, crit: theme.crit, hunter: theme.crit, homing: '#ff8a7a', guard: theme.moon })[id] || '#dfe6ff';
  const short = n => (n >= 1e8 ? `${(n / 1e8).toFixed(1)}억` : n >= 1e4 ? `${(n / 1e4).toFixed(n >= 1e5 ? 0 : 1)}만` : num(Math.round(n)));
  const bars = (rows, full) => rows.map(r => `<div class="bar"><img alt="" src="${pic(r.id)}"><b>${label(r.id)}</b><span>${Math.max(1, Math.round(r.share * 100))}%</span><i><u style="width:${Math.max(2, r.share / rows[0].share * 100)}%;background:${tint(r.id)}"></u></i>${full ? `<small>총 ${short(r.sum)}, 초당 ${short(r.dps)}${r.kills ? `, 처치 ${r.kills}` : ''}</small>` : ''}</div>`).join('');
  const chips = (build, uniq) => build.map(v => `<div class="${v.lv ? '' : 'evo'}"><img alt="${nameOf(v.id)}" src="${icon[v.id]}"><small>${v.lv || '★'}</small></div>`).join('') + uniq.map(id => `<div class="uniq"><img alt="${nameOf(id)}" src="${icon[id]}"></div>`).join('');
  let back = 'result', noticeT = 0;
  const shown = { n: 0, t: 0 }; // 방금 보여 준 당구 연쇄. 글자가 겹치지 않게 한다.
  let told = false, aim = null; // aim: 몰아치기를 겨누는 중 { x, a, t }
  const notice = []; // 처음 만난 특성 몬스터 설명을 하나씩 보여 준다.
  function tellNotice(dt) {
    if ((noticeT -= dt) > 0) return;
    const n = notice.shift(), el = $('notice');
    el.hidden = !n;
    if (!n) return;
    noticeT = 3.2;
    el.innerHTML = `<img alt="" src="${n.img}"><b>${n.name}<small>${n.text}</small></b>`;
  }
  // 조합 분석 화면: 이번 판의 무기별 피해, 다음 진화, 역대 최강 조합
  function openStats(from) {
    back = from;
    const { rows, peak } = analyze(game), next = nextEvolution(game), best = [...rows].sort((a, b) => b.dps - a.dps)[0];
    $('speak').textContent = short(peak);
    $('srows').innerHTML = rows.length ? bars(rows.slice(0, 7), true) : '<p>아직 준 피해가 없습니다.</p>';
    $('smvp').textContent = best ? `초당 피해 1위: ${label(best.id)}` : '';
    $('snext').innerHTML = next ? `가까운 진화: <b>${next.name}</b><br>${next.need.map(n => `${nameOf(n.id)} ${n.lv}/3`).join(' + ')}` : '';
    $('sbest').innerHTML = save.builds.length ? save.builds.map((v, i) => `<li><b>${i + 1}</b><div class="build">${chips(v.build, v.uniq)}</div><span>초당 ${short(v.peak)}<small>${v.won ? '승리' : `웨이브 ${placeOf(cfg, v.wave)}`}</small></span></li>`).join('') : '<li>한 판을 마치면 기록됩니다.</li>';
    show('stats'); $('stats').querySelector('.scroll').scrollTop = 0;
  }
  // 달빛 포 게이지: 모은 구슬 수와 지금 쏠 수 있는지를 늘 보여 준다.
  let gaugeKey = '';
  function gauge() {
    const S = cfg.moon.surge, n = game.charge, full = n >= S.max, key = `${n}|${!!game.laser}`;
    if (key === gaugeKey) return;
    gaugeKey = key;
    const el = $('moonbar');
    el.className = game.laser ? 'fire' : full ? 'full' : n >= S.min ? 'ready' : '';
    [...el.lastElementChild.children].forEach((v, i) => v.classList.toggle('on', i < n));
    el.firstElementChild.textContent = game.laser ? '발사!' : full ? '만월포 준비!' : n >= S.min ? `발사 가능 ${n}/${S.max}` : `달빛 포 ${n}/${S.min}`;
  }
  $('moonbar').lastElementChild.innerHTML = Array.from({ length: cfg.moon.surge.max }, (_, i) => `<i class="${i + 1 === cfg.moon.surge.min ? 'min' : ''}"></i>`).join('');
  function hud() {
    gauge(); $('moonbar').hidden = !!game.dice || !!scene;
    $('wave').textContent = `웨이브 ${game.place}`; $('luna').src = icon[`moon_${game.lunar || ''}`]; $('luna').alt = cfg.moon.phases[game.lunar]?.name || '달 없는 밤';
    $('score').textContent = num(game.score);
    $('hp').innerHTML = Array.from({ length: balance.playerHp }, (_, i) => `<img alt="" src="${hearts[+(i < game.hp)]}">`).join('');
    $('pals').innerHTML = friends.map((f, i) => `<img alt="${f.name}" src="${palIcon[i]}" class="${i < used() ? 'off' : ''}">`).join('');
    $('hp').setAttribute('aria-label', `체력 ${game.hp}`);
    const tiles = slots(game).map(v => `<div class="${v.lv ? '' : 'evo'}"><img alt="${nameOf(v.id)}" src="${icon[v.id]}"><small>${v.lv || '★'}</small></div>`).join('');
    const relics = game.uniq.map(id => `<div class="uniq"><img alt="${nameOf(id)}" src="${icon[id]}"></div>`).join('');
    $('slots').innerHTML = tiles + '<div></div>'.repeat(Math.max(0, balance.maxKinds - slots(game).length)) + relics; $('rbuild').innerHTML = tiles + relics;
    const s = game.dice, done = s?.faces && roll && roll.t >= roll.end;
    $('foot').hidden = !!s || !!scene; $('luck').hidden = !s; $('tale').hidden = !scene || scene.kind === 'finale';
    if (s) {
      $('loot').textContent = done ? { none: '모두 다른 눈', pair: `${s.n} 두 개`, triple: `${s.n} 세 개!` }[s.kind] : s.faces ? '구르는 중' : s.gold ? '황금 몬스터 보상' : `${placeOf(cfg, game.wave - 1)} 돌파 보상`;
      const more = done && canAgain(game);
      $('roll').textContent = done ? '받기' : '굴리기'; $('roll').disabled = !!s.faces && !done;
      $('again3').hidden = !more; $('again3').textContent = `다시 (${game.rerolls})`; $('again3').disabled = more && !s.pick.length;
    }
    $('app').classList.toggle('manual', save.manual);
    $('auto').textContent = game.point ? '고정 해제' : save.manual ? '수동' : '자동';
    $('ctrl').textContent = `조작: ${save.manual ? '수동' : '자동'}`;
    $('how').textContent = save.manual ? (PC ? 'WASD로 움직이고 마우스로 겨눕니다. 공이 닿는 순간 W를 누르면 받아치기! 구슬을 3개 이상 모아 클릭하면 달빛 포!' : '왼쪽 스틱으로 앞뒤좌우로 움직이고, 오른쪽 스틱으로 각도를 정합니다. 공이 닿는 순간 스틱을 앞으로 튕기면 받아치기! 오른쪽 스틱을 톡 치면 달빛 포!') : '화면을 끌어 좌우로 움직이면 가까운 몬스터를 자동으로 노립니다. 떨어지는 공을 받아 모으고, 꾹 눌렀다 놓으면 달빛 포!';
    $('sound').textContent = save.sound ? '소리 켜짐' : '소리 꺼짐';
    $('tune').textContent = save.music ? '음악 켜짐' : '음악 꺼짐';
    $('sound').setAttribute('aria-pressed', save.sound);
    $('carry').hidden = $('carry2').hidden = !save.run; if (save.run) $('carry').textContent = $('carry2').textContent = `${save.run.chapter + 1}장부터`;
    $('best').textContent = save.bestLive ? `최고 점수 ${num(save.bestLive)}` : '';
  }
  function show(m) {
    mode = m; if (m !== 'story' && m !== 'finale') scene = null; tuneFor(m); drag = null; aim = null; game.lock = null; keys.clear(); release('L'); release('R');
    $('title').hidden = m !== 'title'; $('paused').hidden = m !== 'pause'; $('result').hidden = m !== 'result'; $('cards').hidden = m !== 'card'; $('down').hidden = m !== 'down'; $('stats').hidden = m !== 'stats'; if (m !== 'play') $('notice').hidden = true;
    hud();
    ({ play: $('view'), pause: $('resume'), result: $('again'), down: $('revive') })[m]?.focus({ preventScroll: true });
  }
  function openCards() {
    const { up, list } = game.cards;
    $('ctitle').textContent = up ? '보너스 보상' : `레벨 ${game.level}`;
    $('csub').textContent = up ? '강화할 능력이나 보급을 고르세요' : list[0].type === 'evolve' ? '진화할 수 있습니다!' : '능력을 하나 고르세요';
    $('list').innerHTML = list.map((c, i) => `<button type="button" data-i="${i}" class="${c.type === 'evolve' ? 'evo' : ''}"><img alt="" src="${icon[c.id]}"><b>${c.name}<small>${c.type === 'evolve' ? '진화' : c.type === 'extra' ? '보급' : c.lv ? `${c.lv} → ${c.lv + 1}레벨` : '신규'}</small></b><span>${c.text}${c.note ? `<em>${c.note}</em>` : ''}</span></button>`).join('');
    $('reroll').parentElement.hidden = up && !canReroll(game); $('reroll').textContent = `다시 뽑기 (${game.rerolls})`; $('reroll').disabled = !game.rerolls;
    lockAt = performance.now() + 300; // 움직이던 손가락이 카드를 잘못 누르지 않게 한다.
    show('card');
  }
  // 카드나 보너스 판을 닫은 뒤, 다음에 열 화면이 없으면 전투로 돌아간다.
  function resume() {
    flush();
    if (game.phase === 'play') { roll = null; slow = .5; acc = 0; show('play'); }
  }
  // 화면에 맞는 음악. 카드, 주사위, 일시정지에서는 멀리서 들리게 한다.
  function tuneFor(m) {
    const boss = game.mobs.some(v => v.boss);
    if (m !== 'stats') scores.play(m === 'title' || m === 'result' ? (game.won && m === 'result' ? 'ending' : 'title') : m === 'story' ? (scene?.kind === 'ending' ? 'ending' : 'title') : m === 'finale' ? 'finale' : (boss ? 'boss' : 'battle') + ['', 2, 3][game.chapter]);
    scores.muffle(/card|dice|pause|down|stats/.test(m));
  }
  // 이야기 장면. 화면을 누르면 다음 줄로, 넘기기를 누르면 끝으로 간다.
  function tell(kind, lines, end, then) { scene = { kind, t: 0, lines, end, then }; fx.clear(); show('story'); }
  function start() {
    unlock();
    if (save.intro) { begin(); return; }
    save.intro = true; writeSave(save);
    tell('intro', story.intro, story.introEnd, begin);
  }
  function startFinale(n) {
    const names = friends.slice(friends.length - n).map(f => f.name).join(', ');
    fx.texts = []; fx.trails.clear(); fx.flashAll(.35); sfx.charge();
    scene = { kind: 'finale', t: 0, shot: -1, text: story.finale[n].replace('{names}', names), n };
    show('finale');
  }
  function playEnding() {
    const n = game.continues, who = story.endingFriends[n] || story.endingFriends.some;
    tell('ending', story.ending.map(l => ({ ...l, text: l.text.replace('{friends}', who) })), story.endingEnd, finish);
  }
  function tellOn(dt) {
    const s = scene; s.t += dt;
    if (s.kind === 'finale') {
      if (s.shot >= 0) { s.shot += dt; if (s.shot >= .8) { scene = null; show('play'); game.lastShot(); flush(); } } else if (s.t > 9) fireLast();
    } else if (s.t >= s.end) s.then();
  }
  function fireLast() { if (scene?.kind === 'finale' && scene.shot < 0 && scene.t > 1.4) { scene.shot = 0; sfx.light(); fx.zoom(1); } }
  function tapTale() { const s = scene, next = s.lines.find(l => l.at > s.t + .4); s.t = next ? next.at : s.end; }
  function begin() {
    scene = null; notice.length = 0; noticeT = 0;
    game.reset((Math.random() * 2 ** 32) >>> 0); fx.clear(); acc = overAt = slow = 0;
    fx.text(view.W / 2, view.H * .62, '떨어지는 공과 보석을 받으세요', 22, '#ffd25a', 2.6);
    show('play');
  }
  // 장 사이 이야기를 보여 주고 다음 장으로 넘어간다.
  function playGap() {
    const n = game.chapter, G = story.gaps[n];
    tell('gap', G.lines, G.end, () => { scene = null; notice.length = 0; fx.clear(); acc = overAt = slow = 0; game.nextChapter(); resume(); });
    scene.n = n;
  }
  // 마지막으로 도착한 장의 처음부터 다시 한다. 능력은 처음부터 새로 키운다.
  function carryOn() {
    unlock(); scene = null; notice.length = 0; noticeT = 0; fx.clear(); acc = overAt = slow = 0;
    const r = save.run, old = r.state || r; // 예전 저장은 state 안에 점수가 있다.
    game.reset(Date.now()); game.setManual(save.manual);
    Object.assign(game, { wave: cfg.chapters.list[r.chapter].first - 1, phase: 'clear', score: old.score || 0, continues: Math.max(1, old.continues || 0) - cfg.chapters.reward.friend });
    game.nextChapter(); show('play');
  }
  const pause = () => { if (mode === 'play' && game.phase === 'play') show('pause'); };
  const flush = () => { const ev = game.takeEvents(); for (const e of ev) on[e.type]?.(e); if (ev.some(e => /break|wave|hurt|pick/.test(e.type))) hud(); };
  function fall() {
    const f = friends[used()], c = art.friend(f.id).canvas(8);
    $('pal').replaceChildren(c, art.lamp().canvas(6)); $('pal').style.setProperty('--c', f.color);
    $('dtitle').textContent = `${f.name}가 등불을 건넵니다`;
    $('dline').textContent = `"${f.line}"`;
    $('revive').textContent = `다시 일어서기 (${game.continues})`;
    sfx.over(); show('down');
  }
  function finish() {
    const record = game.score > save.bestLive;
    if (record) save.bestLive = game.score;
    if (game.won) save.run = null;
    save.builds = keepBest(save.builds, game); writeSave(save);
    $('rbars').innerHTML = bars(analyze(game).rows.slice(0, 3));
    $('rtitle').textContent = game.won ? '달빛이 돌아왔습니다' : record ? '최고 점수입니다' : '방어선이 뚫렸습니다';
    $('big').textContent = num(game.score);
    $('rwave').textContent = game.place; $('rbroken').textContent = game.broken; $('rcombo').textContent = game.bestCombo;
    const n = used();
    $('rcont').textContent = game.won && !n ? '세 친구가 모두 끝까지 함께했습니다' : n ? `${friends.slice(0, n).map(f => f.name).join(', ')}의 등불을 받았습니다` : '';
    game.won || sfx.over(); show('result');
  }

  // 자동: 끌면 좌우 이동, 짧게 누르면 그 지점으로 조준 고정. 손가락이 토끼를 가리지 않도록 끈 만큼만 움직인다.
  // 수동: 화면 왼쪽 절반은 이동 스틱, 오른쪽 절반은 각도 스틱. 두 손가락을 함께 쓴다.
  const app = $('app'), REACH = 38;
  const spot = e => { const r = $('view').getBoundingClientRect(); return { x: (e.clientX - r.left - view.ox) / view.k, y: (e.clientY - r.top - view.oy) / view.k }; };
  const knob = (k, x, y) => { $(`pad${k}`).firstElementChild.style.transform = `translate(${x}px,${y}px)`; };
  // 달빛 몰아치기: 자동은 꾹 눌러 겨누고 놓기, 수동은 오른쪽 스틱을 톡 치기, 키보드는 스페이스
  function shootMoon(a) {
    aim = null;
    if (game.surge(a)) { flush(); return true; }
    if (!game.laser && game.charge < cfg.moon.surge.min) { fx.texts = fx.texts.filter(t => t.tag !== 'need'); fx.text(game.x, game.y - 62, `달빛 구슬 ${game.charge}/${cfg.moon.surge.min}`, 18, theme.moon, .8); fx.texts.at(-1).tag = 'need'; sfx.tock(); } // 아직 모자랄 때
    return false;
  }
  function aimMoon(dt) {
    const S = cfg.moon.surge;
    if (!aim && drag && drag.far < 9 && performance.now() - drag.t > S.hold * 1000 && game.charge >= S.min && game.phase === 'play') { aim = { x: drag.lx ?? drag.x, a: game.aim, t: 0 }; game.moveTo(game.x); game.lock = game.aim; sfx.hold(); fx.ring(game.x, game.y, theme.moon, 120); navigator.vibrate?.(15); }
    if (!aim) return;
    aim.t += dt; fx.focus = Math.max(0, 1 - aim.t / S.limit);
    if (aim.t >= S.limit) { drag = null; shootMoon(game.lock); }
  }
  function release(k) {
    delete sticks[k];
    if (k === 'L') { game.setStick(0, 0); knob('L', 0, 0); } else knob('R', Math.cos(game.hand) * REACH, -Math.sin(game.hand) * REACH);
  }
  function push(k, e) {
    const s = sticks[k], dx = e.clientX - s.x, dy = e.clientY - s.y, d = Math.hypot(dx, dy), m = Math.min(1, d / REACH);
    if (k === 'L') { d < 5 ? game.setStick(0, 0) : game.setStick(dx / d * m, dy / d * m); }
    else if (d > 8) game.setHand(Math.atan2(-dy, dx));
    if (d) knob(k, dx / d * m * REACH, dy / d * m * REACH);
  }
  app.addEventListener('pointerdown', e => {
    unlock();
    if (e.target.closest('button')) return;
    if (mode === 'story') { tapTale(); return; }
    if (mode === 'finale') { fireLast(); return; }
    if (mode === 'dice') { // 굴리기 전에는 아무 곳이나, 굴린 뒤에는 주사위를 눌러 고른다.
      const s = game.dice, p = spot(e), i = Math.round((p.x - view.W / 2) / 112) + 1;
      if (s.state === 'ready') $('roll').click();
      else if (roll.t >= roll.end && canAgain(game) && Math.abs(p.y - 200) < 80 && i >= 0 && i < 3) { s.pick = s.pick.includes(i) ? s.pick.filter(v => v !== i) : [...s.pick, i]; sfx.tock(); hud(); }
      return;
    }
    if (mode !== 'play') return;
    if (save.manual) {
      const box = app.getBoundingClientRect(), k = e.clientX < box.left + box.width / 2 ? 'L' : 'R', p = $(`pad${k}`).getBoundingClientRect();
      if (e.pointerType === 'mouse' && e.target === $('view')) { // 컴퓨터: 전장을 클릭하면 그 방향으로 바로 발사
        const q = spot(e), o = game.muzzle; game.setHand(Math.atan2(o.y - q.y, q.x - o.x)); release('R'); shootMoon(game.hand); return;
      }
      if (sticks[k]) return;
      const inside = e.clientX > p.left - 14 && e.clientX < p.right + 14 && e.clientY > p.top - 8;
      sticks[k] = { t: performance.now(), far: 0, cx: e.clientX, cy: e.clientY, hand: game.hand, id: e.pointerId, x: inside ? p.left + p.width / 2 : e.clientX, y: inside ? p.top + p.height / 2 : e.clientY };
      push(k, e);
    } else {
      if (drag) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: game.tx, t: performance.now(), far: 0 };
    }
    try { app.setPointerCapture(e.pointerId); } catch { /* 캡처 불가 */ }
  });
  app.addEventListener('pointermove', e => {
    if (save.manual) {
      const k = Object.keys(sticks).find(v => sticks[v].id === e.pointerId);
      if (k) { sticks[k].far = Math.max(sticks[k].far, Math.hypot(e.clientX - sticks[k].cx, e.clientY - sticks[k].cy)); push(k, e); }
      else if (mode === 'play' && e.pointerType === 'mouse') { const p = spot(e), o = game.muzzle; game.setHand(Math.atan2(o.y - p.y, p.x - o.x)); release('R'); } // 컴퓨터에서는 마우스로 조준
      return;
    }
    if (drag?.id !== e.pointerId) return;
    drag.lx = e.clientX;
    if (aim) { game.lock = game.clampAngle(aim.a - (e.clientX - aim.x) * .011); return; }
    const dx = (e.clientX - drag.x) / view.k;
    drag.far = Math.max(drag.far, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
    if (drag.far < 6) return;
    game.moveTo(drag.from + dx * 1.3);
    // 벽 끝에서 더 끌었다가 돌아올 때 헛도는 구간을 없앤다.
    if (Math.abs(game.tx - (drag.from + dx * 1.3)) > 1) { drag.x = e.clientX; drag.from = game.tx; }
  });
  const lift = (e, tap) => {
    const k = Object.keys(sticks).find(v => sticks[v].id === e.pointerId), s = sticks[k];
    if (!k) return;
    if (tap && k === 'R' && mode === 'play' && performance.now() - s.t < 350 && s.far < 12) { game.hand = s.hand; shootMoon(s.hand); }
    release(k);
  };
  app.addEventListener('pointerup', e => {
    lift(e, true);
    if (drag?.id !== e.pointerId) return;
    if (aim) { drag = null; shootMoon(game.lock); return; }
    if (drag.far < 10 && performance.now() - drag.t < 300) {
      const { x, y } = spot(e);
      if (y > 0 && y < balance.rows * balance.cell && x > 0 && x < view.W) { game.point = { x, y }; hud(); }
    }
    drag = null;
  });
  app.addEventListener('pointercancel', e => { lift(e); if (drag?.id === e.pointerId) { drag = null; aim = null; game.lock = null; } });
  app.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (!e.target.closest?.('.scroll')) e.preventDefault(); }, { passive: false });
  const MOVE = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' }; // 한글 입력 상태에서도 되도록 글자가 아니라 자판 위치로 읽는다.
  addEventListener('keydown', e => {
    if ((mode === 'story' || mode === 'finale') && (e.code === 'Space' || e.key === 'Enter') && !e.target.closest?.('button')) { mode === 'story' ? tapTale() : fireLast(); e.preventDefault(); return; }
    if (e.code === 'KeyP' || e.key === 'Escape') { mode === 'pause' ? show('play') : pause(); return; }
    if (mode === 'card' && /^[1-3]$/.test(e.key)) { $('list').children[e.key - 1]?.click(); return; }
    if (mode === 'play' && e.code === 'Space' && !e.repeat && !e.target.closest?.('button')) { shootMoon(game.aim); e.preventDefault(); return; }
    const k = MOVE[e.code];
    if (mode === 'play' && k) { keys.add(k); e.preventDefault(); }
  });
  addEventListener('keyup', e => {
    const k = MOVE[e.code];
    if (keys.delete(k)) save.manual ? keys.size || game.setStick(0, 0) : game.moveTo(game.x);
  });

  $('start').onclick = start; $('carry').onclick = $('carry2').onclick = carryOn; $('again').onclick = $('restart').onclick = () => { unlock(); begin(); };
  $('tell').onclick = () => { unlock(); tell('intro', story.intro, story.introEnd, () => show('title')); };
  $('skip').onclick = () => scene?.then?.();
  $('tune').onclick = () => { save.music = music.on = !save.music; writeSave(save); unlock(); hud(); };
  $('rstats').onclick = () => openStats('result'); $('pstats').onclick = () => openStats('pause'); $('sclose').onclick = () => show(back);
  $('revive').onclick = () => { unlock(); if (game.revive()) resume(); };
  $('giveup').onclick = () => { game.giveUp(); game.takeEvents(); finish(); };
  $('pause').onclick = pause;
  $('resume').onclick = () => { unlock(); show('play'); };
  const setManual = on => { save.manual = on; writeSave(save); game.setManual(on); hud(); release('L'); release('R'); view.resize(); };
  $('ctrl').onclick = () => setManual(!save.manual);
  $('auto').onclick = () => { game.point ? (game.point = null, hud()) : setManual(!save.manual); $('view').focus({ preventScroll: true }); };
  $('list').onclick = e => {
    const b = e.target.closest('button');
    if (!b || mode !== 'card' || performance.now() < lockAt) return;
    const card = game.pick(+b.dataset.i);
    if (!card) return;
    card.type === 'evolve' ? sfx.evolve() : sfx.combo();
    resume();
  };
  $('reroll').onclick = () => { if (game.reroll()) { sfx.wave(); openCards(); } };
  const spin = stops => { roll = { t: 0, tick: 0, stops, end: Math.max(...stops) }; sfx.wave(); hud(); };
  $('again3').onclick = () => {
    if (mode !== 'dice' || !(roll.t >= roll.end) || !rollAgain(game)) return;
    const { last, faces } = game.dice; let at = .3; // 고른 주사위만 차례로 다시 멈춘다.
    const keep = faces.filter((_, i) => !last.includes(i)), hope = new Set(keep).size === 1;
    spin([0, 1, 2].map(i => (last.includes(i) ? (at += fx.calm ? .2 : hope && i === last.at(-1) ? 1.9 : .8) : -1)));
  };
  $('roll').onclick = () => {
    if (mode !== 'dice') return;
    const s = game.dice;
    if (s.state === 'ready') {
      rollDice(game);
      const twin = s.faces[0] === s.faces[1]; // 앞의 둘이 같으면 마지막 주사위를 더 오래 굴린다.
      spin(fx.calm ? [.2, .4, .6] : [.9, 1.5, twin ? 3.4 : 2.1]);
    } else if (roll.t >= roll.end + .25) { takeDice(game); sfx.combo(); hud(); resume(); }
  };
  $('sound').onclick = () => { save.sound = sound.on = !save.sound; writeSave(save); unlock(); hud(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); sleep(document.hidden); });
  new ResizeObserver(() => view.resize()).observe($('view'));

  // 주사위가 하나씩 멈추는 연출
  function tumble(dt) {
    const s = game.dice, was = roll.t;
    if (!s.faces) return;
    roll.t += dt;
    if (roll.t < roll.end && (roll.tick -= dt) <= 0) { roll.tick = roll.end - roll.t < .5 ? .15 : .07; sfx.tock(); }
    roll.stops.forEach((at, i) => {
      if (was >= at || roll.t < at) return;
      const x = view.W / 2 + (i - 1) * 112;
      sfx.open(i); fx.bump(.4); fx.burst(x, 246, ['#c0ab98', '#6b5560'], 8, .6);
      if (at < roll.end) return;
      const hot = s.faces.map((n, k) => (n === s.n ? view.W / 2 + (k - 1) * 112 : null)).filter(v => v !== null);
      for (const v of hot) fx.ring(v, 206, theme.gold, 60);
      if (s.kind === 'pair') sfx.combo();
      if (s.kind === 'triple') { fx.flashAll(.4); fx.burstRays(view.W / 2, 206, theme.gold, 3); fx.zoom(1); for (const c of [theme.gold, theme.moon, theme.gem]) { fx.burst(view.W / 2, 220, [c, '#fff'], 40, 2.2); fx.ring(view.W / 2, 206, c, 120 + 90 * fx.rings.length); } fx.bump(1); navigator.vibrate?.([60, 40, 120]); sfx.evolve(); }
      hud();
    });
  }
  function tick(dt) {
    if (mode === 'play') {
      if (overAt > 0 && (overAt -= dt) <= 0) { if (game.phase === 'down') fall(); else if (game.phase === 'clear') playGap(); else game.won ? playEnding() : finish(); }
      if (keys.size) { const x = keys.has('r') - keys.has('l'), y = keys.has('d') - keys.has('u'); save.manual ? game.setStick(x, y) : x && game.moveTo(game.x + x * 60); }
      if (freeze > 0) { freeze -= dt; dt = 0; } // 받아치는 순간 살짝 멈춘다.
      slow = Math.max(0, slow - dt);
      acc = Math.min(acc + dt * (aim ? cfg.moon.surge.slow : slow ? .35 : 1), .1);
      while (acc >= STEP && game.phase === 'play') { game.step(STEP); fx.trace(game.balls); acc -= STEP; }
      flush();
      if ((pile.t -= dt) <= 0 && pile.n) {
        const m = game.mobs.find(v => v.boss);
        if (m) fx.text(m.x + (Math.random() - .5) * 110, m.y + 58, num(pile.n), Math.min(34, 17 + Math.sqrt(pile.n) / 5), pile.color || '#fff', .6);
        Object.assign(pile, { n: 0, t: .2, color: '' });
      }
      aimMoon(dt); tellNotice(dt); gauge();
      $('bar').firstChild.style.width = `${(game.time % balance.waveTime) / balance.waveTime * 100}%`;
      $('xp').firstChild.style.width = `${game.xp / game.needXp * 100}%`; $('xp').lastChild.textContent = `레벨 ${game.level}`;
    } else if (mode === 'dice') tumble(dt); else if (scene) tellOn(dt);
    // 전투가 뜨거울수록 음악에 악기가 더해진다.
    const hot2 = mode === 'play' ? Math.min(1, (game.wave - cfg.chapters.list[game.chapter].first + 1) / 11 + game.chapter * .15 + fx.combo.n * (fx.combo.t > 0) / 40 + (game.hp === 1 ? .2 : 0)) : music.heat;
    music.heat += (hot2 - music.heat) * Math.min(1, dt * 1.5);
    if (mode !== 'pause' && mode !== 'card' && mode !== 'stats') fx.step(dt);
    view.draw(game, fx, mode === 'pause' || mode === 'card' || mode === 'stats' ? 0 : dt, mode === 'play' && game.phase === 'play', roll, scene);
  }
  function frame(t) { if (mode !== 'pause' && t - last < 200) view.pace(t - last); const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; requestAnimationFrame(frame); tick(dt); } // 다음 프레임을 먼저 예약해, 화면 오류 하나로 게임이 멈추지 않게 한다.

  // 새 버전으로 페이지가 바뀌어도 하던 판을 일시정지 상태로 이어 간다.
  self.claude?.hot?.snapshot?.(() => ({ v: 3, state: (/play|pause|card|dice|down|finale/.test(mode) || (mode === 'stats' && back === 'pause') || game.phase === 'clear') && game.phase !== 'over' ? game.save() : null }));
  if (hot?.v === 3 && hot.state) { game.load(hot.state); if (game.manual !== save.manual) game.setManual(save.manual); if (game.phase === 'dice') { game.dice = makeDice(); on.dice(); } else game.phase === 'card' ? openCards() : game.phase === 'down' ? fall() : game.phase === 'finale' ? startFinale(game.continues) : game.phase === 'clear' ? playGap() : show('pause'); } else show('title');
  requestAnimationFrame(frame);
}
const hot = self.claude?.hot;
hot?.ready ? hot.ready(boot) : boot(hot?.data);
