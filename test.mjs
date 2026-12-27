import { createRequire } from 'node:module';
import assert from 'node:assert';
const BA = createRequire(import.meta.url)('./game/engine.js');

// determinism: same seed+bots -> identical log & hash
const d1 = BA.playDuel('Taktik', 'Sprint', 42);
const d2 = BA.playDuel('Taktik', 'Sprint', 42);
assert.equal(JSON.stringify(d1), JSON.stringify(d2));
assert.match(d1.hash, /^[0-9a-f]{8}$/);
// shape: 30 orders, sizes 1..5, ceilings 8..28, two legs
assert.equal(d1.orders.length, 30);
for (const o of d1.orders) { assert.ok(o.size >= 1 && o.size <= 5); assert.ok(o.ceiling >= 8 && o.ceiling <= 28); }
assert.equal(d1.legs.length, 2);
assert.deepEqual(d1.legs[0].seatBots, ['Taktik', 'Sprint']);
assert.deepEqual(d1.legs[1].seatBots, ['Sprint', 'Taktik']);
// every record: valid bids, capacity/score arithmetic, winner rule
for (const leg of d1.legs) {
  let cap = [24, 24], score = [0, 0];
  for (const r of leg.records) {
    r.bids.forEach((b, s) => { if (b !== null) assert.ok(b > 3 * r.size && b <= r.ceiling && cap[s] >= r.size); });
    if (r.winner >= 0) {
      assert.equal(r.profit, r.bids[r.winner] - 3 * r.size);
      cap[r.winner] -= r.size; score[r.winner] += r.profit;
      const other = r.bids[1 - r.winner];
      assert.ok(other === null || r.bids[r.winner] <= other);
    } else assert.deepEqual(r.bids, [null, null]);
    assert.deepEqual(r.capacityAfter, cap);
    assert.deepEqual(r.scoreAfter, score);
  }
  assert.deepEqual(leg.score, score);
}
assert.equal(d1.totalA, d1.legs[0].score[0] + d1.legs[1].score[1]);
assert.equal(d1.totalB, d1.legs[0].score[1] + d1.legs[1].score[0]);
// all built-in bots play a full duel without crashing; Zufall-fix deterministic
for (const n of Object.keys(BA.BOTS)) {
  const d = BA.playDuel(n, 'Zufall-fix', 7);
  assert.equal(d.legs[0].records.length, 30);
}
assert.equal(BA.playDuel('Zufall-fix', 'Marge', 9).hash, BA.playDuel('Zufall-fix', 'Marge', 9).hash);
assert.notEqual(BA.playDuel('Taktik', 'Sprint', 1).hash, BA.playDuel('Taktik', 'Sprint', 2).hash);
// leaderboard: 4 bots, each 6 duels, pts consistent
const lb = BA.leaderboard(20261227);
assert.equal(lb.rows.length, 4);
for (const r of lb.rows) { assert.equal(r.duels, 6); assert.equal(r.w + r.d + r.l, 6); assert.equal(r.pts, 3 * r.w + r.d); }
// version comparison runs and reports changed orders
const c = BA.compareVersions('Taktik v1', 'Taktik v2');
assert.equal(c.runs.length, 9);
assert.equal(c.diff, c.totalY - c.totalX);
console.log('all BotArena tests passed');
console.log('sample duel Taktik vs Sprint seed42:', d1.totalA, ':', d1.totalB, 'hash', d1.hash);
console.log('leaderboard:', lb.rows.map(r => `${r.name} ${r.pts}pts avg${r.avg}`).join(' | '));
console.log('compare v1->v2 diff:', c.diff, 'changed orders:', c.changed.length);
