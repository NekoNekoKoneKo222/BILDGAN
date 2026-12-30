import { Match, ready } from "../apps/server/src/game";
import { defaults } from "../packages/shared/src/data";
await ready;
let ticks = 0,
  total = 0;
for (let round = 0; round < Number(process.env.ROUNDS || 25); round++) {
  const mode = round % 4,
    g = new Match({
      ...defaults,
      map: round % 5,
      mode,
      size: mode === 1 ? 10 : 6,
      diff: round % 3,
    });
  const start = performance.now();
  while (g.win === -2 && g.tick < 5401) g.step();
  total += performance.now() - start;
  ticks += g.tick;
  if (g.win === -2 || g.players.some((p) => !Number.isFinite(p.x + p.z)))
    throw Error("invalid");
  g.world.free();
  global.gc?.();
  console.log(
    round,
    mode,
    g.tick,
    g.win,
    g.players.reduce((s, p) => s + p.k, 0),
    g.players.reduce((s, p) => s + p.count, 0),
    Math.round(process.memoryUsage().rss / 1048576),
    Math.round(process.memoryUsage().heapUsed / 1048576),
  );
}
console.log({ ticks, seconds: ticks / 30, msTick: total / ticks });
