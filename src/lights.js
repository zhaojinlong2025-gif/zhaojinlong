/* ============================================================
 * lights.js —— 光、火花
 *
 * 光点是这个游戏唯一的"目标"。它们有两个作用：
 *   1. 给分 —— 让"往上爬"这件事变得可计量
 *   2. 指路 —— 光点优先生成在热气流最旺的地方
 *
 * 第 2 点很关键：一屏只有十几个光点，但玩家会自然地把
 * "有光的地方 = 有上升气流"刻进肌肉记忆，于是学会读风。
 * 这比画任何教程提示都有效。
 * ============================================================ */

WC.Lights = class Lights {
  constructor(p, field) {
    this.p = p;
    this.field = field;
    this.items = [];
    this.cd = 0;
    this.t = 0;
  }

  reset() {
    this.items.length = 0;
    this.cd = 0;
    this.t = 0;
  }

  /** 在当前视野附近找一个"值得放光"的地方 */
  spawn(camY, seed) {
    var p = this.p;
    var cfg = WC.CONFIG;
    var best = null;
    var bestScore = -99;

    // 采样 7 个候选点，挑气流最强的那个 —— 这就是"指路"的实现
    for (var i = 0; i < 7; i++) {
      var x = p.random(46, p.width - 46);
      var y = camY + p.random(-p.height * 0.45, p.height * 0.92);

      if (y > -26) continue;                       // 别生成在云海里
      var dx = x - seed.x;
      var dy = y - seed.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < 140) continue;                       // 也别贴着鼻子出现

      var air = this.field.sample(x, y);
      var score = air.up + p.random(0, 0.30);
      if (d < 300) score += 0.12;                  // 近的稍微照顾一下

      if (score > bestScore) {
        bestScore = score;
        best = { x: x, y: y };
      }
    }

    if (best) {
      this.items.push({
        x: best.x,
        y: best.y,
        ph: p.random(0, 6.283),
        born: 0,
        r: cfg.lightRadius
      });
    }
  }

  update(dt, camY, seed, onCollect) {
    var p = this.p;
    var cfg = WC.CONFIG;
    this.t += dt;
    this.cd -= dt;

    if (this.cd <= 0 && this.items.length < cfg.lightCount) {
      this.spawn(camY, seed);
      this.cd = 0.16;
    }

    for (var i = this.items.length - 1; i >= 0; i--) {
      var L = this.items[i];
      L.born += dt;

      var dx = seed.x - L.x;
      var dy = seed.y - L.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;

      // 靠近时被吸过来：让"吃光"有手感，不用像素级对准
      if (d < 140) {
        var f = (1 - d / 140) * cfg.lightPull;
        L.x += (dx / d) * f * dt;
        L.y += (dy / d) * f * dt;
      }

      if (d < 18) {
        onCollect(L);
        this.items.splice(i, 1);
        continue;
      }

      // 掉到视野下方太远就回收
      if (L.y > camY + p.height + 400) this.items.splice(i, 1);
    }
  }

  draw(camY) {
    var p = this.p;
    p.push();
    p.blendMode(ADD);
    p.noStroke();

    for (var i = 0; i < this.items.length; i++) {
      var L = this.items[i];
      var sy = L.y - camY;
      if (sy < -70 || sy > p.height + 70) continue;

      var born = Math.min(1, L.born * 3);
      var pulse = 0.82 + 0.18 * Math.sin(this.t * 2.3 + L.ph);
      var g = L.r * 3.1 * pulse * born;

      p.fill(255, 196, 105, 34 * born);
      p.ellipse(L.x, sy, g * 2.1, g * 2.1);
      p.fill(255, 220, 150, 62 * born);
      p.ellipse(L.x, sy, g, g);
      p.fill(255, 252, 238, 245 * born);
      p.ellipse(L.x, sy, L.r * 0.42, L.r * 0.42);

      // 四角星芒
      p.stroke(255, 238, 190, 110 * born);
      p.strokeWeight(1);
      p.line(L.x - g * 0.55, sy, L.x + g * 0.55, sy);
      p.line(L.x, sy - g * 0.55, L.x, sy + g * 0.55);
      p.noStroke();
    }

    p.blendMode(BLEND);
    p.pop();
  }
};

/* —— 吃光时炸开的小火星 —— */
WC.Sparks = class Sparks {
  constructor(p) {
    this.p = p;
    this.items = [];
  }

  burst(x, y, n) {
    var p = this.p;
    for (var i = 0; i < n; i++) {
      var a = p.random(0, 6.283);
      var sp = p.random(40, 210);
      this.items.push({
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: p.random(0.35, 0.85),
        max: 0.85,
        r: p.random(1, 2.6)
      });
    }
  }

  update(dt) {
    for (var i = this.items.length - 1; i >= 0; i--) {
      var s = this.items[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.94;
      s.vy *= 0.94;
      s.life -= dt;
      if (s.life <= 0) this.items.splice(i, 1);
    }
  }

  draw(camY) {
    var p = this.p;
    p.push();
    p.blendMode(ADD);
    p.noStroke();
    for (var i = 0; i < this.items.length; i++) {
      var s = this.items[i];
      var k = s.life / s.max;
      p.fill(255, 224, 160, 230 * k);
      p.ellipse(s.x, s.y - camY, s.r * 2, s.r * 2);
    }
    p.blendMode(BLEND);
    p.pop();
  }
};
