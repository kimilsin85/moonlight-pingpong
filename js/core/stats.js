// 조합 분석: 누가 얼마나 피해를 줬는지, 어떤 조합이 가장 강했는지
import { slots, level, has } from './cards.js';

const SPAN = 5, WINDOW = 4; // 5초씩 모아 20초 동안의 최고 화력을 구한다.

// 진화한 뒤에는 두 능력의 피해를 진화 이름으로 모은다.
export const nameKey = (g, id) => g.d.evolutions.find(e => has(g, e.id) && e.need.includes(id))?.id || id;

export function record(g, src, real, killed) {
  if (typeof src === 'object') { // 한 번의 피해를 여러 능력이 나눠 냈을 때: { 능력: 몫 }
    const all = Object.entries(src).filter(v => v[1] > 0), sum = all.reduce((a, v) => a + v[1], 0);
    all.forEach(([id, part], i) => record(g, id, real * part / sum, killed && !i));
    return;
  }
  const k = nameKey(g, src), d = (g.dealt[k] ||= { sum: 0, kills: 0, from: g.since[k] ?? (g.d.abilities.some(a => a.id === k) ? g.time2 : 0) });
  d.sum += real;
  if (killed) d.kills++;
  const i = Math.floor(g.time2 / SPAN);
  g.power5[i] = (g.power5[i] || 0) + real;
}

export function analyze(g) {
  const total = Object.values(g.dealt).reduce((a, d) => a + d.sum, 0) || 1;
  const rows = Object.entries(g.dealt).map(([id, d]) => ({ id, sum: Math.round(d.sum), kills: d.kills, share: d.sum / total, dps: d.sum / Math.max(20, g.time2 - d.from) })).sort((a, b) => b.sum - a.sum);
  let peak = 0;
  const p = Array.from(g.power5, v => v || 0);
  for (let i = 0; i < p.length; i++) peak = Math.max(peak, p.slice(i, i + WINDOW).reduce((a, b) => a + b, 0) / (SPAN * WINDOW));
  return { rows, total: Math.round(total), peak: Math.round(peak) };
}

// 진화에 가장 가까운 조합
export function nextEvolution(g) {
  const list = g.d.evolutions.filter(e => !has(g, e.id)).map(e => ({ id: e.id, name: e.name, need: e.need.map(n => ({ id: n, lv: level(g, n) })) })).map(e => ({ ...e, sum: e.need.reduce((a, n) => a + n.lv, 0) }));
  list.sort((a, b) => b.sum - a.sum);
  return list[0]?.sum ? list[0] : null;
}

// 조합별 최고 화력 기록. 같은 조합은 가장 강했던 판만 남긴다.
export function keepBest(list, g, max = 5) {
  const build = slots(g), key = build.map(v => v.id).sort().join('+');
  if (!build.length) return list;
  const mine = { key, build, uniq: [...g.uniq], peak: analyze(g).peak, wave: g.wave, won: g.won }, old = list.find(v => v.key === key);
  if (old && old.peak >= mine.peak) return list;
  return [...list.filter(v => v.key !== key), mine].sort((a, b) => b.peak - a.peak).slice(0, max);
}
