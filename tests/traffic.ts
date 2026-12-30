import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";
import { defaults, input } from "../packages/shared/src/data";
const child = spawn(
  process.execPath,
  ["--import", "tsx", "apps/server/src/index.ts"],
  {
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1", DB_PATH: ":memory:" },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
const sockets: WebSocket[] = [],
  ticks: number[] = [];
let bytes = 0,
  frames = 0;
try {
  const url =
    String((await once(child.stdout, "data"))[0])
      .trim()
      .replace("http", "ws") + "/ws";
  await Promise.all(
    Array.from({ length: 36 }, async (_, i) => {
      const ws = new WebSocket(url);
      sockets.push(ws);
      await once(ws, "open");
      ws.on("message", (raw) => {
        const m = JSON.parse(String(raw));
        if (m.error) throw Error(m.error);
        if (m.delta?.tick) {
          ticks[i] = m.delta.tick;
          bytes += raw.toString().length;
          frames++;
        }
      });
      ws.send(
        JSON.stringify({
          type: "join",
          o: {
            ...defaults,
            fill: false,
            map: Math.floor(i / 6) % 5,
            mode: i >= 30 ? 3 : 0,
          },
          g: i % 4,
        }),
      );
    }),
  );
  await delay(500);
  const start = performance.now(),
    baseline = [...ticks];
  frames = bytes = 0;
  let seq = 0;
  const interval = setInterval(() => {
    seq++;
    sockets.forEach((ws, i) => {
      const x = i % 2 ? 1 : -1;
      ws.send(
        JSON.stringify({
          ...input(),
          x: Math.sin(seq / 30) * x,
          z: Math.cos(seq / 25),
          a: x,
          keys: seq % 30 ? "f" : "efsrd",
          seq,
        }),
      );
    });
  }, 34);
  await delay(10000);
  clearInterval(interval);
  const secs = (performance.now() - start) / 1000;
  console.log({
    clients: ticks.length,
    minHz: Math.min(...ticks.map((n, i) => (n - baseline[i]) / secs)),
    fps: frames / 36 / secs,
    kBps: bytes / 36 / 1000 / secs,
  });
  if (ticks.length !== 36 || ticks.some((n) => n < 240))
    throw Error("slow client");
} finally {
  for (const w of sockets) w.terminate();
  child.kill();
}
