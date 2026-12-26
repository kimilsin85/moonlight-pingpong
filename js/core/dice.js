// 보너스 판 "운명의 주사위": 3개를 굴려 같은 눈이 2개면 아이템, 3개면 초유니크. 눈의 숫자가 보상 종류를 정한다.
export const makeDice = (gold = false) => ({ gold, state: 'ready', faces: null, kind: '', n: 0, reward: null, pick: [], again: false }); // gold: 황금 몬스터가 준 판 / state: ready, rolled / pick: 다시 굴릴 주사위 / again: 이미 다시 굴림

export function judge(faces) {
  const n = faces.find((v, i) => faces.indexOf(v) !== i) || 0, same = faces.filter(v => v === n).length;
  return { n, kind: same === 3 ? 'triple' : same === 2 ? 'pair' : 'none' };
}

export function rollDice(g) {
  const s = g.dice;
  if (s?.state !== 'ready') return null;
  s.faces = [0, 0, 0].map(() => g.rng.int(1, 6));
  s.state = 'rolled';
  return settle(g);
}

// 한 번 더 굴리기: 다시 뽑기 1회를 써서 고른 주사위만 다시 굴린다. 한 판에 한 번.
export const canAgain = g => g.dice?.state === 'rolled' && !g.dice.again && g.dice.kind !== 'triple' && g.rerolls > 0;
export function rollAgain(g) {
  const s = g.dice;
  if (!canAgain(g) || !s.pick.length) return null;
  g.rerolls--;
  s.again = true;
  s.last = [...s.pick]; // 방금 굴린 주사위
  // 다시 굴릴 때는 운이 따른다: luck(20%) 확률로 남겨 둔 눈이 그대로 나와, 같은 눈이 될 확률이 1/6에서 1/3이 된다.
  const keep = s.faces.filter((_, i) => !s.pick.includes(i));
  for (const i of s.pick) s.faces[i] = keep.length && g.rng.next() < g.d.dice.luck ? keep[g.rng.int(0, keep.length - 1)] : g.rng.int(1, 6);
  return settle(g);
}
// 남겨 둔 주사위와 모두 같은 눈이 될 확률
export function tripleOdds(s, luck) {
  const keep = s.faces.filter((_, i) => !s.pick.includes(i));
  return new Set(keep).size > 1 || !s.pick.length ? 0 : keep.length ? (luck + (1 - luck) / 6) ** s.pick.length : 1 / 36;
}

function settle(g) {
  const s = g.dice;
  Object.assign(s, judge(s.faces));
  s.pick = s.again || s.kind === 'triple' ? [] : s.kind === 'pair' ? [s.faces.findIndex(v => v !== s.n)] : [1, 2]; // 기본 선택은 가장 유리한 쪽
  if (s.kind === 'triple') { // 이미 가진 초유니크면 없는 것 중에서 하나를 준다.
    const all = g.d.dice.triple, left = all.filter(v => !g.uniq.includes(v.id));
    s.reward = left.find(v => v.id === all[s.n - 1].id) || left[g.rng.int(0, Math.max(0, left.length - 1))] || g.d.dice.pair[0];
  } else s.reward = s.kind === 'pair' ? g.d.dice.pair[s.n - 1] : g.d.dice.none;
  return s;
}

export function takeDice(g) {
  const s = g.dice;
  if (s?.state !== 'rolled') return null;
  const c = g.c, id = s.reward.id;
  if (id === 'ball1') g.addBalls(1);
  if (id === 'balls') g.addBalls(3);
  if (id === 'heal') g.hp < c.playerHp ? g.heal() : g.addBalls(3);
  if (id === 'up') g.todo.unshift('up');
  if (id === 'magnet') g.magnet *= 1.6;
  if (id === 'reroll') g.rerolls += 2;
  if (id === 'gold') { const b = g.balls.find(v => !v.small && !v.temp); g.balls.some(v => v.gold) || !b ? g.addBalls(3) : (b.gold = true); }
  if (g.d.dice.triple.some(v => v.id === id)) {
    g.uniq.push(id);
    if (id === 'twin') g.addBalls(g.balls.filter(v => !v.small && !v.temp).length);
  }
  g.dice = null;
  g.phase = 'play';
  g.openNext();
  return s.reward;
}
