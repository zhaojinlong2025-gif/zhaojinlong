/* ============================================================
 * seed.js —— 这颗种子本身
 *
 * 整个游戏的操作手感就压缩在 update() 的四个式子里：
 *
 *   1. 空气阻力   v += -k * (v - 风) * dt
 *      这是"你"和"风"之间唯一的连接。k 大（张开绒毛）你就跟着风走，
 *      k 小（收拢）风就几乎抓不住你。
 *
 *   2. 重力       v += g * dt
 *      阻力越大，终端速度越低。所以张开 = 慢慢飘下来，收拢 = 直坠。
 *
 *   3. 侧身       vx += 输入 * steer * (1 - 0.32 * 张开度) * dt
 *      张开时绒毛像伞，转不动；收拢时像标枪，转得飞快。
 *      这个 0.32 就是"轻 / 重"两种状态的性格差。
 *
 *   4. 一点点抖动
 *      纯物理会显得像在轨道上滑动，加一点风里"活着"的味道。
 *
 * 注意：这里没有"推力"。你永远不能往前飞，只能借风。
 * 这是整个设计的地基 —— 玩家要学的不是操作，是读风。
 * ============================================================ */

WC.Seed = class Seed {
  constructor(p, x, y) {
    this.p = p;
    this.reset(x, y);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.open = 1;          // 0 = 收拢，1 = 张开
    this.trail = [];
    this.wob = Math.random() * 6.283;
  }

  update(dt, input, field) {
    var c = WC.CONFIG;

    // 张开 / 收拢是一个平滑过渡，不是瞬间切换
    var target = input.spread ? 1 : 0;
    this.open += (target - this.open) * Math.min(1, dt * c.openSpeed);

    var k = WC.lerp(c.dragTuck, c.dragOpen, this.open);
    var air = field.sample(this.x, this.y);

    // 1 + 2：阻力与重力
    this.vx += -k * (this.vx - air.vx) * dt;
    this.vy += -k * (this.vy - air.vy) * dt;
    this.vy += c.gravity * dt;

    // 3：侧身
    this.vx += input.bank * c.steer * (1 - 0.32 * this.open) * dt;

    // 4：活着
    this.wob += dt * 2.4;
    this.vx += Math.sin(this.wob) * 5 * dt;

    // 限速
    var sp = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (sp > c.maxSpeed) {
      this.vx *= c.maxSpeed / sp;
      this.vy *= c.maxSpeed / sp;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // 左右边界：撞上一堵看不见的风墙，轻轻弹回来
    if (this.x < 10) {
      this.x = 10;
      if (this.vx < 0) this.vx *= -0.3;
    }
    if (this.x > this.p.width - 10) {
      this.x = this.p.width - 10;
      if (this.vx > 0) this.vx *= -0.3;
    }

    // 轨迹
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 34) this.trail.shift();
  }

  /**
   * 画种子。sx / sy 是屏幕坐标。
   * 绒毛永远朝向"运动的反方向"—— 就像羽毛球，头在前，羽毛在后。
   */
  draw(sx, sy, camY, scale) {
    var p = this.p;

    // —— 轨迹 ——
    p.push();
    p.noFill();
    for (var i = 1; i < this.trail.length; i++) {
      var a = i / this.trail.length;
      var t0 = this.trail[i - 1];
      var t1 = this.trail[i];
      p.stroke(255, 246, 214, 52 * a * a);
      p.strokeWeight(1.8 * a + 0.2);
      p.line(t0.x, t0.y - camY, t1.x, t1.y - camY);
    }
    p.pop();

    // —— 朝向 ——
    var ang;
    if (this.vx * this.vx + this.vy * this.vy < 4) {
      ang = -Math.PI / 2;          // 几乎不动时，绒毛朝上
    } else {
      ang = Math.atan2(-this.vy, -this.vx);
    }

    var open = this.open;
    var spread = WC.lerp(0.30, 1.30, open);   // 半张角：收拢时几乎是一束，张开时是一把伞
    var len = WC.lerp(16, 48, open);
    var n = 13;

    p.push();
    p.translate(sx, sy);
    p.scale(scale || 1);
    p.rotate(ang);


    // 绒毛：一根一根，从身体向后张开。
    // 中间点向外张（aa * 1.2），绒毛才会像伞骨一样散开，
    // 全部向内收的话会糊成一顶"灯罩"。
    p.noFill();
    p.stroke(255, 249, 230, 175 + 70 * open);
    p.strokeWeight(1);
    for (var j = 0; j < n; j++) {
      var aa = WC.lerp(-spread, spread, j / (n - 1));
      var ex = Math.cos(aa) * len + 3;
      var ey = Math.sin(aa) * len;
      var mx = Math.cos(aa * 1.2) * len * 0.48 + 2;
      var my = Math.sin(aa * 1.2) * len * 0.48;

      p.beginShape();
      p.vertex(2, 0);
      p.vertex(mx, my);
      p.vertex(ex, ey);
      p.endShape();

      // 张开的尖端有一颗小露珠
      if (open > 0.5) {
        p.strokeWeight(2.4);
        p.stroke(255, 252, 238, 220);
        p.point(ex, ey);
        p.stroke(255, 249, 230, 175 + 70 * open);
        p.strokeWeight(1);
      }
    }

    // 种子本体：小小一颗，挂在伞下面
    p.noStroke();
    p.fill(250, 238, 206);
    p.ellipse(1, 0, 9, 5);
    p.fill(255, 255, 250, 200);
    p.ellipse(1.6, -1.1, 3.4, 1.8);

    p.pop();
  }
};
