// BotArena engine: deterministic sealed-bid delivery duels.
// Works in browser (window.BotArena) and Node (module.exports).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BotArena = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // mulberry32 seeded PRNG
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) { // FNV-1a 32-bit, hex 8
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8);
  }
  const ORDERS = 30, START_CAP = 24, COST_PER_UNIT = 3;

  function makeOrders(seed) {
    const r = rng(seed);
    const orders = [];
    for (let i = 0; i < ORDERS; i++) {
      const size = 1 + Math.floor(r() * 5);            // 1..5
      const ceiling = 8 + Math.floor(r() * 21);        // 8..28
      orders.push({ index: i, size, ceiling });
    }
    return orders;
  }

  // Bot interface: bot(state) -> integer bid or null (pass).
  // state: {order:{index,size,ceiling}, myCapacity, oppCapacity, myScore,
  //         oppScore, ordersLeft, seat, seed, history:[past order records]}
  const BOTS = {
    Sprint: {
      desc: 'Bids just above cost to win volume.',
      bid(s) {
        const cost = COST_PER_UNIT * s.order.size;
        if (s.myCapacity < s.order.size) return null;
        const b = cost + 1;
        return b <= s.order.ceiling ? b : null;
      }
    },
    Marge: {
      desc: 'Bids for margin: near the ceiling, skips thin orders.',
      bid(s) {
        const cost = COST_PER_UNIT * s.order.size;
        if (s.myCapacity < s.order.size) return null;
        const b = Math.floor(s.order.ceiling * 0.85);
        return b > cost + 2 ? b : null;
      }
    },
    Taktik: {
      desc: 'Adapts margin to remaining capacity vs orders left.',
      bid(s) {
        const cost = COST_PER_UNIT * s.order.size;
        if (s.myCapacity < s.order.size) return null;
        const scarcity = s.myCapacity / Math.max(1, s.ordersLeft); // cap per order left
        // scarce capacity -> demand more margin; abundant -> bid keener
        const margin = scarcity < 0.6 ? 6 : scarcity < 1.0 ? 4 : 2;
        // late game with capacity to burn: go keen
        const late = s.ordersLeft <= 5 && s.myCapacity >= s.order.size * 2;
        const b = cost + (late ? 1 : margin);
        return b <= s.order.ceiling ? b : null;
      }
    },
    'Zufall-fix': {
      desc: 'Seeded pseudo-random bids (deterministic per seed+order).',
      bid(s) {
        const cost = COST_PER_UNIT * s.order.size;
        if (s.myCapacity < s.order.size) return null;
        const r = rng((s.seed ^ Math.imul(s.order.index + 1, 2654435761) ^ (s.seat * 40503)) >>> 0);
        if (r() < 0.15) return null;
        const lo = cost + 1, hi = s.order.ceiling;
        if (lo > hi) return null;
        return lo + Math.floor(r() * (hi - lo + 1));
      }
    },
    // Versioned variants for the comparison screen
    'Taktik v1': {
      desc: 'Older Taktik: fixed +3 margin.',
      bid(s) {
        const cost = COST_PER_UNIT * s.order.size;
        if (s.myCapacity < s.order.size) return null;
        const b = cost + 3;
        return b <= s.order.ceiling ? b : null;
      }
    },
    'Taktik v2': {
      desc: 'Newer Taktik: scarcity-aware (same brain as Taktik).',
      bid(s) { return BOTS.Taktik.bid(s); }
    }
  };
  const LEAGUE_BOTS = ['Sprint', 'Marge', 'Taktik', 'Zufall-fix'];

  function validBid(b, order, cap) {
    return Number.isInteger(b) && b > COST_PER_UNIT * order.size &&
      b <= order.ceiling && cap >= order.size;
  }

  // One leg: botA in seat 0 (wins ties), botB in seat 1.
  function playLeg(nameA, nameB, seed, orders) {
    const cap = [START_CAP, START_CAP], score = [0, 0];
    const names = [nameA, nameB], records = [];
    orders.forEach(function (order, i) {
      const bids = [null, null];
      for (let seat = 0; seat < 2; seat++) {
        const state = {
          order, myCapacity: cap[seat], oppCapacity: cap[1 - seat],
          myScore: score[seat], oppScore: score[1 - seat],
          ordersLeft: ORDERS - i, seat, seed, history: records.slice()
        };
        let b = null;
        try { b = BOTS[names[seat]].bid(state); } catch (e) { b = null; }
        bids[seat] = validBid(b, order, cap[seat]) ? b : null;
      }
      let winner = -1, reason;
      if (bids[0] === null && bids[1] === null) reason = 'both passed / no valid bid';
      else if (bids[1] === null) { winner = 0; reason = names[1] + ' passed, ' + names[0] + ' wins unopposed'; }
      else if (bids[0] === null) { winner = 1; reason = names[0] + ' passed, ' + names[1] + ' wins unopposed'; }
      else if (bids[0] < bids[1]) { winner = 0; reason = 'lower bid ' + bids[0] + ' < ' + bids[1]; }
      else if (bids[1] < bids[0]) { winner = 1; reason = 'lower bid ' + bids[1] + ' < ' + bids[0]; }
      else { winner = 0; reason = 'equal bids ' + bids[0] + ', seat priority to ' + names[0]; }
      let profit = 0;
      if (winner >= 0) {
        profit = bids[winner] - COST_PER_UNIT * order.size;
        cap[winner] -= order.size; score[winner] += profit;
      }
      records.push({
        index: i, size: order.size, ceiling: order.ceiling,
        bids: bids.slice(), winner, winnerName: winner >= 0 ? names[winner] : null,
        profit, reason, capacityAfter: cap.slice(), scoreAfter: score.slice()
      });
    });
    return { seatBots: names.slice(), records, score: score.slice(), capacityLeft: cap.slice() };
  }

  // Full duel: same orders twice, seats swapped. Totals decide.
  function playDuel(nameA, nameB, seed) {
    seed = seed >>> 0;
    const orders = makeOrders(seed);
    const leg1 = playLeg(nameA, nameB, seed, orders);
    const leg2 = playLeg(nameB, nameA, seed, orders);
    const totalA = leg1.score[0] + leg2.score[1];
    const totalB = leg1.score[1] + leg2.score[0];
    const duel = {
      app: 'BotArena', version: 1, seed, botA: nameA, botB: nameB,
      orders, legs: [leg1, leg2], totalA, totalB,
      winner: totalA > totalB ? nameA : totalB > totalA ? nameB : null
    };
    duel.hash = hashStr(JSON.stringify([seed, nameA, nameB, leg1.records, leg2.records, totalA, totalB]));
    return duel;
  }

  function leaderboard(seed) {
    seed = (seed === undefined ? 20261227 : seed) >>> 0;
    const table = {};
    LEAGUE_BOTS.forEach(n => table[n] = { name: n, w: 0, d: 0, l: 0, pts: 0, scoreSum: 0, duels: 0 });
    const duels = [];
    for (let i = 0; i < LEAGUE_BOTS.length; i++) for (let j = 0; j < LEAGUE_BOTS.length; j++) {
      if (i === j) continue;
      const d = playDuel(LEAGUE_BOTS[i], LEAGUE_BOTS[j], (seed + i * 100 + j) >>> 0);
      duels.push(d);
      const A = table[d.botA], B = table[d.botB];
      A.duels++; B.duels++; A.scoreSum += d.totalA; B.scoreSum += d.totalB;
      if (d.winner === d.botA) { A.w++; B.l++; A.pts += 3; }
      else if (d.winner === d.botB) { B.w++; A.l++; B.pts += 3; }
      else { A.d++; B.d++; A.pts++; B.pts++; }
    }
    const rows = Object.values(table).map(r => Object.assign({}, r, { avg: +(r.scoreSum / r.duels).toFixed(1) }));
    rows.sort((a, b) => b.pts - a.pts || b.avg - a.avg || a.name.localeCompare(b.name));
    return { seed, rows, duels };
  }

  // Compare version X vs Y against same 3 opponents on same seeds.
  function compareVersions(nameX, nameY, opponents, seeds) {
    opponents = opponents || ['Sprint', 'Marge', 'Zufall-fix'];
    seeds = seeds || [11, 42, 777];
    const runs = [], changed = [];
    let totalX = 0, totalY = 0;
    opponents.forEach(function (opp) {
      seeds.forEach(function (seed) {
        const dx = playDuel(nameX, opp, seed), dy = playDuel(nameY, opp, seed);
        totalX += dx.totalA; totalY += dy.totalA;
        runs.push({ opponent: opp, seed, scoreX: dx.totalA, oppVsX: dx.totalB, scoreY: dy.totalA, oppVsY: dy.totalB });
        for (let leg = 0; leg < 2; leg++) for (let i = 0; i < ORDERS; i++) {
          const rx = dx.legs[leg].records[i], ry = dy.legs[leg].records[i];
          if (rx.winnerName !== ry.winnerName || rx.profit !== ry.profit) {
            changed.push({ opponent: opp, seed, leg: leg + 1, order: i + 1, size: rx.size, ceiling: rx.ceiling,
              x: { bid: leg === 0 ? rx.bids[0] : rx.bids[1], winner: rx.winnerName, profit: rx.profit },
              y: { bid: leg === 0 ? ry.bids[0] : ry.bids[1], winner: ry.winnerName, profit: ry.profit } });
          }
        }
      });
    });
    return { nameX, nameY, opponents, seeds, runs, totalX, totalY, diff: totalY - totalX, changed };
  }

  return { rng, hashStr, makeOrders, playDuel, leaderboard, compareVersions,
           BOTS, LEAGUE_BOTS, ORDERS, START_CAP, COST_PER_UNIT };
});
