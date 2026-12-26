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

// 1장은 정해진 곡선을, 2장부터는 첫 웨이브와 마지막 웨이브 사이를 일정한 비율로 오른다.
export function monsterHp(c, d, wave) {
  const v = d.chapters.list[chapterAt(d, wave)], n = wave - 1;
  if (!v.hp) return c.monsterHp + c.monsterHpGrow * n + c.monsterHpCurve * n * n;
  return Math.round(v.hp[0] * (v.hp[1] / v.hp[0]) ** ((wave - v.first) / (v.waves - 1)));
}
