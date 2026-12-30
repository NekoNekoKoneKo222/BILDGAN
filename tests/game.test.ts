import { expect, it, beforeAll, afterEach } from "vitest";
import { ready, Match } from "../apps/server/src/game";
import { items, defaults } from "../packages/shared/src/data";
beforeAll(async () => {
  await ready;
});
let g: Match;
afterEach(() => g.world.free());
it("atomic possession and ejection with respawn", () => {
  g = new Match(defaults);
  const [a, b] = g.players,
    o = g.objects[0];
  for (const p of [a, b]) {
    p.bot = false;
    p.shield = 0;
    g.warp(p, o);
    g.controls[p.id].keys = "e";
  }
  g.step();
  expect([a.obj, b.obj]).toEqual([0, -1]);
  g.hurt(b, a, 300);
  expect(a.obj).toBe(-1);
  expect(o.time).toBeGreaterThan(0);
  for (let i = 0; i < 271; i++) g.step();
  expect(o.time).toBe(0);
});
it.each(items)("$name all three skills and simultaneous overloads", (item) => {
  g = new Match(defaults);
  for (const [id, p] of g.players.entries()) {
    p.bot = false;
    const o = g.objects[(item.id + id) % 30];
    g.warp(p, o);
    expect(g.take(p, o.id)).toBe(true);
    p.meter = 100;
    g.controls[id].keys = "fsr";
  }
  g.step();
  for (const p of g.players) {
    expect(p.ult).toBe(20);
    expect(p.cd).toBeGreaterThan(0);
    expect(p.special).toBeGreaterThan(0);
  }
  for (let i = 0; i < 130; i++) g.step();
  expect(g.players.every((p) => Number.isFinite(p.x + p.z + p.h))).toBe(true);
});
it.each([0, 1, 2, 3])("mode %i objective", (mode) => {
  g = new Match({ ...defaults, mode, size: mode === 1 ? 10 : 6 });
  if (!mode) {
    g.players[0].souls = 10;
    g.hold[0] = 299;
  }
  if (mode === 1) g.players.slice(1).forEach((p) => (p.dead = 900));
  if (mode === 2) g.score[1] = 0;
  if (mode === 3) {
    g.score[0] = 99.99;
    g.players[0].x = g.players[0].z = 0;
  }
  g.decide();
  expect(g.win).toBe(0);
});
it.each([0, 1, 2, 3])("mode %i timeout draw", (mode) => {
  g = new Match({ ...defaults, mode });
  g.players.forEach((p) => (p.h = 60));
  g.tick = 5400;
  g.decide();
  expect(g.win).toBe(-1);
});
it("tutorial: move, shoot, take, fire, special, ult, exit, chain, defeat CPU", () => {
  g = new Match({ ...defaults, size: 2, training: true });
  const [p, b] = g.players;
  p.bot = false;
  const step = (keys = "", x = 0) => {
    Object.assign(g.controls[0], { keys, x, a: 1, b: 0 });
    g.step();
  };
  step("", 1);
  step("f");
  step("e");
  expect(g.lesson).toBe(3);
  for (let j = 0; j < 12; j++) step();
  step("f");
  step("s");
  step("r");
  expect(g.lesson).toBe(6);
  for (let j = 0; j < 14; j++) step();
  step("q");
  expect(g.lesson).toBe(7);
  for (let j = 0; j < 10; j++) step();
  const next = g.objects.find(
    (o) => o.id !== p.last && Math.hypot(o.x - p.x, o.z - p.z) < 3.5,
  )!;
  g.controls[0].target = next.id;
  step("e");
  expect(g.lesson).toBe(8);
  b.shield = 0;
  g.hurt(p, b, 900);
  step();
  expect(g.win).toBe(0);
});
it("friendly fire disabled and knockback", () => {
  g = new Match(defaults);
  const [a, b, c] = g.players;
  b.shield = c.shield = 0;
  g.hurt(a, b, 9);
  g.hurt(a, c, 9);
  expect(b.vx).toBeGreaterThan(0);
  expect(c.h).toBe(c.max);
});
