/* ============================================================
 * field.js —— 风从哪里来
 *
 * 这是"风场花园"里 flowfield.js 的直系后代，但多了两个维度：
 *   1. 流场图只告诉你"往哪边吹"，这里还要告诉你"风有多快"
 *   2. 这个世界有一个"地面"（云海），所以垂直方向必须认真调
 *
 * sample(x, y) 返回该点的空气速度：
 *   vx —— 横向风（正 = 往右）
 *   vy —— 上升 / 下沉（负 = 上升，因为 y 向下为正）
 *   up —— 气流"上升强度" 0..1.5，画光柱和生成光点都用它
 *
 * ── 为什么要有 calibrate() ──────────────────────────────
 * p5 的 noise() 是四层噪声叠出来的，它的平均值和标准差并不固定。
 * 同一个噪声尺度，换个种子，可能整片天空在托你，也可能整片在压你 ——
 * 参数一个没改，手感全变。
 *
 * 所以在起飞前先量一遍：取值的中点在哪、散布有多大、竖直气流的
 * 平均偏置是多少。量完把它们扣掉，天空的"中性状态"才是确定的：
 *   中性空气 = 种子每秒下沉约 17px
 * 这一步是手感稳定的地基。不做它，调参就是碰运气。
 * ============================================================ */

WC.Field = class Field {
  constructor(p, config) {
    this.p = p;
    this.config = config;

    this.t = 0;        // 时间轴：风会长大、会漂移
    this.elapsed = 0;  // 这一局过了多久（难度会随时间收紧）
    this.diff = 0;     // 难度 0..1.6

    this.homeX = null; // 起飞点，null = 不生成那片温柔区
    this.homeY = 0;

    this.mean = 0.5;
    this.std = 0.1;
    this.bias = 0;

    this.calibrate();
    this.shaft = this.makeShaft();
  }

  /**
   * 预先画好一根"光柱"的贴图，之后用 drawImage 反复贴。
   * 比每帧画几十个椭圆快得多，也没有谁都看得见的椭圆边。
   */
  makeShaft() {
    var p = this.p;
    var w = 96, h = 192;
    var g = p.createGraphics(w, h);
    g.pixelDensity(1);

    var ctx = g.drawingContext;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(0.5, 1);       // 把圆压成竖椭圆

    var grd = ctx.createRadialGradient(0, 0, 0, 0, 0, 96);
    grd.addColorStop(0, "rgba(255,242,210,0.50)");
    grd.addColorStop(0.35, "rgba(255,232,180,0.17)");
    grd.addColorStop(1, "rgba(255,220,160,0)");

    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    return g;
  }

  /** 起飞点：这一段是把湍流压平，让玩家先学会"按住空格会上升" */
  setHome(x, y) {
    this.homeX = x;
    this.homeY = y;
  }

  reset() {
    this.t = 0;
    this.elapsed = 0;
    this.diff = 0;
  }

  /** 量一遍这片天空的统计特征（只做一次） */
  calibrate() {
    var n = 0;
    var sum = 0;
    var sum2 = 0;

    for (var i = 0; i < 48; i++) {
      for (var j = 0; j < 48; j++) {
        var v = this.raw(i * 76, j * 76);
        sum += v;
        sum2 += v * v;
        n++;
      }
    }

    this.mean = sum / n;
    this.std = Math.sqrt(Math.max(1e-6, sum2 / n - this.mean * this.mean));

    // 再量"竖直气流的平均值"。不扣掉它，天空会整体偏上或偏下。
    var bias = 0;
    for (var a = 0; a < 48; a++) {
      for (var b = 0; b < 48; b++) {
        var s = this.shape(this.raw(a * 76, b * 76));
        bias += -this.config.thermalUp * Math.pow(s.up, 1.15)
              + this.config.thermalDown * Math.pow(s.dn, 1.5);
      }
    }
    this.bias = bias / (48 * 48);
  }

  /** 原始噪声：两层叠在一起，0..1 */
  raw(x, y) {
    var p = this.p;
    var c = this.config;

    var a = p.noise(x * c.noiseX, y * c.noiseY, this.t * 0.06);
    var b = p.noise(x * c.noiseX * 3.1 + 17.3, y * c.noiseY * 3.6 + 9.1, this.t * 0.09);

    return a * 0.72 + b * 0.28;
  }

  /** 把原始噪声变成"上升 / 下沉"的强度 */
  shape(n) {
    var s = (n - this.mean) / this.std;
    return {
      up: WC.clamp(s - 0.10, 0, 1.5),
      dn: WC.clamp(-s - 0.34, 0, 1.2)
    };
  }

  setDifficulty(d) {
    this.diff = WC.clamp(d, 0, 1.6);
  }

  step(dt) {
    this.t += dt;
    this.elapsed += dt;
  }

  /** 时间越久，空气越沉 —— 一局总会有个尽头 */
  timeSink() {
    var c = this.config;
    return Math.min(c.rampMax, this.elapsed * c.rampRate);
  }

  sample(x, y) {
    var c = this.config;
    var d = this.diff;

    var sh = this.shape(this.raw(x, y));
    var up = sh.up;
    var dn = sh.dn;

    // 难度越高：热气流越弱、下压越狠
    var upMax = WC.lerp(c.thermalUp, c.thermalUp * 0.74, d);
    var dnMax = WC.lerp(c.thermalDown, c.thermalDown * 1.8, d);

    var sink = c.airDrift + this.timeSink();

    // 加 1.15 / 1.5 次方：让核心更"尖"，边缘更缓
    var vy = -upMax * Math.pow(up, 1.15)
           + dnMax * Math.pow(dn, 1.5)
           - this.bias + sink;

    // 起飞点附近：湍流压到 20%，再给一股温柔的托力。
    // 这不是拐杖，是教学关 —— 离开这里，风就恢复原样。
    if (this.homeX !== null) {
      var hx = (x - this.homeX) / 140;
      var hy = (y - this.homeY) / 220;
      var w = Math.exp(-(hx * hx + hy * hy) * 0.5);
      vy = (vy - sink) * (1 - 0.8 * w) + sink - c.homeLift * w;
    }

    // 横向风：低频率，所以是一片一片地推，不是一格一格地抖
    var side = this.p.noise(x * 0.0009 + 31.7, y * 0.0011 + 5.2, this.t * 0.045) * 2 - 1;
    var vx = side * c.windSide * WC.lerp(1, 1.5, d)
           + Math.sin(this.t * 0.29) * 10;

    return { vx: vx, vy: vy, up: up };
  }

  /**
   * 把热气流画出来 —— 这是这个游戏最重要的一屏信息。
   * 玩家看不懂风，就玩不了这个游戏。
   *
   * 在屏幕网格上采样，只在"确实在上升"的地方画一根发光的柱子。
   * 三层不同粗细的线叠出来，比画矩形便宜，也更像光。
   */
  draw(camY) {
    var p = this.p;
    var gap = 72;
    var cols = Math.ceil(p.width / gap) + 1;
    var rows = Math.ceil(p.height / gap) + 1;
    var n = cols * rows;

    if (!this._grid || this._gridN !== n) {
      this._grid = new Float32Array(n);
      this._gridN = n;
    }
    var g = this._grid;

    // 先在粗网格上采一遍强度
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        g[r * cols + c] = this.sample(c * gap, camY + r * gap).up;
      }
    }

    var ctx = p.drawingContext;
    var sprite = this.shaft.canvas;
    var t = this.t;

    p.push();
    p.blendMode(ADD);

    for (var rr = 1; rr < rows - 1; rr++) {
      for (var cc = 1; cc < cols - 1; cc++) {
        var i = rr * cols + cc;
        var u = g[i];

        // 3×3 平均：把细碎的小毛刺抹平，只留真正的气柱
        var s3 = 0;
        for (var dr = -1; dr <= 1; dr++) {
          for (var dc = -1; dc <= 1; dc++) s3 += g[i + dr * cols + dc];
        }
        var smooth = s3 / 9;
        if (smooth < 0.50) continue;

        // 只画"局部最高点"。否则每格一根，屏幕就成了一张格纹墙纸。
        var isMax = true;
        for (var dr2 = -1; dr2 <= 1 && isMax; dr2++) {
          for (var dc2 = -1; dc2 <= 1; dc2++) {
            if (dr2 === 0 && dc2 === 0) continue;
            if (g[i + dr2 * cols + dc2] > u) { isMax = false; break; }
          }
        }
        if (!isMax) continue;

        var ph = (cc * 12.9898 + rr * 78.233) % 6.283;
        var x = cc * gap;
        var y = rr * gap;
        var flick = 0.72 + 0.28 * Math.sin(t * 1.4 + ph);
        var a = Math.min(0.38, (smooth - 0.44) * 0.52) * flick;

        var w = 150 + smooth * 110;
        var h = 300 + smooth * 260;

        // 外面一层宽而淡，里面一层窄而亮 —— 一根"有芯"的光柱
        ctx.globalAlpha = a * 0.55;
        ctx.drawImage(sprite, x - w / 2, y - h / 2, w, h);

        ctx.globalAlpha = a;
        ctx.drawImage(sprite, x - w * 0.15, y - h * 0.46, w * 0.30, h * 0.92);
      }
    }

    ctx.globalAlpha = 1;
    p.blendMode(BLEND);
    p.pop();
  }
};
