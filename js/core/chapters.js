// 장(스테이지): 묘지 → 거울 호수 → 달의 뒷면. 웨이브 번호는 장을 넘어 이어지고, 화면에는 "2-3"처럼 보여 준다.
export const chapterAt = (d, wave) => Math.max(0, d.chapters.list.findLastIndex(v => wave >= v.first));

// 장마다 다른 보스 수치를 기본 보스(boss.json) 위에 덮어쓴다.
const memo = new WeakMap();
export function bossAt(d, i) {
  if (!memo.has(d)) memo.set(d, []);
  const all = memo.get(d), v = d.chapters.list[i];
  return (all[i] ||= { ...d.boss, ...v.boss, wave: v.first + v.waves });
}

export function placeOf(d, wave) {
  const i = chapterAt(d, wave), v = d.chapters.list[i], n = wave - v.first + 1;
  return `${i + 1}-${n > v.waves ? '보스' : n}`;
}

// 장 안에서 몇 번째 웨이브인지(0부터). 장마다 능력을 새로 키우므로 적과 능력의 세기도 여기에 맞춘다.
export const stepOf = (d, wave) => wave - d.chapters.list[chapterAt(d, wave)].first;

// 장마다 같은 곡선으로 단단해지고, 뒤 장일수록 rate배 높다.
export function monsterHp(c, d, wave) {
  const n = stepOf(d, wave);
  return Math.round((c.monsterHp + c.monsterHpGrow * n + c.monsterHpCurve * n * n) * (d.chapters.list[chapterAt(d, wave)].rate || 1));
}
