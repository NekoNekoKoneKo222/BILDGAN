export const ghosts = ["SPARK", "BLAZE", "SHADE", "MINT"],
  hp = [60, 65, 55, 70],
  colors = ["#45f8ff", "#ff643e", "#bc81ff", "#51ffa1"],
  traits = [
    "電光ダッシュ • 憑依速度 +10%",
    "火炎突進 • 攻撃で炎上",
    "影移動 • 離脱時に透明化",
    "霊魂ヒール • 憑依中に修復",
  ];
export const modes = [
    "SOUL COLLECT",
    "LAST GHOST",
    "HAUNTED HEIST",
    "POSSESSION ZONE",
  ],
  rules = [
    "魂を10個集めて10秒守れ",
    "縮む結界で最後まで生き残れ",
    "敵の宝箱を破壊せよ",
    "中央の占領率を100%にせよ",
  ];
export const maps = [
    "HAUNTED HOUSE",
    "MIDNIGHT MALL",
    "SCHOOL AFTER DARK",
    "SCRAP FACTORY",
    "DIGITAL VOID",
  ],
  floors = ["#55447a", "#25627f", "#366668", "#714450", "#292965"];
export const items = `
自販機 120 5 10 12 6 5 缶連射:shot 缶ショットガン:fan 全周缶弾幕:ring
電子レンジ 104 5 16 8 12 5 熱波:heat 加熱ビーム:beam 大爆発:bomb
テレビ 105 5 13 11 10 6 電撃:shot 画面フラッシュ:flash 操作混乱:invert
トースター 90 6 10 10 7 4 パン弾:shot 燃えるパン:fire パン大連射:burst
スピーカー 125 5 14 8 12 5 音波:wave 音響:push 巨大衝撃波:quake
ゲーム筐体 130 4 9 13 6 6 ピクセル弾:shot 弾幕:fan レトロ弾幕:spiral
ロボット 145 5 25 3 14 5 パンチ:hit ロケットパンチ:rocket 暴走:rush
ピアノ 140 4 14 11 11 6 音符弾:shot 音階爆発:chord 巨大音波:quake
冷蔵庫 190 4 14 10 13 7 冷気弾:ice 氷壁:wall 広範囲凍結:freeze
ソファ 180 4 18 4 18 6 体当たり:ram クッション:guard ジャンププレス:jump
机 170 4 20 3 13 6 脚攻撃:hit バリケード:wall 巨大防御壁:fort
ベッド 165 4 12 10 12 6 枕弾:shot 味方回復:heal 回復エリア:sanctuary
ロッカー 205 4 24 3 16 7 扉攻撃:hit 鉄壁:guard 完全防御:immune
本棚 180 4 16 10 13 6 本投げ:shot 本の盾:guard 本の雪崩:avalanche
ゴミ箱 155 5 13 9 11 5 ゴミ弾:shot 毒エリア:poison ゴミ爆発:bomb
掃除機 100 6 9 6 8 4 吸引:pull ゴミ弾:fan 巨大吸引:vortex
ミニカー 100 8 17 4 16 4 突進:ram ドリフト:drift 超加速:turbo
ドローン 85 7 9 12 7 5 空中射撃:shot ミサイル:rocket 空爆:air
扇風機 105 6 12 10 10 4 風刃:wave 吹き飛ばし:push 竜巻:vortex
風船 80 7 15 4 14 6 体当たり:ram 浮遊:fly 膨張爆発:inflate
椅子 105 7 18 3 12 4 脚攻撃:hit 高速回転:spin 連続突進:rush
洗濯機 135 6 15 3 12 5 回転攻撃:spin 高速スピン:spin 洗濯竜巻:vortex
時計 105 5 13 12 10 5 針発射:shot 局所スロー:slow 時間遅延:time
鏡 110 5 13 13 12 6 反射光線:beam 弾反射:reflect 反射バリア:barrier
カメラ 100 6 14 6 12 4 フラッシュ:flash 敵検出:scan 全敵マーキング:mark
パソコン 115 5 12 12 9 6 データ弾:shot ホログラム:decoy 攻撃分身:clone
プリンター 120 5 8 10 6 5 紙連射:shot 紙拘束:bind 巨大紙嵐:spiral
ランプ 90 6 13 11 10 5 光弾:shot 目くらまし:flash 巨大閃光:flash
消火器 120 5 6 7 6 5 泡噴射:foam 煙幕:smoke 大量泡噴射:flood
信号機 135 5 12 12 10 6 光弾:shot 赤信号:trap 行動妨害:freeze
`
  .trim()
  .split("\n")
  .map((line, id) => {
    const [name, h, s, d, r, c, t, ...skills] = line.split(" ");
    return {
      id,
      name,
      h: +h,
      s: +s,
      d: +d,
      r: +r,
      c: +c,
      t: +t,
      skills: skills.map((x) => x.split(":")),
      role: id < 8 ? 0 : id < 15 ? 1 : id < 22 ? 2 : 3,
    };
  });
export type V = { x: number; z: number };
export const dist = (a: V, b: V) => Math.hypot(a.x - b.x, a.z - b.z);
export const input = () => ({
  x: 0,
  z: 0,
  a: 0,
  b: -1,
  keys: "",
  seq: 0,
  target: -1,
});
export type Input = ReturnType<typeof input>;
export type Options = {
  map: number;
  mode: number;
  diff: number;
  size: number;
  fill: boolean;
  training: boolean;
};
export const defaults: Options = {
  map: 0,
  mode: 0,
  diff: 1,
  size: 6,
  fill: true,
  training: false,
};
export function layout(map: number) {
  const walls: number[][] = [];
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      let x = i * (6 + (map % 3)),
        z = j * (5 + (map % 2));
      walls.push(
        [x, z, map === 1 ? 6 : 4, 1, 0],
        [i * 12, j * (map === 2 ? 7 : 3), 1, map === 3 ? 6 : 4, 0],
        [i * 3, j * 10, 2, 2, 65],
        [i * 16, j * 8, 2, 2, 70],
      );
    }
  return walls;
}
export const lessons = [
  "移動 • WASD",
  "通常攻撃 • 左クリック",
  "憑依 • E",
  "物体で攻撃",
  "特殊技 • 右クリック",
  "必殺技 • R",
  "解除 • Q",
  "別の物体に憑依",
  "CPU戦 • 敵を倒そう",
];
