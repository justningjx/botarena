# BotArena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/justningjx/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/justningjx/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A replayable duel arena for autonomous bots. Built for the make.fun bounty
"Build BotArena: a replayable duel arena for autonomous bots"
(https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

## Open the app

Open `game/index.html` in desktop Chrome. It is static files only, no build
step, no network request. Deep links: `?screen=arena|replay|league|compare|dev`,
plus `&a=<bot>&b=<bot>&seed=<n>&step=<0..60>`.

## The discipline: sealed-bid delivery orders

- A duel has exactly 30 delivery orders (1–5 capacity units, price ceiling 8–28).
- Each bot starts with 24 capacity units.
- Both bots submit one hidden integer bid, or pass. A bid is valid only above
  cost (3 points per capacity unit), at or below the ceiling, with enough
  capacity left.
- Lowest valid bid wins; equal bids go to seat 1. The winner spends the
  capacity and earns its bid minus cost.
- The same order sequence is played twice with seats swapped; higher total
  score wins, equal totals draw.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play order by order
   with bids, winner, capacity and running score; play, pause, step back/forward.
2. **Replay** — reopen any finished duel from its seed, step through every
   order, see why each order was won or lost. Seed and duel-log hash shown.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders): wins/draws/losses, league points (3/1/0), average score.
4. **Version comparison** — Taktik v1 vs v2 against the same three opponents
   on the same seeds, with every order whose result changed.
5. **Developer** — the bot interface, plus JSON export/import of a duel log.

Determinism: the same seed and the same two bots always produce exactly the
same duel log (seeded mulberry32 PRNG, FNV-1a log hash).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns an
integer bid, or `null` to pass:

```js
// state: { order:{index,size,ceiling}, myCapacity, oppCapacity,
//          myScore, oppScore, ordersLeft, seat, seed, history }
function myBot(state) {
  const cost = 3 * state.order.size;
  if (state.myCapacity < state.order.size) return null;
  const bid = cost + 2;
  return bid <= state.order.ceiling ? bid : null;
}
```

Built-in bots: **Sprint** (bids low to win volume), **Marge** (bids for
margin), **Taktik** (adapts to remaining capacity and orders left),
**Zufall-fix** (seeded pseudo-random), plus Taktik v1/v2 for comparison.

## Add a bot

Register it in `game/engine.js`:

```js
BOTS['MyBot'] = { desc: 'what it does', bid: myBot };
```

It then appears in the Arena pickers. Add its name to `LEAGUE_BOTS` to include
it in the leaderboard round-robin.

## Tests & hand-in

- `node test.mjs` — determinism, bid validity, capacity/score arithmetic,
  leaderboard and comparison checks.
- `node main.ts` (Node 22) — copies `game/` and `screenshots/` to `/output`
  (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`.

MIT licensed — see `LICENSE`.
