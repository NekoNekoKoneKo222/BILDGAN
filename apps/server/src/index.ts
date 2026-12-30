import Fastify from "fastify";
import serve from "@fastify/static";
import { WebSocketServer, WebSocket } from "ws";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Match, ready } from "./game";
import {
  hp,
  input,
  type Input,
  type Options,
} from "../../../packages/shared/src/data";
await ready;
const db = new DatabaseSync(process.env.DB_PATH || "stats.sqlite");
db.exec("CREATE TABLE IF NOT EXISTS stats (token TEXT PRIMARY KEY, data TEXT)");
const read = (token: string) =>
  JSON.parse(
    String(
      db.prepare("SELECT data FROM stats WHERE token=?").get(token)?.data ||
        '{"games":0,"wins":0,"usage":{}}',
    ),
  );
const app = Fastify();
app.get("/health", () => ({ ok: true }));
if (process.argv.includes("--dev")) {
  const vite = await (
    await import("vite")
  ).createServer({
    root: "apps/client",
    server: { middlewareMode: true, hmr: false },
  });
  app.setNotFoundHandler((req, res) => {
    res.hijack();
    vite.middlewares(req.raw, res.raw);
  });
} else await app.register(serve, { root: resolve("apps/client/dist") });
type Peer = {
  ws: WebSocket;
  id: number;
  token: string;
  prev: Record<string, string>;
};
class Room {
  code = randomBytes(4).toString("hex").toUpperCase();
  peers = new Set<Peer>();
  slots = new Map<string, number>();
  start = false;
  empty = 0;
  saved = false;
  match: Match;
  constructor(
    public o: Options,
    public quick: boolean,
  ) {
    this.match = new Match(o);
  }
}
const alive = new WeakSet<WebSocket>();
const rooms = new Map<string, Room>(),
  active = new Map<string, Peer>();
const send = (ws: WebSocket, v: unknown) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(v));
};
const valid = (n: unknown, max: number) =>
  typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max;
function options(m: Options): Options {
  if (!valid(m.mode, 3) || !valid(m.map, 4) || !valid(m.diff, 2)) throw Error();
  const training = m.training === true;
  return {
    mode: m.mode,
    map: m.map,
    diff: m.diff,
    training,
    size: training ? 2 : m.mode === 1 ? 10 : m.size === 2 ? 2 : 6,
    fill: training || m.fill === true,
  };
}
const wss = new WebSocketServer({
  server: app.server,
  path: "/ws",
  maxPayload: 1024,
});
setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.has(ws)) ws.terminate();
    else {
      alive.delete(ws);
      ws.ping();
    }
  }
}, 8000).unref();
wss.on("connection", (ws, req) => {
  alive.add(ws);
  ws.on("pong", () => alive.add(ws));
  if (
    req.headers.origin &&
    (!URL.canParse(req.headers.origin) ||
      new URL(req.headers.origin).host !== req.headers.host)
  )
    return ws.close();
  let room: Room | undefined,
    peer: Peer | undefined,
    stamp = Date.now(),
    count = 0,
    last = 0;
  const timeout = setTimeout(() => {
    if (!peer) ws.close();
  }, 10000);
  ws.on("message", (raw) => {
    try {
      if (Date.now() - stamp >= 1000) {
        stamp = Date.now();
        count = 0;
      }
      if (++count > 65) return ws.close(1008);
      const m = JSON.parse(raw.toString());
      if (m.type === "ping") return send(ws, { pong: m.time });
      if (!peer) {
        if (m.type !== "join" || !valid(m.g, 3)) throw Error();
        const o = options(m.o),
          token =
            typeof m.token === "string" && /^[a-f0-9]{64}$/.test(m.token)
              ? m.token
              : randomBytes(32).toString("hex");
        if (m.code) room = rooms.get(m.code);
        else {
          const quick = !m.private && !o.training;
          room = quick
            ? [...rooms.values()].find(
                (r) =>
                  r.quick &&
                  r.match.tick < 900 &&
                  r.match.win === -2 &&
                  JSON.stringify(r.o) === JSON.stringify(o) &&
                  r.slots.size < o.size,
              )
            : undefined;
          if (!room && rooms.size < 100) {
            room = new Room(o, quick);
            rooms.set(room.code, room);
          }
        }
        if (
          !room ||
          room.peers.size >= 20 ||
          (room.match.win !== -2 && !room.slots.has(token) && !m.watch)
        )
          return send(ws, { error: "ルームに参加できません" });
        const id = m.watch
          ? -1
          : (room.slots.get(token) ??
            room.match.players.findIndex(
              (p) => ![...room!.slots.values()].includes(p.id),
            ));
        if (id < 0 && !m.watch) return send(ws, { error: "満員です" });
        const old = active.get(token);
        if (old) old.ws.close(4001);
        peer = { ws, id, token, prev: {} };
        active.set(token, peer);
        room.peers.add(peer);
        room.empty = 0;
        if (id >= 0) {
          const p = room.match.players[id];
          if (!room.slots.has(token)) {
            p.name = String(m.name || "Guest").slice(0, 14);
            p.g = m.g;
            p.spirit = hp[p.g];
            if (p.obj < 0 && !p.dead) p.h = p.max = hp[p.g];
            p.k = p.d = p.assist = p.damage = p.heal = p.count = 0;
            p.usage = {};
            room.slots.set(token, id);
          }
          p.bot = false;
          room.match.controls[id] = input();
        }
        if (room.o.fill || room.match.players.every((p) => !p.bot))
          room.start = true;
        return send(ws, { id, token, code: room.code, stats: read(token) });
      }
      if (!room || peer.id < 0 || active.get(peer.token) !== peer) return;
      const i = m as Input;
      if (
        !valid(i.seq, 2147483647) ||
        i.seq <= last ||
        ![i.x, i.z, i.a, i.b].every(Number.isFinite) ||
        typeof i.keys !== "string" ||
        !/^[efsqrd]{0,8}$/.test(i.keys) ||
        !valid(i.target + 1, 30)
      )
        return;
      let len = Math.max(1, Math.hypot(i.x, i.z)),
        aim = Math.hypot(i.a, i.b);
      if (!Number.isFinite(len + aim) || aim < 0.001) return;
      last = i.seq;
      const old = room.match.controls[peer.id];
      room.match.controls[peer.id] = {
        seq: last,
        x: i.x / len,
        z: i.z / len,
        a: i.a / aim,
        b: i.b / aim,
        keys: [...new Set(old.keys + i.keys)].join(""),
        target: i.target,
      };
    } catch {
      ws.close(1008);
    }
  });
  ws.on("close", () => {
    clearTimeout(timeout);
    if (!peer || !room) return;
    room.peers.delete(peer);
    if (active.get(peer.token) === peer) active.delete(peer.token);
    if (peer.id >= 0 && ![...room.peers].some((v) => v.id === peer!.id)) {
      room.match.players[peer.id].bot = true;
      room.match.controls[peer.id] = input();
      if (!room.start) room.slots.delete(peer.token);
    }
  });
});
function update() {
  for (const [code, r] of rooms) {
    if (!r.peers.size && ++r.empty > 900) {
      r.match.world.free();
      rooms.delete(code);
      continue;
    }
    const g = r.match;
    if (r.start && g.win === -2) g.step();
    if (g.win !== -2 && !r.saved) {
      r.saved = true;
      for (const [token, id] of r.slots) {
        const stats = read(token),
          p = g.players[id];
        if (!g.o.training) {
          stats.games++;
          if (g.win === p.team) stats.wins++;
          for (const [k, n] of Object.entries(p.usage))
            stats.usage[k] = (stats.usage[k] || 0) + n;
        }
        db.prepare("INSERT OR REPLACE INTO stats VALUES (?,?)").run(
          token,
          JSON.stringify(stats),
        );
        for (const c of r.peers) if (c.token === token) send(c.ws, { stats });
      }
    }
    if (g.tick % 2 && g.win === -2) continue;
    if (
      !r.peers.size ||
      (g.win !== -2 && [...r.peers].every((p) => p.prev.win === String(g.win)))
    )
      continue;
    const snapshot = g.snapshot();
    const encoded = new Map<string, string>();
    for (const c of r.peers) {
      if (c.ws.bufferedAmount > 131072) continue;
      const team = g.players[c.id]?.team;
      const players = g.players.map((p) =>
        c.id < 0 || p.team === team || g.visible(p) || g.win !== -2
          ? p
          : {
              id: p.id,
              team: p.team,
              hidden: 1,
              x: 100,
              z: 100,
              name: p.name,
              dead: p.dead,
            },
      );
      const delta: Record<string, unknown> = {};
      for (const [k, value] of Object.entries({
        ...snapshot,
        players,
        waiting: !r.start,
      })) {
        const key = k === "players" ? k + team : k;
        let str = encoded.get(key);
        if (str === undefined) {
          str = JSON.stringify(value, (_, v) =>
            typeof v === "number" ? Math.round(v * 1000) / 1000 : v,
          );
          encoded.set(key, str);
        }
        if (c.prev[k] !== str) {
          delta[k] = JSON.parse(str);
          c.prev[k] = str;
        }
      }
      if (Object.keys(delta).length) send(c.ws, { delta });
    }
  }
}
let next = performance.now();
function loop() {
  next += 1000 / 30;
  update();
  if (next < performance.now() - 200) next = performance.now();
  setTimeout(loop, Math.max(0, next - performance.now()));
}
loop();
console.log(
  await app.listen({
    port: Number(process.env.PORT || 4173),
    host: process.env.HOST || "0.0.0.0",
  }),
);
