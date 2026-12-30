import { chromium, type WebSocketRoute } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { Match, ready } from "../apps/server/src/game";
import { defaults, items } from "../packages/shared/src/data";
await ready;
const child = spawn(
  process.execPath,
  ["--import", "tsx", "apps/server/src/index.ts"],
  {
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0", DB_PATH: ":memory:" },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
const url = String((await once(child.stdout, "data"))[0]).trim();
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const errors: string[] = [],
    clips = new Set<string>();
  const page = await browser.newPage({
    viewport: { width: 1540, height: 1030 },
    hasTouch: true,
  });
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
    if (m.text().startsWith("clip:")) clips.add(m.text().slice(5));
  });
  page.setDefaultTimeout(8000);
  await page.addInitScript(() => {
    localStorage.setItem(
      "pp.cfg",
      JSON.stringify({
        quality: 0,
        volume: 0,
        scale: 0.85,
        fx: 0.65,
        bgm: false,
      }),
    );
    addEventListener("panic-motion", (e) =>
      console.log("clip:" + (e as CustomEvent).detail.clip),
    );
  });
  const shot = async (file: string, delay = 250) => {
    await page.waitForTimeout(delay);
    await page.screenshot({
      path: "docs/screens/" + file + ".jpg",
      quality: 91,
    });
  };
  await page.goto(url + "/?studio&audit");
  await page.getByText("一覧", { exact: true }).click();
  await page.waitForFunction(
    () =>
      document.images.length === 39 &&
      Array.from(document.images).every((i) => i.complete && i.naturalWidth),
  );
  await shot("catalog");
  const buttons = page.locator("aside button");
  await buttons.nth(0).click();
  await page.setViewportSize({ width: 1112, height: 834 });
  await shot("studio", 500);
  for (let i = 0; i < 39; i++) {
    await buttons.nth(i).click();
    await page.waitForTimeout(85);
    if (i >= 34) await shot("map" + (i - 34), 320);
    if (i === 33) await shot("mint");
  }
  assert.equal(await buttons.count(), 39);
  await buttons.nth(17).click();
  for (const label of [
    "Attack",
    "Special",
    "Ultimate",
    "Possess",
    "Break",
    "Release",
    "Hit",
    "Move",
    "Victory",
    "Defeat",
  ]) {
    await page.getByText(label, { exact: true }).click();
    await page.waitForTimeout(85);
  }
  await page.getByText("試合距離", { exact: true }).click();
  await shot("range");
  console.log("Viewer", Array.from(clips));
  clips.clear();
  // Drive the unmodified client with deterministic authoritative Match snapshots.
  // This is isolated from public rooms and exposes no game-side debug endpoint.
  let ws: WebSocketRoute | undefined;
  await page.routeWebSocket("**/ws", (route) => {
    ws = route;
    route.onMessage(() => {});
  });
  await page.goto(url + "/?audit");
  await page.locator(".menu .play").click();
  await page.locator(".panel .play").click();
  await page.waitForTimeout(100);
  assert(ws);
  ws.send(JSON.stringify({ id: 0, token: "test", code: "ARTTEST" }));
  const g = new Match({ ...defaults, map: 1 });
  const [p, q] = g.players;
  for (const a of g.players) a.bot = false;
  g.warp(p, { x: 0, z: 1 });
  g.warp(q, { x: 4, z: 1 });
  const frame = async (n = 1, ms = 80) => {
    for (let j = 0; j < n; j++) g.step();
    ws!.send(JSON.stringify({ delta: { ...g.snapshot(), waiting: false } }));
    await page.waitForTimeout(ms);
  };
  await frame(32, 920);
  await shot("play-ghost");
  g.controls[0].x = 1;
  await frame(3, 130);
  g.controls[0].x = 0;
  const vend = g.objects[0];
  vend.x = 1;
  vend.z = 1;
  assert(g.take(p, 0));
  await frame(1, 220);
  await frame(25);
  g.controls[0].a = 1;
  g.controls[0].b = 0;
  g.controls[0].keys = "f";
  await frame();
  g.controls[0].keys = "s";
  await frame(1, 140);
  await frame(16);
  p.meter = 100;
  g.controls[0].keys = "r";
  await frame(1);
  await frame(3);
  await shot("play-ultimate", 50);
  await frame(22);
  p.shield = 0;
  g.hurt(q, p, 4);
  await frame();
  await frame(8);
  g.exit(p);
  await frame();
  await frame(11);
  const tv = g.objects[2];
  tv.x = p.x;
  tv.z = p.z;
  assert(g.take(p, 2));
  await frame(2);
  await frame(26);
  p.shield = 0;
  g.hurt(q, p, 999);
  await frame(1, 90);
  await shot("play-break", 20);
  await frame(22);
  // Exercise the whole roster at match distance, using the production cast and snapshot paths.
  const spots = g.objects.map(({ x, z }) => ({ x, z }));
  for (let i = 0; i < 30; i++) {
    const a = g.objects[i];
    if (p.obj >= 0) {
      const old = p.obj;
      g.exit(p);
      Object.assign(g.objects[old], spots[old]);
    }
    q.shield = 120;
    g.warp(q, { x: 5, z: 2 });
    g.warp(p, { x: 0, z: 1 });
    Object.assign(a, { owner: -1, time: 0, x: 0.1, z: 1, h: items[i].h });
    p.swap = 0;
    p.dead = 0;
    p.stop = 0;
    p.hit = 0;
    p.shield = 80;
    p.g = i % 4;
    assert(g.take(p, i));
    p.swap = 0;
    p.cd = p.special = p.ult = 0;
    await frame(20, 90);
    for (let k = 0; k < 3; k++) {
      p.meter = 100;
      g.cast(p, k);
      assert(k === 0 ? p.cd : k === 1 ? p.special : p.ult);
      await frame(1, 53);
    }
    if (i === 7 || i === 18 || i === 24) {
      await frame(3, 70);
      await shot("skill-" + i, 40);
    }
    g.shots.forEach((v) => g.remove(v));
    g.shots = [];
    g.zones = [];
  }
  g.exit(p);
  p.g = 0;
  g.warp(g.players[3], { x: 4, z: 2 });
  await frame(20, 140);
  g.score = [10, 0];
  p.souls = 10;
  g.hold[0] = 299;
  await frame(1, 500);
  assert.equal(g.win, 0);
  await shot("play-result");
  console.log("Match clips", Array.from(clips));
  for (const clip of "Idle Move Attack Special Ultimate Possess Break Release Hit Victory Defeat".split(
    " ",
  ))
    assert(clips.has(clip), clip);
  assert.deepEqual(errors, []);
  g.world.free();
} finally {
  child.kill();
  await browser.close();
}
