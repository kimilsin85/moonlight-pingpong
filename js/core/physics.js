// 원(공)과 사각형(몬스터) 충돌. 화면 코드와 무관하다.
const MAX_STEP = 5; // 한 번에 5픽셀 이하로 움직여 몬스터를 뚫지 못하게 한다.
export const floorY = c => (c.rows + 1) * c.cell - c.ballRadius;
export const lineY = c => c.rows * c.cell;

// 공 하나를 dist만큼 움직인다. 바닥에 닿거나 stop(b)이 참이면 그 이유를 돌려준다.
export function moveBall(b, dist, mobs, c, onHit, stop, onWall) {
  const n = Math.max(1, Math.ceil(dist / MAX_STEP)), d = dist / n, w = c.cols * c.cell, r = b.r || c.ballRadius;
  for (let i = 0; i < n; i++) {
    b.x += b.vx * d;
    b.y += b.vy * d;
    let hit = hitMob(b, mobs, c, onHit);
    if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx); hit = true; }
    else if (b.x > w - r) { b.x = w - r; b.vx = -Math.abs(b.vx); hit = true; }
    if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy); hit = true; }
    if (onWall && (b.x === r || b.x === w - r || b.y === r)) onWall(b);
    if (hit) keepSteep(b, c);
    if (b.y >= floorY(c)) { b.y = floorY(c); if (b.vy > 0) return 'floor'; }
    if (stop?.(b)) return 'stop';
  }
  return null;
}

const near = (b, m, c) => Math.abs(b.x - m.x) < (m.hw || c.monsterHalf) + (b.r || c.ballRadius) && (Math.abs(b.y - m.y) < (m.hh || c.monsterHalf) + (b.r || c.ballRadius) || (m.roof && b.y < m.y)); // roof: 천장과의 틈이 좁아 막힌 보스

// 겹친 몬스터 중 가장 가까운 하나와 부딪힌다. 나란히 선 몬스터의 이음새에서 튀는 오류를 막는다.
function hitMob(b, mobs, c, onHit) {
  const r = b.r || c.ballRadius;
  let best = null, bd = r * r, px, py;
  for (const m of mobs) {
    if (m.hp <= 0 || m.hide > 0 || !near(b, m, c)) continue;
    const w = m.hw || c.monsterHalf, h = m.hh || c.monsterHalf;
    const qx = Math.max(m.x - w, Math.min(b.x, m.x + w)), qy = Math.max(m.roof ? -99 : m.y - h, Math.min(b.y, m.y + h));
    const q = (b.x - qx) ** 2 + (b.y - qy) ** 2;
    if (b.in?.includes(m.id)) continue; // 지금 뚫고 지나가는 중인 몬스터
    if (q < bd) { bd = q; best = m; px = qx; py = qy; }
  }
  if (b.in?.length) b.in = b.in.filter(id => mobs.some(m => m.id === id && m.hp > 0 && near(b, m, c)));
  if (!best) return false;
  if (b.pierce > 0 && onHit) { // 관통: 튕기지 않고 피해만 준다.
    b.pierce--;
    b.thru = (b.thru || 0) + 1;
    (b.in ||= []).push(best.id);
    onHit(best);
    return false;
  }
  let nx = b.x - px, ny = b.y - py;
  const d = Math.hypot(nx, ny);
  if (d < 1e-6) { // 중심이 안에 들어간 드문 경우: 가장 가까운 면으로 밀어낸다.
    const w = best.hw || c.monsterHalf, h = best.hh || c.monsterHalf, l = b.x - best.x + w, t = b.y - best.y + h, m = Math.min(l, 2 * w - l, t, 2 * h - t);
    nx = m === l ? -1 : m === 2 * w - l ? 1 : 0;
    ny = nx ? 0 : m === t ? -1 : 1;
    b.x += nx * (m + r); b.y += ny * (m + r);
  } else {
    nx /= d; ny /= d;
    b.x += nx * (r - d); b.y += ny * (r - d);
  }
  const dot = b.vx * nx + b.vy * ny;
  if (dot >= 0) return false;
  b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny;
  onHit?.(best);
  return true;
}

// 거의 수평으로 끝없이 오가는 것을 막는다.
function keepSteep(b, c) {
  const m = Math.sin(c.minBounceDeg * Math.PI / 180);
  if (Math.abs(b.vy) >= m) return;
  b.vy = b.vy < 0 ? -m : m;
  b.vx = Math.sign(b.vx || 1) * Math.sqrt(1 - m * m);
}

// 조준선: 첫 충돌 지점까지, 그다음 반사 방향으로 조금 더.
export function traceAim(x, y, angle, mobs, c, tail = 60) {
  const b = { x, y, vx: Math.cos(angle), vy: -Math.sin(angle) }, pts = [[x, y]];
  for (let k = 0; k < 300; k++) {
    const vx = b.vx, vy = b.vy, end = moveBall(b, 5, mobs, c);
    if (end || b.vx !== vx || b.vy !== vy) {
      pts.push([b.x, b.y]);
      if (!end) pts.push([b.x + b.vx * tail, b.y + b.vy * tail]);
      break;
    }
  }
  return pts;
}
