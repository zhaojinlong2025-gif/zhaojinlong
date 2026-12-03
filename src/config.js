/* ============================================================
 * config.js —— 这颗种子的全部"旋钮"
 *
 * 和"风场花园"一样：所有能调的数字都放在这里。
 * 想改手感，先改这个文件，不要一上来就动 sketch.js。
 *
 * 坐标系约定（整个游戏统一用这一套）：
 *   x 向右为正，y 向下为正（跟 p5 一致）
 *   所以"往天上飞"= y 变小，"掉进云里"= y 变大
 *   云海在 y = 0，屏幕上的高度 = -y
 *
 * 下面这些数字不是拍脑袋来的：它们是用同样的物理跑了几千局，
 * 按"中性空气里每秒下沉约 17px、热气流里每秒上升约 66px"调出来的。
 * 改之前先想清楚想改的是哪一半。
 * ============================================================ */

window.WC = window.WC || {};

WC.CONFIG = {
  // 同一个种子 = 同一片天空。改它，风的走向全变。
  seed: 20261203,

  // —— 换算 ——
  meterPerPixel: 0.5,     // 1 像素 = 0.5 米，只影响左上角那个数字

  // —— 这颗种子 ——
  gravity: 60,            // 向下的加速度（松手时你会有多重）
  dragOpen: 2.2,          // 张开绒毛时的空气阻力：大，所以被风带着走
  dragTuck: 0.62,         // 收拢时的阻力：小，掉得快，但转得动
  steer: 175,             // 侧身（A / D）的横向推力
  openSpeed: 8,           // 张开 / 收拢的过渡速度，越大越"脆"
  maxSpeed: 340,          // 速度上限，防止画面被甩飞

  // —— 风 ——
  thermalUp: 158,         // 上升气流的最大速度
  thermalDown: 88,        // 下沉气流的最大速度
  windSide: 55,           // 横向风的最大速度（比转向弱一点，才追得动气流）
  noiseX: 0.0017,         // 噪声尺度：越小，气团越大越"宏大"
  noiseY: 0.0011,         // 纵向要小一些，热气流才会是"柱"而不是"团"

  // —— 空气本身 ——
  airDrift: -10,          // 整片天空的净升降。负 = 空气在缓慢上升
  rampRate: 0.45,         // 每秒多沉多少：时间越久，空气越沉
  rampMax: 38,            // 这个"变沉"最多加到多少

  // —— 起飞点 ——
  homeLift: 85,           // 出生点那股温柔托力
  startAlt: 420,          // 起飞的像素高度（世界坐标里是 y = -420）
  cameraY: 0.63,          // 种子停在屏幕高度的百分之几处

  // —— 规则 ——
  cloudTop: 0,            // 云海高度，掉到这里就结束
  lightCount: 14,         // 同屏光点数量
  lightRadius: 15,
  lightPull: 260,         // 光点的"吸力"

  // —— 难度 ——
  diffAlt: 2000           // 爬到这个像素高度，难度拉满（之后还会继续慢慢变难）
};

/* 四个小工具，后面每个文件都会用到 */
WC.clamp = function (v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
};

WC.lerp = function (a, b, t) {
  return a + (b - a) * t;
};

WC.mix = function (a, b, t) {
  return [
    WC.lerp(a[0], b[0], t),
    WC.lerp(a[1], b[1], t),
    WC.lerp(a[2], b[2], t)
  ];
};

WC.rgb = function (c) {
  return "rgb(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + ")";
};

/** 高度 → 难度。前半段线性拉满，之后继续缓慢恶化，一局总会有尽头。 */
WC.difficultyAt = function (height) {
  var c = WC.CONFIG;
  return WC.clamp(
    height / c.diffAlt + Math.max(0, (height - c.diffAlt) / 6000),
    0, 1.6
  );
};
