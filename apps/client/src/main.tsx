import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { create } from "zustand";
import { Arena, Showcase, ctl, type Frame } from "./view";
import {
  items,
  ghosts,
  traits,
  hp,
  maps,
  modes,
  rules,
  defaults,
  lessons,
  input,
  dist,
  layout,
  colors,
  floors,
} from "../../../packages/shared/src/data";
import "./style.css";
import "./premium.css";
import { Icon, Viewer } from "./art";
import { Glyph } from "./glyph";
const load = (k: string, f: any) =>
  JSON.parse(localStorage.getItem("pp." + k) || "null") ?? f;
const save = (k: string, v: unknown) =>
  localStorage.setItem("pp." + k, JSON.stringify(v));
let cfg = {
  ...ctl.settings,
  volume: 0.45,
  bgm: true,
  sfx: true,
  aim: true,
  sensitivity: 1,
  left: false,
  release: false,
  show: false,
  lang: false,
  ...load("cfg", {}),
};
ctl.settings = cfg;
const music = new Audio("/panic.mp3");
music.loop = true;
music.preload = "none";
let ac: AudioContext;
function sound(f = 560) {
  ac ??= new AudioContext();
  void ac.resume();
  music.volume = cfg.volume * 0.48;
  if (cfg.bgm && music.paused) music.play().catch(() => {});
  if (!cfg.bgm) music.pause();
  if (!cfg.sfx) return;
  const a = ac.createOscillator(),
    g = ac.createGain(),
    t = ac.currentTime;
  a.type = "triangle";
  a.frequency.value = f;
  a.frequency.exponentialRampToValueAtTime(f * 0.32, t + 0.13);
  g.gain.value = 0.21 * cfg.volume;
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
  a.connect(g).connect(ac.destination);
  a.start();
  a.stop(t + 0.18);
}
const store = create<{
  s: Frame | null;
  id: number;
  code: string;
  msg: string;
}>(() => ({ s: null, id: -1, code: "", msg: "" }));
let socket: WebSocket | undefined,
  serial = 0,
  seq = 0,
  taps = "",
  fire = false,
  target = -1;
const pressed = new Set<string>();
function reset() {
  ctl.pending = [];
  pressed.clear();
  fire = false;
  ctl.i = input();
  taps = "";
  target = -1;
}
function leave() {
  serial++;
  socket?.close();
  socket = undefined;
  reset();
  store.setState({ s: null, id: -1, code: "", msg: "" });
}
type Join = {
  code: string;
  private: boolean;
  watch: boolean;
  o: typeof defaults;
  g: number;
  name: string;
};
let last: Join;
function connect(j: Join, retry = false) {
  last = j;
  const n = ++serial;
  socket?.close();
  reset();
  if (!retry) store.setState({ s: null, code: "", id: -1 });
  store.setState({ msg: retry ? "再接続中…" : "CONNECTING…" });
  const w = (socket = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/ws",
  ));
  let frame: Frame | null = null,
    fail = false;
  w.onopen = () =>
    w.send(JSON.stringify({ ...j, type: "join", token: load("token", "") }));
  w.onmessage = (e) => {
    if (n !== serial) return;
    const m = JSON.parse(e.data);
    if (m.error) {
      fail = true;
      store.setState({ s: null, msg: m.error });
      return;
    }
    if (m.stats) save("stats", m.stats);
    if (m.token) {
      save("token", m.token);
      last.code = m.code;
      store.setState({ id: m.id, code: m.code, msg: "" });
    }
    if (m.pong) ctl.ping = Date.now() - m.pong;
    if (m.delta) {
      const s: Frame = { ...frame, ...m.delta },
        id = store.getState().id,
        p = s.players[id],
        old = frame?.players[id];
      if (p && old) {
        if (p.obj !== old.obj) sound(985);
        else if (p.hit > old.hit) sound(95);
        else if (p.cd > old.cd || p.special > old.special || p.ult > old.ult)
          sound(250 + p.obj * 16 + (p.ult ? 650 : 0));
      }
      if (s.o.training && s.lesson !== frame?.lesson)
        save("lesson", Math.max(load("lesson", 0), s.lesson));
      if (p) {
        ctl.pending = ctl.pending.filter((i) => i.seq > p.seq);
        const n = Math.max(1, ctl.pending.length);
        ctl.prediction = ctl.pending.reduce(
          (v, i) => ({ x: v.x + i.x / n, z: v.z + i.z / n }),
          { x: 0, z: 0 },
        );
      }
      if (!frame && p) {
        ctl.camX = p.x;
        ctl.camZ = p.z;
      }
      frame = s;
      store.setState({ s });
    }
  };
  w.onclose = (e) => {
    if (n !== serial || fail) return;
    if (e.code === 4001)
      return store.setState({ msg: "別の画面で接続しました" });
    store.setState({ msg: "通信が切れました…" });
    setTimeout(() => {
      if (n === serial) connect(last, true);
    }, 900);
  };
}
setInterval(() => {
  if (socket?.readyState === 1)
    socket.send(JSON.stringify({ type: "ping", time: Date.now() }));
}, 2000);
function nearby(s: Frame, id: number) {
  let p = s.players[id];
  return p
    ? s.objects
        .filter((o) => !o.time && o.owner < 0 && dist(p, o) <= 3.5)
        .sort((a, b) => dist(p, a) - dist(p, b))
    : [];
}
function cycle() {
  const { s, id } = store.getState();
  if (!s) return;
  const a = nearby(s, id);
  target = a[(a.findIndex((o) => o.id === ctl.near) + 1) % a.length]?.id ?? -1;
}
let paused = false;
setInterval(() => {
  const { s, id } = store.getState(),
    p = s?.players[id];
  if (!s || !p || s.waiting || socket?.readyState !== 1 || s.win !== -2) return;
  const i = ctl.i;
  const list = nearby(s, id);
  if (!list.some((o) => o.id === target)) target = -1;
  ctl.near = target >= 0 ? target : (list[0]?.id ?? -1);
  let x = i.x + Number(pressed.has("d")) - Number(pressed.has("a")),
    z = i.z + Number(pressed.has("s")) - Number(pressed.has("w"));
  let { a, b } = i;
  if (cfg.aim) {
    const q = s.players
      .filter((q) => q.team !== p.team && !q.dead && dist(p, q) < 12)
      .sort((u, v) => dist(p, u) - dist(p, v))[0];
    if (q) {
      a = q.x - p.x;
      b = q.z - p.z;
    } else if (s.o.mode === 2 && dist(p, s.chests[1 - p.team]) < 14) {
      a = s.chests[1 - p.team].x - p.x;
      b = -p.z;
    }
  }
  if (!paused) {
    ctl.pending.push({ seq: seq + 1, x, z });
    if (ctl.pending.length > 12) ctl.pending.shift();
    ctl.prediction = { x, z };
  }
  socket.send(
    JSON.stringify({
      ...i,
      a,
      b,
      x: paused ? 0 : x,
      z: paused ? 0 : z,
      seq: ++seq,
      keys: paused ? "" : [...new Set(taps + (fire ? "f" : ""))].join(""),
      target,
    }),
  );
  taps = "";
}, 1000 / 30);
function Stick({ attack = false }) {
  const [pos, set] = useState([0, 0]);
  function move(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    let r = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      z = e.clientY - r.top - r.height / 2,
      d = Math.hypot(x, z),
      l = Math.max((r.width * 0.29) / cfg.sensitivity, d);
    set([(x / l) * 31, (z / l) * 31]);
    if (attack) {
      if (d > 3) {
        ctl.i.a = x / d;
        ctl.i.b = z / d;
      }
      fire = !cfg.release;
    } else {
      ctl.i.x = x / l;
      ctl.i.z = z / l;
    }
  }
  return (
    <div
      className={"stick " + (attack ? "attack" : "")}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onLostPointerCapture={(e) => {
        set([0, 0]);
        if (attack) {
          fire = false;
          if (cfg.release) taps += "f";
        } else ctl.i.x = ctl.i.z = 0;
      }}
    >
      <span
        style={{ transform: "translate(" + pos[0] + "px," + pos[1] + "px)" }}
      >
        <Glyph name={attack ? "fire" : "move"} />
      </span>
    </div>
  );
}
function Radar({ s, map }: { s?: Frame; map: number }) {
  return (
    <div className="radar" style={{ background: floors[map] }}>
      {layout(map).map(([x, z, w, h], i) => (
        <i
          key={i}
          style={{
            left: 50 + (x - w / 2) * 2.5 + "%",
            top: 50 + (z - h / 2) * 3.57 + "%",
            width: w * 2.5 + "%",
            height: h * 3.57 + "%",
          }}
        />
      ))}
      {s?.players.map(
        (p) =>
          !p.dead &&
          p.x < 40 && (
            <b
              key={p.id}
              style={{
                left: 50 + p.x * 2.5 + "%",
                top: 50 + p.z * 3.57 + "%",
                background:
                  p.team === s.players[ctl.focus]?.team ? "cyan" : "#ff5275",
              }}
            />
          ),
      )}
    </div>
  );
}
const english = [
  "Vending machine",
  "Microwave",
  "TV",
  "Toaster",
  "Speaker",
  "Arcade",
  "Robot",
  "Piano",
  "Fridge",
  "Sofa",
  "Desk",
  "Bed",
  "Locker",
  "Bookshelf",
  "Bin",
  "Vacuum",
  "Car",
  "Drone",
  "Fan",
  "Balloon",
  "Chair",
  "Washer",
  "Clock",
  "Mirror",
  "Camera",
  "Computer",
  "Printer",
  "Lamp",
  "Extinguisher",
  "Traffic light",
];
const tips = [
  "Hold 10 souls for 10 seconds",
  "Survive the shrinking circle",
  "Destroy their chest",
  "Capture the center to 100%",
];
const trainingTips = [
  "Move • WASD",
  "Fire • Left click",
  "Possess • E",
  "Attack as an object",
  "Special • Right click",
  "Overload • R",
  "Release • Q",
  "Possess another object",
  "Defeat the CPU",
];
const tr = (ja: string, en: string) => (cfg.lang ? en : ja);
const label = (i: number) => tr(items[i]?.name, english[i]);
function App() {
  const [page, go] = useState(location.hash ? "lobby" : "home"),
    [g, G] = useState<number>(load("ghost", 0)),
    [pick, P] = useState(g),
    [obj, O] = useState(0),
    [name, N] = useState<string>(load("name", "Guest")),
    [o, U] = useState({ ...defaults }),
    [code, C] = useState(location.hash.slice(1)),
    [settings, S] = useState(false),
    [score, T] = useState(false),
    [watch, W] = useState(0),
    [, refresh] = useState(0),
    [note, A] = useState("");
  const { s, id, msg, code: room } = store();
  const stats = load("stats", { games: 0, wins: 0, usage: {} });
  const home = () => {
    leave();
    go("lobby");
    S(false);
    T(false);
  };
  function start(priv = false, join = false, watch = false, training = false) {
    A("");
    save("name", name);
    connect({
      name,
      g,
      o: training ? { ...defaults, training: true, diff: 0 } : o,
      private: priv,
      code: join ? code.trim().toUpperCase() : "",
      watch,
    });
    go("game");
  }
  paused = settings;
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (page !== "game") return;
      const k = e.key.toLowerCase();
      if (k === "tab" || k === " ") e.preventDefault();
      if (e.type === "keyup") {
        pressed.delete(k);
        if (k === "tab") T(false);
        return;
      }
      if (e.repeat) return;
      if (k === "escape") S((v) => !v);
      if (k === "tab") T(true);
      if (k === "t") cycle();
      if (paused) return;
      pressed.add(k);
      if (["e", "q", "r", " "].includes(k)) taps += k === " " ? "d" : k;
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", reset);
    };
  }, [page]);
  const options = (
    <div className="overlay">
      <section className="panel options">
        <h2>SETTINGS</h2>
        <div className="grid">
          {Object.entries({
            volume: "音量 / Volume",
            bgm: "BGM",
            sfx: "効果音 / SFX",
            quality: "高画質 / High",
            fps: "FPS limit",
            scale: "解像度 / Scale",
            fx: "粒子 / FX",
            shadow: "影 / Shadow",
            shake: "振動 / Shake",
            aim: "自動照準 / Auto aim",
            sensitivity: "感度 / Stick",
            left: "左利き / Left",
            release: "離して撃つ / Release",
            show: "FPS表示 / FPS",
            lang: "English",
            contrast: "色覚補助 / Colors",
          }).map(([k, v]) => {
            const val = cfg[k];
            function change(x: any) {
              cfg[k] = x;
              save("cfg", cfg);
              sound();
              refresh((t) => t + 1);
            }
            return (
              <label key={k}>
                {v}
                {typeof val === "boolean" || k === "quality" ? (
                  <input
                    type="checkbox"
                    checked={!!val}
                    onChange={() =>
                      change(k === "quality" ? Number(!val) : !val)
                    }
                  />
                ) : (
                  <input
                    type="range"
                    value={val}
                    min={
                      k === "fps"
                        ? 30
                        : k === "scale" || k === "sensitivity"
                          ? 0.5
                          : 0
                    }
                    max={k === "fps" ? 60 : k === "sensitivity" ? 2 : 1}
                    step={k === "fps" ? 30 : 0.1}
                    onChange={(e) => change(+e.target.value)}
                  />
                )}
              </label>
            );
          })}
        </div>
        <button className="primary" onClick={() => S(false)}>
          OK
        </button>
        {page === "game" && (
          <button onClick={home}>
            {s?.o.training ? "SKIP" : "EXIT MATCH"}
          </button>
        )}
      </section>
    </div>
  );
  let content: React.ReactNode;
  if (page === "game") {
    if (!s || msg === "別の画面で接続しました")
      content = (
        <section className="panel">
          {msg || "LOADING…"} <button onClick={home}>BACK</button>
        </section>
      );
    else {
      let p = s.players[id],
        spectate = !p || !!(p.dead && s.o.mode === 1);
      const live = s.players.filter((q) => !q.dead && q.x < 40);
      const focus = spectate ? live[watch % live.length] || s.players[0] : p;
      ctl.focus = focus.id;
      const done = s.win !== -2,
        near = nearby(s, id),
        sec = Math.max(0, (s.o.training ? 360 : 180) - Math.floor(s.tick / 30));
      const rank = [...s.players].sort(
        (a, b) => (b.k - a.k) * 150 + b.damage - a.damage + b.heal - a.heal,
      );
      content = (
        <div
          className={"game " + (done && p?.team === s.win ? "celebrate" : "")}
          onContextMenu={(e) => e.preventDefault()}
          onPointerUp={() => {
            if (!("ontouchstart" in window)) fire = false;
          }}
        >
          <div
            className="field"
            style={{ filter: focus.blind ? "brightness(2.3) blur(6px)" : "" }}
            onPointerMove={(e) => {
              if (e.pointerType === "mouse") {
                const a = Math.atan2(
                  (e.clientY - innerHeight / 2) / 0.83 -
                    (focus.z - ctl.camZ) * ctl.zoom,
                  e.clientX - innerWidth / 2 - (focus.x - ctl.camX) * ctl.zoom,
                );
                ctl.i.a = Math.cos(a);
                ctl.i.b = Math.sin(a);
              }
            }}
            onPointerDown={(e) => {
              if (e.pointerType === "mouse") {
                e.currentTarget.setPointerCapture(e.pointerId);
                if (e.button === 2) taps += "s";
                else fire = true;
              }
            }}
            onPointerUp={() => (fire = false)}
          >
            <Arena s={s} id={focus.id} />
          </div>
          <div className="top">
            <button aria-label="Settings" onClick={() => S(true)}>
              <Glyph name="gear" />
            </button>
            <button onClick={() => T(!score)}>
              {s.o.mode === 1
                ? live.length + " ALIVE"
                : s.score.map((n) => Math.floor(n)).join("  ◆  ")}
              <time>
                {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
              </time>
            </button>
            <small>
              {ctl.ping} ms {cfg.show && ctl.fps + " FPS"}
            </small>
          </div>
          <div className="team">
            {s.players
              .filter((q) => q.team === focus.team)
              .map((q) => (
                <div key={q.id}>
                  <Icon id={30 + q.g} />
                  {q.name}　{q.h} HP
                </div>
              ))}
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    location.origin + "/#" + room,
                  );
                  A("COPIED");
                } catch {
                  A(room);
                }
              }}
            >
              {room} {note || "⧉"}
            </button>
          </div>
          <Radar s={s} map={s.o.map} />
          {live.map((q) => {
            const dx = (q.x - ctl.camX) * ctl.zoom,
              dy = (q.z - ctl.camZ) * ctl.zoom * 0.83;
            if (Math.abs(dx) < innerWidth / 2 && Math.abs(dy) < innerHeight / 2)
              return null;
            const m = Math.max(
              Math.abs(dx) / (innerWidth / 2 - 35),
              Math.abs(dy) / (innerHeight / 2 - 35),
            );
            return (
              <span
                key={q.id}
                style={{
                  position: "absolute",
                  left: innerWidth / 2 + dx / m,
                  top: innerHeight / 2 + dy / m,
                  color: q.team === focus.team ? "cyan" : "#ff5577",
                  transform: "rotate(" + Math.atan2(dy, dx) + "rad)",
                }}
              >
                ➤
              </span>
            );
          })}
          <div className="guide">
            {msg ||
              (s.waiting
                ? tr("参加待ち ", "Waiting ") + room
                : s.o.training
                  ? tr(lessons[s.lesson], trainingTips[s.lesson])
                  : s.hold.some(Boolean)
                    ? "HOLD " + Math.ceil(10 - Math.max(...s.hold) / 30)
                    : s.tick < 120
                      ? tr(rules[s.o.mode], tips[s.o.mode])
                      : p?.dead && !spectate
                        ? "RESPAWN " + Math.ceil(p.dead / 30)
                        : "")}
          </div>
          {spectate ? (
            <button className="status" onClick={() => W(watch + 1)}>
              <Glyph name="eye" /> {focus.name} <Glyph name="play" />
            </button>
          ) : (
            <>
              <div className="status">
                <Icon id={p.obj >= 0 ? p.obj : 30 + p.g} />
                {p.obj < 0 ? ghosts[p.g] : label(p.obj)}　{p.h}/{p.max}　⚡
                {p.meter}% {p.souls ? "◆" + p.souls : ""}
                <progress value={p.h} max={p.max} />
                <progress value={p.meter} max="100" />
                <small>
                  {p.obj >= 0 ? items[p.obj].skills[1][cfg.lang ? 1 : 0] : "SP"}{" "}
                  <b className="ready">
                    {p.special ? Math.ceil(p.special / 30) + "s" : "READY"}
                  </b>
                  {p.obj >= 0 ? items[p.obj].skills[2][cfg.lang ? 1 : 0] : ""}
                </small>
                {near.length > 0 && (
                  <button onClick={cycle}>
                    E ↝ {label(ctl.near >= 0 ? ctl.near : near[0].id)}{" "}
                    {near.length > 1 ? " ⇆ T" : ""}
                  </button>
                )}
              </div>
              <div className={"pad " + (cfg.left ? "flip" : "")}>
                <Stick />
                <Stick attack />
                {["e", "q", "s", "r", "d"].map((k, i) => (
                  <button
                    className={"b b" + i}
                    key={k}
                    onPointerDown={() => (taps += k)}
                  >
                    <Glyph name={["in", "out", "skill", "ult", "dodge"][i]} />
                    {
                      [
                        p.swap ? Math.ceil(p.swap / 30) : tr("憑依", "IN"),
                        tr("解除", "OUT"),
                        p.special ? Math.ceil(p.special / 30) : "SP",
                        p.meter + "%",
                        p.dash ? Math.ceil(p.dash / 30) : tr("回避", "Dash"),
                      ][i]
                    }
                  </button>
                ))}
              </div>
            </>
          )}
          {s.waiting && (
            <button className="status" onClick={home}>
              BACK
            </button>
          )}
          {(done || score) && (
            <div className="overlay">
              <section className={"panel result " + (done ? "complete" : "")}>
                {done && id >= 0 && (
                  <div className="podium">
                    <Showcase
                      id={p.obj < 0 ? -1 - p.g : p.obj}
                      clip={
                        s.win < 0
                          ? "Idle"
                          : p.team === s.win
                            ? "Victory"
                            : "Defeat"
                      }
                    />
                  </div>
                )}
                {done && (
                  <div className="champion">
                    <Icon
                      id={rank[0].obj >= 0 ? rank[0].obj : 30 + rank[0].g}
                    />
                    <Glyph name="ult" /> {rank[0].name} • MVP
                  </div>
                )}
                <h2>
                  {done
                    ? s.win < 0
                      ? "DRAW"
                      : id < 0
                        ? "RESULT"
                        : p.team === s.win
                          ? "WIN!"
                          : "LOSE"
                    : "SCORE"}
                </h2>
                <table>
                  <thead>
                    <tr>
                      {["TEAM", "K", "D", "A", "DMG", "HEAL", "IN"].map((v) => (
                        <th key={v}>{v}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rank.map((q, i) => (
                      <tr
                        key={q.id}
                        style={{
                          color: q.team === focus.team ? "cyan" : "#ff8baf",
                        }}
                      >
                        <td>
                          {done && !i ? "★ MVP " : ""}
                          {q.name}
                        </td>
                        {[q.k, q.d, q.assist, q.damage, q.heal, q.count].map(
                          (n, i) => (
                            <td key={i}>{n ?? "–"}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {done ? (
                  <button
                    className="primary"
                    onClick={() => {
                      U(s.o);
                      connect({ ...last, o: s.o, watch: false, code: "" });
                    }}
                  >
                    REMATCH
                  </button>
                ) : (
                  <button onClick={() => T(false)}>BACK</button>
                )}
                <button onClick={home}>LOBBY</button>
              </section>
            </div>
          )}
        </div>
      );
    }
  } else if (page === "home")
    content = (
      <div className="home">
        <div className="hero">
          <Showcase id={-1 - g} title />
          <div className="tag">★　{ghosts[g]}　★</div>
        </div>
        <div className="menu">
          <div className="eyebrow">✦　3D GHOST ARENA　✦</div>
          <img src="/logo.svg" className="wordmark" alt="POSSESSION PANIC" />
          <button className="primary play" onClick={() => go("lobby")}>
            <Glyph name="play" /> PLAY
          </button>
          <div className="links">
            {["CHARACTERS", "OBJECT COLLECTION", "SETTINGS", "PROFILE"].map(
              (v, i) => (
                <button
                  key={v}
                  onClick={() => {
                    P(g);
                    i === 2 ? S(true) : go(v);
                  }}
                >
                  <Glyph name={["ghost", "book", "gear", "star"][i]} /> {v}
                </button>
              ),
            )}
          </div>
          <button
            className="tutorial"
            onClick={() => start(true, false, false, true)}
          >
            ◇　{tr("チュートリアル", "TUTORIAL")}　{load("lesson", 0)}/9
          </button>
        </div>
        <a className="version" href="?studio">
          <Glyph name="book" /> ASSET STUDIO
        </a>
      </div>
    );
  else
    content = (
      <section className="panel">
        <header>
          <button onClick={() => go("home")}>‹ BACK</button>
          <h2>{page === "lobby" ? "LOBBY" : page}</h2>
          <button onClick={() => S(true)}>
            <Glyph name="gear" />
          </button>
        </header>
        {page === "lobby" ? (
          <div className="cols">
            <div>
              <div className="preview">
                <Showcase id={-1 - g} />
              </div>
              <button
                onClick={() => {
                  P(g);
                  go("CHARACTERS");
                }}
              >
                {ghosts[g]}　⇆
              </button>
              <input
                aria-label="Name"
                maxLength={14}
                value={name}
                onChange={(e) => N(e.target.value)}
              />
              <p>
                WASD　{tr("移動", "Move")}　•　L / R　
                {tr("攻撃 / 特殊", "Fire / Special")}
                <br />E / Q　{tr("憑依 / 解除", "In / Out")}　•　R　
                {tr("必殺", "Overload")}
                <br />
                Space　{tr("回避", "Dash")}　•　Tab　{tr("スコア", "Score")}
              </p>
            </div>
            <div>
              <div className="mapcard">
                <Icon id={34 + o.map} />
                <Radar map={o.map} />
              </div>
              <div className="modecards">
                {modes.map((m, j) => (
                  <button
                    key={j}
                    className={o.mode === j ? "sel" : ""}
                    onClick={() => U({ ...o, mode: j })}
                  >
                    <Glyph name={["soul", "ghost", "chest", "zone"][j]} />
                    {m}
                  </button>
                ))}
              </div>
              {[modes, maps, ["EASY", "NORMAL", "HARD"]].map((opts, i) => {
                const k = (["mode", "map", "diff"] as const)[i];
                return (
                  <select
                    style={i === 0 ? { display: "none" } : undefined}
                    aria-label={k}
                    key={k}
                    value={o[k]}
                    onChange={(e) => U({ ...o, [k]: +e.target.value })}
                  >
                    {opts.map((v, j) => (
                      <option value={j} key={v}>
                        {i === 2 ? "CPU • " : ""}
                        {v}
                      </option>
                    ))}
                  </select>
                );
              })}
              <p>{tr(rules[o.mode], tips[o.mode])}</p>
              {o.mode !== 1 && (
                <button onClick={() => U({ ...o, size: o.size === 2 ? 6 : 2 })}>
                  {o.size === 2 ? "1 vs 1" : "3 vs 3"}
                </button>
              )}
              <button onClick={() => U({ ...o, fill: !o.fill })}>
                CPU {o.fill ? "ON" : "OFF"}
              </button>
              <button className="primary play" onClick={() => start()}>
                <Glyph name="play" /> QUICK PLAY
              </button>
              <button onClick={() => start(true)}>
                {tr("招待ルームを作成", "CREATE ROOM")}
              </button>
              <div>
                <input
                  placeholder="ROOM CODE"
                  maxLength={8}
                  value={code}
                  onChange={(e) => C(e.target.value)}
                />
                <button
                  disabled={!code.trim()}
                  onClick={() => start(false, true)}
                >
                  JOIN
                </button>
                <button
                  aria-label="観戦"
                  disabled={!code.trim()}
                  onClick={() => start(false, true, true)}
                >
                  <Glyph name="eye" />
                </button>
              </div>
            </div>
          </div>
        ) : page === "PROFILE" ? (
          <>
            <h3>
              {name}　•　{stats.wins} WINS / {stats.games} GAMES
            </h3>
            <div className="grid">
              {items.map((i) => (
                <label key={i.id}>
                  <Icon id={i.id} /> {label(i.id)} × {stats.usage[i.id] || 0}
                </label>
              ))}
            </div>
          </>
        ) : page === "CHARACTERS" ? (
          <div className="cols">
            <div className="preview">
              <Showcase id={-1 - pick} />
            </div>
            <div>
              {ghosts.map((v, i) => (
                <button
                  key={v}
                  style={{ color: colors[i] }}
                  className={pick === i ? "sel" : ""}
                  onClick={() => P(i)}
                >
                  <Icon id={30 + i} />
                  {v}
                </button>
              ))}
              <h3>
                HP {hp[pick]}　SPD {pick ? 7 : 7.6}
              </h3>
              <p>
                {tr(
                  traits[pick],
                  [
                    "Electric dash • +10% speed in objects",
                    "Flame rush • burn on hit",
                    "Shadow step • vanish on exit",
                    "Soul heal • repair over time",
                  ][pick],
                )}
              </p>
              <button
                className="primary"
                onClick={() => {
                  G(pick);
                  save("ghost", pick);
                  go("lobby");
                }}
              >
                SELECT
              </button>
            </div>
          </div>
        ) : (
          <div className="cols">
            <div>
              <div className="preview">
                <Showcase id={obj} />
              </div>
              <h3>
                {label(obj)} • HP {items[obj].h}
              </h3>
              ATK {items[obj].d}　SPD {items[obj].s}　{items[obj].r}m
              <p>
                {items[obj].skills
                  .map((a, i) =>
                    tr(
                      ["通常", "特殊", "必殺"][i] + " " + a[0],
                      ["Fire", "Special", "Overload"][i] + " • " + a[1],
                    ),
                  )
                  .join(" / ")}
              </p>
              <p>
                {cfg.lang
                  ? [
                      "Take the first shot from range",
                      "Stand in front of your allies",
                      "Flank opponents at speed",
                      "Disrupt opponents with specials",
                    ][items[obj].role]
                  : [
                      "射程を活かし先手を取ろう",
                      "味方の前で攻撃を受けよう",
                      "側面から素早く接近しよう",
                      "特殊技で敵の動きを崩そう",
                    ][items[obj].role]}
              </p>
            </div>
            <div className="list">
              {items.map((i) => (
                <button
                  key={i.id}
                  className={obj === i.id ? "sel" : ""}
                  onClick={() => O(i.id)}
                >
                  <Icon id={i.id} />
                  {label(i.id)}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  return (
    <main
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest("button")) sound();
      }}
    >
      {content}
      {settings && options}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  new URLSearchParams(location.search).has("studio") ? <Viewer /> : <App />,
);
