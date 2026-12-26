// 저장이 막힌 브라우저에서도 게임은 계속된다. bestLive는 실시간 규칙의 최고 점수다(턴제 기록과 섞지 않는다).
const KEY = 'brick-roguelike-v1';
export function loadSave() {
  const d = { bestLive: 0, sound: true, manual: false, music: true, intro: false, builds: [], surged: false, warned: false, run: null };
  try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return d; }
}
export function writeSave(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* 저장 불가 */ } }
