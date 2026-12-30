import { expect, it } from "vitest";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";
import { defaults, input } from "../packages/shared/src/data";
import type { State } from "../apps/server/src/game";
it("six peers, CPU takeover, rejoin, input validation, latency, loss, spectator and duplicate", async () => {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "apps/server/src/index.ts"],
    {
      env: {
        ...process.env,
        PORT: "0",
        HOST: "127.0.0.1",
        DB_PATH: ":memory:",
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const sockets: WebSocket[] = [];
  try {
    const url =
      String((await once(child.stdout, "data"))[0])
        .trim()
        .replace("http", "ws") + "/ws";
    let code = "";
    async function join(token = "", watch = false) {
      const ws = new WebSocket(url);
      sockets.push(ws);
      await once(ws, "open");
      let state = {} as State;
      ws.on("message", (raw) =>
        Object.assign(state, JSON.parse(String(raw)).delta),
      );
      ws.send(
        JSON.stringify({
          type: "join",
          private: true,
          code,
          o: { ...defaults, fill: false },
          g: 0,
          watch,
          token,
        }),
      );
      const ack = JSON.parse(String((await once(ws, "message"))[0]));
      code = ack.code;
      expect(code).toBeTruthy();
      return { ws, state, token: ack.token, id: ack.id };
    }
    const a = await join(),
      others = await Promise.all(Array.from({ length: 5 }, () => join()));
    await delay(240);
    expect(a.state.players.map((p) => p.team)).toEqual([0, 1, 0, 1, 0, 1]);
    expect(a.state.players.every((p) => !p.bot)).toBe(true);
    expect(a.state.tick).toBeGreaterThan(0);
    for (const q of others.slice(0, 2)) q.ws.close();
    await delay(200);
    expect(a.state.players.filter((p) => p.bot)).toHaveLength(2);
    for (const q of others.slice(0, 2))
      expect((await join(q.token)).id).toBe(q.id);
    await delay(180);
    expect(a.state.players.filter((p) => p.bot)).toHaveLength(0);
    const obs = await join("", true);
    expect(obs.id).toBe(-1);
    const before = a.state.players[0].x;
    await Promise.all(
      Array.from({ length: 30 }, async (_, n) => {
        if (n % 5 === 0) return;
        await delay(150 + n * 34);
        a.ws.send(
          JSON.stringify({
            ...input(),
            seq: n + 1,
            x: 900,
            h: 9999,
            damage: 2000,
          }),
        );
      }),
    );
    await delay(180);
    let p = a.state.players[0];
    expect(p.seq).toBe(30);
    expect(p.x).toBeGreaterThan(before);
    expect(p.x - before).toBeLessThan(11);
    expect(p.h).toBe(60);
    expect(p.damage).toBe(0);
    a.ws.send(JSON.stringify({ ...input(), seq: 1, x: -1 }));
    await delay(100);
    expect(a.state.players[0].seq).toBe(30);
    const closed = once(a.ws, "close");
    await join(a.token);
    expect((await closed)[0]).toBe(4001);
    const limited = once(obs.ws, "close");
    for (let j = 0; j < 80; j++) obs.ws.send("{}");
    expect((await limited)[0]).toBe(1008);
  } finally {
    for (const w of sockets) w.terminate();
    child.kill();
  }
}, 15000);
