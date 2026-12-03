/* ============================================================
 * world.js —— 天空、星星、云
 *
 * 这些都是"背景"，但它们不是装饰：
 *   · 天空越往上越黑 → 你一眼看出自己爬了多高
 *   · 云海是唯一的地面 → 也是唯一的失败线
 *   · 远处的雾状云给速度感，不然画面像一张静止的壁纸
 *
 * 所有东西都用"世界坐标 + 视差系数"来画：
 * 近的东西跟着 camY 走，远的东西只跟着一点点，于是就有了纵深。
 * ============================================================ */

/* —— 天空的背景渐变 —— */
WC.Sky = class Sky {
  constructor(p) {
    this.p = p;
  }

  draw(prog) {
    var p = this.p;
    var ctx = p.drawingContext;

    // 低空是黄昏的紫，越往上越接近真空的黑
    var top = WC.mix([16, 20, 42], [3, 4, 11], prog);
    var bot = WC.mix([64, 50, 80], [12, 15, 32], prog);

    var g = ctx.createLinearGradient(0, 0, 0, p.height);
    g.addColorStop(0, WC.rgb(top));
    g.addColorStop(1, WC.rgb(bot));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, p.width, p.height);
  }
};

/* —— 星星：越高越亮，越多 —— */
WC.Stars = class Stars {
  constructor(p, n) {
    this.p = p;
    this.items = [];
    for (var i = 0; i < n; i++) {
      this.items.push({
        u: p.random(),                  // 横向位置 0..1
        v: p.random(),                  // 纵向位置 0..1（在一个会循环的带里）
        r: p.random(0.5, 1.7),
        ph: p.random(0, 6.283),
        warm: p.random() < 0.22
      });
    }
  }

  draw(prog, camY) {
    var p = this.p;
    var span = Math.max(p.height * 3, 1600);
    var base = camY * 0.32;

    p.push();
    p.noStroke();
    for (var i = 0; i < this.items.length; i++) {
      var s = this.items[i];
      // 用取模让星空"循环"，于是可以无限往上爬
      var sy = ((s.v * span - base) % span + span) % span;
      if (sy > p.height + 4) continue;

      var tw = 0.6 + 0.4 * Math.sin(p.frameCount * 0.02 + s.ph);
      var a = (26 + 190 * prog) * tw;
      if (s.warm) p.fill(255, 236, 210, a);
      else p.fill(214, 230, 255, a);
      p.ellipse(s.u * p.width, sy, s.r * 2, s.r * 2);
    }
    p.pop();
  }
};

/* —— 远处的雾状云：纯视差，没有碰撞 —— */
WC.FarClouds = class FarClouds {
  constructor(p) {
    this.p = p;
    this.items = [];
    for (var i = 0; i < 16; i++) {
      this.items.push({
        u: p.random(-0.1, 1.1),
        v: p.random(),
        w: p.random(180, 460),
        h: p.random(40, 100),
        a: p.random(6, 15),
        ph: p.random(0, 6.283)
      });
    }
  }

  draw(prog, camY) {
    var p = this.p;
    var span = Math.max(p.height * 6, 3000);
    var base = camY * 0.62;

    p.push();
    p.noStroke();
    for (var i = 0; i < this.items.length; i++) {
      var c = this.items[i];
      var sy = ((c.v * span - base) % span + span) % span;
      if (sy < -220 || sy > p.height + 220) continue;

      var x = c.u * p.width + Math.sin(p.frameCount * 0.004 + c.ph) * 24;
      p.fill(176, 194, 232, c.a * (1 - 0.45 * prog));
      p.ellipse(x, sy, c.w, c.h);
    }
    p.pop();
  }
};

/* —— 云海：唯一的地面，也是唯一的失败线 —— */
WC.CloudSea = class CloudSea {
  constructor(p) {
    this.p = p;
    this.items = [];
    for (var i = 0; i < 30; i++) {
      this.items.push({
        u: p.random(-0.12, 1.12),
        w: p.random(110, 270),
        h: p.random(34, 80),
        dy: p.random(-14, 150),
        a: p.random(30, 80),
        ph: p.random(0, 6.283),
        sp: p.random(0.3, 0.9)
      });
    }
  }

  /**
   * danger = 0..1，越靠近云海越接近 1。
   * 云海会跟着"变烫"：光线更亮、更暖，这是给玩家的最后警告。
   */
  draw(camY, danger) {
    var p = this.p;
    var y0 = -camY;
    if (y0 > p.height + 340) return;

    var ctx = p.drawingContext;

    // 云层内部透上来的光
    var g = ctx.createLinearGradient(0, y0 - 100, 0, y0 + 70);
    g.addColorStop(0, "rgba(170,200,245,0)");
    g.addColorStop(0.55, "rgba(196,216,250," + (0.04 + 0.10 * danger).toFixed(3) + ")");
    g.addColorStop(1, "rgba(226,238,255," + (0.20 + 0.22 * danger).toFixed(3) + ")");

    var top = Math.max(-8, y0 - 100);
    ctx.fillStyle = g;
    ctx.fillRect(0, top, p.width, p.height - top + 12);

    // 云团
    p.push();
    p.noStroke();
    for (var i = 0; i < this.items.length; i++) {
      var c = this.items[i];
      var x = c.u * p.width + Math.sin(p.frameCount * 0.006 * c.sp + c.ph) * 26;
      var y = y0 + c.dy;
      var a = c.a * (0.55 + 0.45 * danger);

      p.fill(214, 230, 252, a);
      p.ellipse(x, y, c.w, c.h);
      p.fill(242, 249, 255, a * 0.55);
      p.ellipse(x - c.w * 0.18, y - c.h * 0.24, c.w * 0.55, c.h * 0.5);
    }
    p.pop();

    // 边界：一条发亮的水位线
    p.push();
    p.blendMode(ADD);
    p.strokeCap(p.ROUND);
    p.stroke(255, 244, 214, 16 + 30 * danger);
    p.strokeWeight(7);
    p.line(0, y0, p.width, y0);
    p.stroke(255, 250, 236, 34 + 76 * danger);
    p.strokeWeight(1.6);
    p.line(0, y0, p.width, y0);
    p.blendMode(BLEND);
    p.pop();
  }
};

/* —— 风的痕迹：一群会顺着风走的短线 ——
 * 没有它们，风场是"看不见"的，屏幕会像一张静止的图。
 */
WC.Streaks = class Streaks {
  constructor(p, field, n, camY) {
    this.p = p;
    this.field = field;
    this.items = [];
    for (var i = 0; i < n; i++) {
      var it = { x: 0, y: 0, px: 0, py: 0, life: 1, max: 1, a: p.random(18, 46) };
      this.respawn(it, camY);
      it.life = p.random(0, it.max);   // 错开出生时间，否则会一起闪
      this.items.push(it);
    }
  }

  respawn(it, camY) {
    var p = this.p;
    it.x = p.random(-20, p.width + 20);
    it.y = camY + p.random(-p.height * 0.35, p.height * 1.25);
    it.px = it.x;
    it.py = it.y;
    it.max = p.random(0.9, 2.6);
    it.life = it.max;
  }

  update(dt, camY) {
    var p = this.p;
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      it.px = it.x;
      it.py = it.y;

      var a = this.field.sample(it.x, it.y);
      it.x += a.vx * dt * 0.45;
      it.y += a.vy * dt * 0.45;
      it.life -= dt;

      if (it.life <= 0 ||
          it.y < camY - p.height * 0.5 || it.y > camY + p.height * 1.4 ||
          it.x < -40 || it.x > p.width + 40) {
        this.respawn(it, camY);
      }
    }
  }

  draw(camY) {
    var p = this.p;
    p.push();
    p.noFill();
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      var k = it.life / it.max;
      var fade = Math.min(1, k * 3) * Math.min(1, (1 - k) * 6);
      if (fade <= 0.01) continue;

      var sy = it.y - camY;
      p.stroke(198, 220, 255, it.a * fade);
      p.strokeWeight(1);
      p.line(it.px, it.py - camY, it.x, sy);
    }
    p.pop();
  }
};
