// 배경음악. 파일 없이 직접 작곡한 가락을 실시간으로 연주한다.
// 같은 가락이 시작 화면(오르골), 전투(단조), 엔딩(장조)에 되풀이되어 이야기를 잇는다.
import { audio } from './sound.js';

const MINOR = [[45, [57, 60, 64]], [41, [57, 60, 65]], [48, [55, 60, 64]], [43, [55, 59, 62]], [38, [57, 62, 65]], [45, [57, 60, 64]], [40, [56, 59, 64]], [45, [57, 60, 64]]];
const MAJOR = [[48, [60, 64, 67]], [43, [59, 62, 67]], [45, [60, 64, 69]], [41, [60, 65, 69]], [48, [60, 64, 67]], [41, [60, 65, 69]], [43, [59, 62, 67]], [48, [60, 64, 67]]];
const DARK = [[38, [62, 65, 69]], [34, [62, 65, 70]], [43, [62, 67, 70]], [45, [61, 64, 69]]];
const SONG = [76, 0, 0, 72, 74, 0, 69, 0, 72, 0, 0, 69, 67, 0, 65, 0, 67, 0, 72, 0, 76, 0, 74, 72, 74, 0, 0, 0, 71, 0, 0, 0, 77, 0, 0, 74, 76, 0, 74, 0, 72, 0, 69, 0, 76, 0, 0, 0, 71, 0, 68, 0, 71, 0, 74, 0, 69, 0, 0, 0, 0, 0, 0, 0];
const HOME = [76, 0, 0, 72, 74, 0, 67, 0, 71, 0, 0, 67, 74, 0, 71, 0, 72, 0, 76, 0, 79, 0, 76, 72, 77, 0, 0, 0, 76, 0, 72, 0, 79, 0, 0, 76, 77, 0, 74, 0, 72, 0, 69, 0, 77, 0, 0, 0, 74, 0, 71, 0, 74, 0, 79, 0, 76, 0, 0, 0, 72, 0, 0, 0];
const FIGHT = [74, 0, 77, 0, 76, 74, 0, 73, 74, 0, 70, 0, 0, 70, 72, 74, 70, 0, 74, 0, 72, 70, 0, 67, 69, 0, 73, 0, 76, 0, 0, 0];
const up = (list, k) => list.map(v => (Array.isArray(v) ? [v[0] + k, v[1].map(n => n + k)] : v && v + k));
const SCENES = {
  title: { beat: 72, chords: MINOR, tune: SONG, box: 1, pad: .6 },
  battle: { beat: 104, chords: MINOR, tune: SONG, box: .7, pad: .7, drive: 1 },
  boss: { beat: 138, chords: DARK, tune: FIGHT, lead: 1, pad: .8, drive: 1, fierce: 1 },
  // 2장은 잔물결 같은 분산 화음, 3장은 낮고 빠르게. 가락은 1장과 같다.
  battle2: { beat: 96, chords: up(MINOR, 3), tune: up(SONG, 3), box: .9, pad: .9, arp: 1, drive: 1 },
  battle3: { beat: 114, chords: up(MINOR, -2), tune: up(SONG, -2), box: .6, lead: .5, pad: .9, drive: 1 },
  boss2: { beat: 128, chords: up(DARK, 3), tune: up(FIGHT, 3), lead: 1, pad: .8, arp: 1, drive: 1, fierce: 1 },
  boss3: { beat: 152, chords: up(DARK, -2), tune: up(FIGHT, -2), lead: 1.1, pad: 1, drive: 1, fierce: 1 },
  finale: { beat: 60, chords: [MAJOR[3], MAJOR[6]], tune: [], box: .8, pad: 1, arp: 1 },
  ending: { beat: 80, chords: MAJOR, tune: HOME, box: 1, lead: .6, pad: 1, arp: 1 },
};
const hz = n => 440 * 2 ** ((n - 69) / 12);

export const music = { on: true, scene: null, heat: 0 }; // heat 0~1: 전투가 뜨거울수록 악기가 더해진다.
let bus, soft, echo, next = 0, step = 0, noise;

export function wire(ac, dest) {
  bus = ac.createGain(); soft = ac.createBiquadFilter(); echo = ac.createDelay(1);
  const wet = ac.createGain(), back = ac.createGain();
  bus.gain.value = 0; soft.type = 'lowpass'; soft.frequency.value = 9000; echo.delayTime.value = .31; wet.gain.value = .3; back.gain.value = .35;
  bus.connect(soft).connect(dest); echo.connect(wet).connect(soft); echo.connect(back).connect(echo);
  noise = ac.createBuffer(1, ac.sampleRate * .2, ac.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return bus;
}

function voice(ac, f, t, len, type, vol, { attack = .005, wet = 0, cut = 0, to = bus } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0006, t + len);
  if (cut) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; o.connect(l).connect(g); } else o.connect(g);
  g.connect(to); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(echo); }
  o.start(t); o.stop(t + len + .05);
}
const box = (ac, n, t, v) => { voice(ac, hz(n), t, 1.3, 'sine', .16 * v, { wet: .6 }); voice(ac, hz(n + 12), t, .5, 'triangle', .035 * v, { wet: .4 }); voice(ac, hz(n) * 3.01, t, .12, 'sine', .03 * v); }; // 오르골
const lead = (ac, n, t, len, v) => { voice(ac, hz(n), t, len, 'sawtooth', .05 * v, { attack: .02, wet: .4, cut: 2200 }); voice(ac, hz(n) * 1.006, t, len, 'sawtooth', .04 * v, { attack: .02, cut: 1800 }); };
function drum(ac, t, kind, v) {
  if (kind === 'kick') { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); g.gain.setValueAtTime(.42 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g).connect(bus); o.start(t); o.stop(t + .22); return; }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), len = kind === 'hat' ? .04 : .13;
  s.buffer = noise; f.type = 'highpass'; f.frequency.value = kind === 'hat' ? 7000 : 1800;
  g.gain.setValueAtTime((kind === 'hat' ? .05 : .13) * v, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
  s.connect(f).connect(g).connect(bus); s.start(t); s.stop(t + len + .02);
}

// 8분음표 하나를 t에 연주한다. 테스트에서도 그대로 쓴다.
export function playStep(ac, sc, i, t, heat) {
  const d = 30 / sc.beat, bar = Math.floor(i / 8), k = i % 8, [root, chord] = sc.chords[bar % sc.chords.length], n = sc.tune.length ? sc.tune[i % sc.tune.length] : 0;
  if (k === 0) for (const c of chord) voice(ac, hz(c), t, d * 8.6, 'triangle', .045 * sc.pad, { attack: d * 1.6, cut: 1300 });
  if (n && sc.box) box(ac, n, t, sc.box);
  if (n && sc.lead) lead(ac, n - (sc.fierce ? 0 : 12), t, d * 1.8, sc.lead * (sc.fierce ? 1.1 : 1));
  if (sc.arp) box(ac, chord[[0, 1, 2, 1][k % 4]] + 12, t, .3);
  if (!sc.drive) { if (k === 0) voice(ac, hz(root), t, d * 7, 'sine', .12 * sc.pad, { attack: .05 }); return; }
  const h = sc.fierce ? 1 : heat;
  if (h > .12 && (sc.fierce || k % 2 === 0 || h > .6)) voice(ac, hz(root + (k % 4 === 3 ? 12 : 0)), t, d * .95, 'triangle', .17, { cut: 700 });
  if (h > .3) { if (k % 4 === 0 || (h > .8 && k === 3)) drum(ac, t, 'kick', .8); if (k % 2 || h > .7) drum(ac, t, 'hat', 1); }
  if (h > .5 && k === 4) drum(ac, t, 'snare', 1);
  if (h > .55 && !sc.fierce) voice(ac, hz(chord[(k * 2 + bar) % 3] + 12), t, d * .7, 'square', .018 + .014 * h, { wet: .3, cut: 2600 });
  if (h > .8 && n && !sc.fierce) lead(ac, n - 12, t, d * 1.6, .8);
}

export function play(scene) { if (music.scene !== scene) { music.scene = scene; step = 0; next = 0; } }
// 카드나 일시정지 화면에서는 음악이 문 너머에서 들리듯 멀어진다.
export function muffle(on) { const a = audio(); if (a && soft) soft.frequency.setTargetAtTime(on ? 650 : 9000, a.currentTime, .12); }

setInterval(() => {
  const ac = audio();
  if (!ac || ac.state !== 'running') return;
  if (!bus) wire(ac, ac.destination);
  const sc = SCENES[music.scene];
  bus.gain.setTargetAtTime(music.on && sc ? .85 : 0, ac.currentTime, .25);
  if (!sc || !music.on) { next = 0; return; }
  if (next < ac.currentTime) next = ac.currentTime + .08;
  while (next < ac.currentTime + .3) { playStep(ac, sc, step++, next, music.heat); next += 30 / sc.beat; }
}, 70);
export const scenes = SCENES;
