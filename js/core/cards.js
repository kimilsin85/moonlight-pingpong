// 능력 카드: 무엇을 보여 주고, 고르면 무엇이 바뀌는지
export const has = (g, id) => g.evolved.includes(id);
export const level = (g, id) => g.owned[id] || 0;
export const synergy = (g, id) => g.d.synergies.find(s => s.id === id).need.every(n => level(g, n) > 0);
const merged = (g, id) => g.d.evolutions.some(e => has(g, e.id) && e.need.includes(id));
export const kinds = g => Object.keys(g.owned).filter(id => !merged(g, id)).length + g.evolved.length;
// 화면 아래에 보여 줄 능력 목록. 진화한 두 능력은 한 칸이 된다.
export const slots = g => [...g.evolved.map(id => ({ id, lv: 0 })), ...Object.keys(g.owned).filter(id => !merged(g, id)).map(id => ({ id, lv: g.owned[id] }))];

const canGrow = (g, a) => level(g, a.id) < a.v.length && !merged(g, a.id);
// 능력 강화에서 다시 뽑으면 다른 능력이 나올 수 있는지: 올릴 수 있는 능력이 4종 이상일 때
export const canReroll = g => g.phase === 'card' && g.rerolls > 0 && (!g.cards.up || g.d.abilities.filter(a => level(g, a.id) && canGrow(g, a)).length > 3);

export function makeCards(g, onlyOwned = false) {
  const { abilities, evolutions, synergies } = g.d, full = kinds(g) >= g.c.maxKinds, cards = [];
  if (!onlyOwned) for (const e of evolutions) if (!has(g, e.id) && e.need.every(n => level(g, n) >= 3)) cards.push({ type: 'evolve', id: e.id, name: e.name, text: e.text, need: e.need });
  const pool = abilities.filter(a => canGrow(g, a) && (level(g, a.id) || (!full && !onlyOwned)));
  while (cards.length < 3 && pool.length) {
    const w = pool.map(a => (level(g, a.id) ? g.c.ownedWeight : evolutions.some(e => e.need.includes(a.id) && e.need.some(n => level(g, n))) ? g.c.partnerWeight : 1)); // 가진 능력과 진화의 짝이 되는 능력을 더 자주
    let r = g.rng.next() * w.reduce((a, b) => a + b, 0), i = 0;
    while (i < pool.length - 1 && (r -= w[i]) > 0) i++;
    const [a] = pool.splice(i, 1), lv = level(g, a.id);
    const s = synergies.find(v => v.need.includes(a.id) && !lv && v.need.every(n => n === a.id || level(g, n) > 0));
    const e = lv === 2 && evolutions.find(v => v.need.includes(a.id));
    cards.push({
      type: 'ability', id: a.id, name: a.name, lv, text: a.text.replace('{v}', a.v[lv]),
      note: s ? `시너지 ${s.name}: ${s.text}` : e ? `${abilities.find(v => v.id === e.need.find(n => n !== a.id)).name} 3레벨과 합치면 ${e.name}(으)로 진화` : '',
    });
  }
  if (!onlyOwned || cards.length) for (const x of [{ type: 'extra', id: 'ball', name: '공 +1', text: '공이 1개 늘어납니다.' }, { type: 'extra', id: 'heal', name: '체력 회복', text: '체력을 1 회복합니다.' }]) if (cards.length < 3) cards.push(x);
  return cards;
}

export function applyCard(g, card) {
  if (card.type !== 'extra') g.since[card.id] ??= g.time2; // 초당 피해를 잴 기준 시각
  if (card.type === 'evolve') g.evolved.push(card.id);
  else if (card.type === 'extra') card.id === 'ball' ? g.addBalls(1) : g.heal();
  else { g.owned[card.id] = level(g, card.id) + 1; if (card.id === 'balls') g.addBalls(2); if (card.id === 'guard') { g.guard = Math.min(g.value('guard'), g.guard + 1); g.heal(); } }
}
