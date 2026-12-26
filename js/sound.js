// 파일 없이 만드는 효과음. 첫 터치에서 unlock()을 불러야 소리가 난다.
let ac, out, lastCrit = 0, last = 0, lastBreak = 0, lastPop = 0;
export const sound = { on: true };
export const audio = () => ac; // 음악이 같은 오디오 장치를 쓴다.
export const sleep = off => { if (ac) (off ? ac.suspend() : ac.resume())?.catch?.(() => {}); };
export function unlock() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination); }
    if (ac.state !== 'running') ac.resume()?.catch?.(() => {});
  } catch { ac = null; }
}
function tone(f, f2, len, type, vol, at = 0) {
  if (!ac || !sound.on || ac.state !== 'running') return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f2, t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + len);
}
const SCALE = [0, 2, 4, 7, 9];
const note = n => 330 * 2 ** ((SCALE[n % 5] + 12 * Math.floor(n / 5)) / 12);
export const sfx = {
  hit(n) { // 연속으로 맞힐수록 음이 높아진다.
    const now = performance.now();
    if (now - last < 28) return;
    last = now;
    const f = note(Math.min(14, n));
    tone(f, f * .97, .09, 'triangle', .3);
  },
  break() { if (performance.now() - lastBreak < 45) return; lastBreak = performance.now(); tone(240, 60, .13, 'square', .16); tone(1500, 500, .06, 'sawtooth', .05); },
  combo() { [0, 1, 2].forEach(i => tone(note(8 + i * 2), note(8 + i * 2), .12, 'triangle', .25, i * .06)); },
  shoot() { tone(420, 560, .035, 'sine', .05); },
  wave() { tone(440, 440, .1, 'triangle', .25); tone(660, 660, .16, 'triangle', .25, .1); },
  catch() { tone(880, 1320, .09, 'sine', .22); },
  gem(n) { tone(note(6 + n % 6), note(6 + n % 6) * 1.5, .06, 'sine', .16); },
  bolt() { tone(1800, 200, .08, 'sawtooth', .07); },
  blast() { tone(130, 40, .18, 'square', .12); },
  level() { [0, 2, 4, 7].forEach((k, i) => tone(note(5 + k), note(5 + k), .14, 'triangle', .26, i * .07)); },
  evolve() { [0, 3, 5, 8, 10].forEach((k, i) => tone(note(4 + k), note(4 + k) * 1.02, .22, 'triangle', .28, i * .08)); },
  open(n) { tone(note(4 + n * 2), note(5 + n * 2), .18, 'triangle', .3); },
  smash() { tone(180, 900, .12, 'square', .2); tone(1200, 1900, .16, 'triangle', .22, .03); },
  roar() { tone(90, 38, .9, 'sawtooth', .4); tone(64, 30, 1.1, 'square', .25, .08); },
  launch() { tone(700, 180, .16, 'sawtooth', .07); },
  shot() { tone(300, 90, .2, 'sawtooth', .18); },
  win() { [0, 2, 4, 5, 7, 9].forEach((k, i) => tone(note(4 + k), note(4 + k), .3, 'triangle', .3, i * .12)); },
  soul() { tone(note(9 + Math.floor(Math.random() * 4)), note(12), .35, 'sine', .05); },
  charge() { [0, 1, 2, 3, 4, 5, 6].forEach(i => tone(note(2 + i), note(3 + i), .4, 'sine', .12, i * .2)); },
  light() { tone(300, 1800, .8, 'sine', .3); tone(150, 900, .8, 'triangle', .25); },
  launch() { tone(260, 900, .22, 'sawtooth', .07); tone(900, 300, .12, 'square', .04, .03); },
  slash() { tone(1900, 500, .16, 'triangle', .12); },
  pop() { const n = performance.now(); if (n - lastPop < 55) return; lastPop = n; tone(210 + Math.random() * 90, 50, .16, 'square', .12); tone(1300, 300, .06, 'sawtooth', .05); },
  swarm() { [0, 1, 2, 3].forEach(i => tone(1500 + i * 180, 1100, .07, 'square', .05, i * .06)); },
  crit() { const n = performance.now(); if (n - lastCrit < 70) return; lastCrit = n; tone(1500, 700, .09, 'square', .08); tone(520, 1040, .07, 'triangle', .16); },
  clang() { const n = performance.now(); if (n - lastCrit < 90) return; lastCrit = n; tone(1900, 1500, .1, 'square', .06); tone(2600, 2300, .14, 'triangle', .07); },
  mend() { [0, 1, 2].forEach(i => tone(note(7 + i), note(8 + i), .14, 'sine', .1, i * .06)); },
  frost() { [0, 1, 2, 3].forEach(i => tone(note(13 - i), note(12 - i), .16, 'sine', .11, i * .04)); },
  guard() { tone(1400, 500, .22, 'triangle', .28); tone(2400, 1200, .14, 'square', .08, .02); },
  charge2(n) { tone(note(3 + n), note(4 + n), .1, 'sine', .16); },
  ready() { [0, 2, 4].forEach((k, i) => tone(note(12 + k), note(12 + k), .16, 'triangle', .18, i * .05)); },
  hold() { tone(120, 520, .5, 'sine', .22); tone(60, 90, .5, 'triangle', .2); },
  surge() { tone(180, 1500, .16, 'sawtooth', .13); tone(90, 700, .16, 'triangle', .22); },
  laser(full, len) { tone(1900, 240, len, 'sawtooth', .15); tone(full ? 62 : 90, full ? 44 : 60, len + .15, 'square', .3); tone(930, 460, len, 'square', .08); tone(150, 32, .35, 'triangle', .45); if (full) { [0, 4, 7].forEach(k => tone(note(8 + k), note(6 + k), len, 'triangle', .13, .03)); tone(48, 26, len + .4, 'triangle', .45, .05); } },
  knock(n) { const t = performance.now(); if (t - lastCrit < 45) return; lastCrit = t; tone(note(6 + n * 2), note(5 + n * 2) * .7, .1, 'square', .13); tone(190, 70, .1, 'triangle', .3); },
  splash() { tone(520, 90, .22, 'sine', .22); tone(1500, 500, .12, 'triangle', .07, .02); },
  blink() { tone(1300, 300, .12, 'sine', .14); tone(300, 1500, .1, 'triangle', .08, .05); },
  hop() { tone(260, 620, .09, 'sine', .14); },
  quake() { tone(110, 34, .3, 'square', .16); },
  gold() { [0, 2, 4, 2, 4, 6].forEach((k, i) => tone(note(8 + k), note(8 + k), .09, 'square', .1, i * .07)); },
  tock() { tone(700 + Math.random() * 300, 300, .03, 'square', .08); },
  hurt() { tone(150, 45, .35, 'sawtooth', .35); },
  over() { [392, 311, 233].forEach((f, i) => tone(f, f * .96, .25, 'triangle', .3, i * .18)); },
};
