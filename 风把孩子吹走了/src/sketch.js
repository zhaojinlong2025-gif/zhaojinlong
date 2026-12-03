/* ============================================================
 * sketch.js —— 装配：把风、种子、光、天空接成一个游戏
 *
 * 三个状态：
 *   title  标题，种子在风里慢慢飘
 *   play   玩
 *   over   掉进云里，记分
 *
 * 相机的规则只有一句，但它就是整个游戏的紧张感来源：
 *   相机只往上，永不回退。
 * 所以你掉下去的时候，画面不会跟着你掉 —— 你会眼睁睁看着
 * 自己滑出屏幕底部，滑向那片发光的云。
 * ============================================================ */

var field, seed, sky, stars, farClouds, cloudSea, streaks, lights, sparks;

var camY = 0;          // 相机在世界坐标里的 y（只减不增）
var state = 'title';
var prog = 0;          // 难度 / 高度进度 0..1
var alt = 0;           // 本次到达过的最高像素
var lightScore = 0;
var bestAlt = 0;       // 历史最好成绩（米）
var shake = 0;
var muted = false;
var audioCtx = null;

/* ------------------------------------------------------------
 * 生命周期
 * ---------------------------------------------------------- */

function setup() {
  var w = Math.min(window.innerWidth - 2, 1280);
  var h = Math.min(window.innerHeight - 2, 880);

  var c = createCanvas(w, h);
  c.parent('stage');
  pixelDensity(Math.min(2, displayDensity()));

  textFont('Microsoft YaHei');
  noiseSeed(WC.CONFIG.seed);
  randomSeed(WC.CONFIG.seed);

  try {
    bestAlt = Number(window.localStorage.getItem('wc_best') || 0) || 0;
  } catch (e) {
    bestAlt = 0;
  }

  buildWorld();

  // 方便截图 / 演示：带上 ?demo=1 就直接开局
  if (location.search.indexOf('demo=1') >= 0) startGame();
}

function buildWorld() {
  var cfg = WC.CONFIG;

  field = new WC.Field(window, cfg);
  field.setHome(width / 2, -cfg.startAlt);   // 起飞点：湍流压平的那一小片温柔区
  seed = new WC.Seed(window, width / 2, -cfg.startAlt);
  camY = seed.y - height * WC.CONFIG.cameraY;

  sky = new WC.Sky(window);
  stars = new WC.Stars(window, 210);
  farClouds = new WC.FarClouds(window);
  cloudSea = new WC.CloudSea(window);
  streaks = new WC.Streaks(window, field, 70, camY);
  lights = new WC.Lights(window, field);
  sparks = new WC.Sparks(window);

  alt = 0;
  lightScore = 0;
  prog = 0;
  shake = 0;
}

function resetRun() {
  var cfg = WC.CONFIG;

  field.reset();
  field.setHome(width / 2, -cfg.startAlt);

  seed.reset(width / 2, -cfg.startAlt);
  camY = seed.y - height * WC.CONFIG.cameraY;

  lights.reset();
  sparks.items.length = 0;
  streaks = new WC.Streaks(window, field, 70, camY);

  alt = 0;
  lightScore = 0;
  prog = 0;
  shake = 0;
}

function startGame() {
  resetRun();
  state = 'play';
  unlockAudio();
  beep(392, 0.16, 0.035);
}

function gameOver() {
  state = 'over';
  shake = 12;

  var m = Math.floor(alt * WC.CONFIG.meterPerPixel);
  if (m > bestAlt) {
    bestAlt = m;
    try {
      window.localStorage.setItem('wc_best', String(m));
    } catch (e) {}
  }
  beep(160, 0.55, 0.05);
}

/* ------------------------------------------------------------
 * 每帧
 * ---------------------------------------------------------- */

function draw() {
  // 用真实时间步长，掉帧的时候物理不会变慢
  var dt = Math.min(deltaTime / 1000, 1 / 20);
  if (!(dt > 0)) dt = 1 / 60;

  if (state === 'play') updatePlay(dt);
  else updateTitle(dt);

  render();
}

function updateTitle(dt) {
  field.step(dt * 0.7);
  streaks.update(dt, cameraNow());
}

function updatePlay(dt) {
  var cfg = WC.CONFIG;

  field.step(dt);

  // 两种难度要分开：
  //   prog 只给画面上色用（天越黑 = 爬得越高），到 diffAlt 就到顶
  //   difficultyAt() 是给物理用的，过了 diffAlt 还会继续慢慢变难
  var h = Math.max(0, -seed.y);
  prog = WC.clamp(h / cfg.diffAlt, 0, 1);
  field.setDifficulty(WC.difficultyAt(h));

  seed.update(dt, readInput(), field);

  alt = Math.max(alt, -seed.y);

  // 相机只往上
  var want = seed.y - height * WC.CONFIG.cameraY;
  if (want < camY) camY += (want - camY) * Math.min(1, dt * 4.5);

  lights.update(dt, camY, seed, onCollect);
  streaks.update(dt, camY);
  sparks.update(dt);

  if (seed.y > 6) gameOver();
}

function onCollect(L) {
  lightScore += 1;
  seed.vy -= 58;                    // 光会轻轻托你一把
  sparks.burst(L.x, L.y, 14);
  beep(520 + Math.min(lightScore, 32) * 16, 0.12, 0.045);
  shake = Math.max(shake, 1.5);
}

function readInput() {
  var bank = 0;
  if (keyIsDown(65) || keyIsDown(37)) bank -= 1;   // A / ←
  if (keyIsDown(68) || keyIsDown(39)) bank += 1;   // D / →
  return { bank: bank, spread: keyIsDown(32) };    // 空格 = 张开
}

/* ------------------------------------------------------------
 * 画
 * ---------------------------------------------------------- */

function render() {
  push();
  if (shake > 0.25) translate(random(-shake, shake), random(-shake, shake));

  // 标题画面把镜头压低一点，让底下的云海露出来 —— 先给玩家看一眼悬崖
  var cam = cameraNow();

  sky.draw(prog);
  stars.draw(prog, cam);
  farClouds.draw(prog, cam);
  cloudSea.draw(cam, dangerLevel());
  field.draw(cam);
  streaks.draw(cam);
  lights.draw(cam);

  if (state === 'title') drawTitleSeed(cam);
  else seed.draw(seed.x, seed.y - cam, cam);

  sparks.draw(cam);
  pop();

  shake *= 0.88;

  drawVignette();

  if (location.search.indexOf('debug=1') >= 0) {
    push();
    noStroke();
    fill(255, 80, 80);
    textSize(18);
    textAlign(LEFT, TOP);
    text('lights=' + lights.items.length + ' state=' + state +
         ' camY=' + Math.round(camY) + ' seedY=' + Math.round(seed.y), 20, 20);
    pop();
  }

  if (state === 'play' || state === 'pause') drawHud();
  if (state === 'title') drawTitle();
  if (state === 'over') drawOver();
  if (state === 'pause') drawPause();
}

/** 越靠近云海越接近 1：云会亮起来、变暖，这是最后一次警告 */
function dangerLevel() {
  if (state !== 'play') return 0.18;
  return WC.clamp(1 - (-seed.y) / 300, 0, 1);
}

/** 标题画面用一只更低的镜头，让云海出现在屏幕下方 */
function cameraNow() {
  return state === 'title' ? -height * 0.94 : camY;
}

function drawTitleSeed(cam) {
  var open0 = seed.open;
  var vx0 = seed.vx, vy0 = seed.vy;

  seed.open = 0.45 + 0.4 * Math.sin(millis() * 0.0011);
  seed.vx = 9;
  seed.vy = 42;
  seed.draw(width / 2, height * 0.665 + Math.sin(millis() * 0.0009) * 9, cam, 1.9);

  seed.open = open0;
  seed.vx = vx0;
  seed.vy = vy0;
}

function drawVignette() {
  var ctx = drawingContext;

  var g = ctx.createRadialGradient(
    width / 2, height * 0.52, height * 0.36,
    width / 2, height * 0.52, height * 0.98
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.46)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // 快掉进云里时，屏幕边缘泛一点暖红
  var d = dangerLevel();
  if (d > 0.35) {
    var a = (d - 0.35) * 0.28;
    var g2 = ctx.createRadialGradient(
      width / 2, height * 1.02, height * 0.15,
      width / 2, height * 1.02, height * 1.05
    );
    g2.addColorStop(0, 'rgba(255,150,110,' + a.toFixed(3) + ')');
    g2.addColorStop(1, 'rgba(255,150,110,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
  }
}

/* ------------------------------------------------------------
 * 界面
 * ---------------------------------------------------------- */

function drawHud() {
  var m = Math.floor(alt * WC.CONFIG.meterPerPixel);

  push();
  noStroke();

  textAlign(LEFT, BOTTOM);
  fill(198, 214, 240, 120);
  textSize(12);
  text('高度 / 米', 32, height - 90);

  fill(255, 252, 240, 238);
  textSize(48);
  text(m, 30, height - 34);

  textAlign(RIGHT, BOTTOM);
  fill(198, 214, 240, 120);
  textSize(12);
  text('光', width - 32, height - 90);

  fill(255, 226, 160, 236);
  textSize(30);
  text(lightScore, width - 32, height - 34);

  fill(178, 196, 228, 92);
  textSize(12);
  text('最佳 ' + bestAlt + ' 米', width - 32, height - 116);

  pop();
}

function drawTitle() {
  push();
  noStroke();
  fill(4, 6, 14, 92);
  rect(0, 0, width, height);

  textAlign(CENTER, CENTER);

  fill(255, 250, 238, 242);
  textSize(52);
  text('风把孩子吹走了', width / 2, height * 0.22);

  fill(214, 226, 250, 148);
  textSize(15);
  text('你是一颗蒲公英种子。你飞不了，只能借风。', width / 2, height * 0.22 + 52);

  var items = [
    ['空格', '按住 = 张开绒毛，吃住上升气流'],
    ['A / D', '侧身，换一点横向速度'],
    ['松开', '收拢，掉得快，也转得动']
  ];
  var y0 = height * 0.42;

  for (var i = 0; i < items.length; i++) {
    var yy = y0 + i * 36;

    textAlign(RIGHT, CENTER);
    fill(255, 226, 160, 205);
    textSize(15);
    text(items[i][0], width / 2 - 16, yy);

    textAlign(LEFT, CENTER);
    fill(220, 231, 252, 158);
    textSize(14);
    text(items[i][1], width / 2 + 16, yy);
  }

  var pulse = 0.62 + 0.38 * Math.sin(millis() * 0.005);
  textAlign(CENTER, CENTER);
  fill(255, 250, 235, 255 * pulse);
  textSize(17);
  text('按 空格 起飞', width / 2, height * 0.855);

  pop();
}

function drawOver() {
  var m = Math.floor(alt * WC.CONFIG.meterPerPixel);

  push();
  noStroke();
  fill(4, 6, 14, 150);
  rect(0, 0, width, height);

  textAlign(CENTER, CENTER);

  fill(255, 236, 200, 240);
  textSize(38);
  text('掉进云里了', width / 2, height * 0.30);

  fill(255, 252, 240, 240);
  textSize(64);
  text(m, width / 2, height * 0.44);

  fill(198, 214, 240, 140);
  textSize(13);
  text('米', width / 2, height * 0.44 + 46);

  fill(255, 226, 160, 220);
  textSize(17);
  text('光 × ' + lightScore, width / 2, height * 0.56);

  fill(178, 196, 228, 120);
  textSize(13);
  text('最好成绩 ' + bestAlt + ' 米', width / 2, height * 0.56 + 34);

  var pulse = 0.65 + 0.35 * Math.sin(millis() * 0.005);
  fill(255, 250, 235, 255 * pulse);
  textSize(16);
  text('按 R 再飞一次', width / 2, height * 0.75);

  pop();
}

function drawPause() {
  push();
  noStroke();
  fill(4, 6, 14, 130);
  rect(0, 0, width, height);
  textAlign(CENTER, CENTER);
  fill(255, 250, 238, 230);
  textSize(26);
  text('风停了', width / 2, height * 0.5 - 10);
  fill(190, 206, 236, 130);
  textSize(13);
  text('按 P 继续', width / 2, height * 0.5 + 30);
  pop();
}

/* ------------------------------------------------------------
 * 输入
 * ---------------------------------------------------------- */

function keyPressed() {
  if (key === 'm' || key === 'M') {
    muted = !muted;
    return false;
  }

  if (state === 'title' && (key === ' ' || keyCode === ENTER)) {
    startGame();
    return false;
  }

  if (state === 'play' && (key === 'p' || key === 'P' || keyCode === ESCAPE)) {
    state = 'pause';
    return false;
  }

  if (state === 'pause' && (key === ' ' || key === 'p' || key === 'P')) {
    state = 'play';
    return false;
  }

  if (state === 'over' && (key === 'r' || key === 'R' || key === ' ')) {
    startGame();
    return false;
  }

  // 空格和方向键不该滚动页面
  if (key === ' ' || keyCode === 37 || keyCode === 39) return false;

  return true;
}

function windowResized() {
  var w = Math.min(window.innerWidth - 2, 1280);
  var h = Math.min(window.innerHeight - 2, 880);
  resizeCanvas(w, h);

  if (seed) camY = Math.min(camY, seed.y - height * WC.CONFIG.cameraY);
}

/* ------------------------------------------------------------
 * 声音：一个极简的 WebAudio，够用了
 * ---------------------------------------------------------- */

function unlockAudio() {
  try {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) {}
}

function beep(freq, dur, vol) {
  if (muted) return;
  try {
    unlockAudio();
    if (!audioCtx) return;

    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;

    var t = audioCtx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  } catch (e) {}
}
