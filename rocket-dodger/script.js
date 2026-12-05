"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;

const ui = {
  level: document.getElementById("levelValue"), score: document.getElementById("scoreValue"),
  high: document.getElementById("highValue"), time: document.getElementById("timeValue"),
  startScreen: document.getElementById("startScreen"), levelScreen: document.getElementById("levelScreen"),
  gameOverScreen: document.getElementById("gameOverScreen"), pauseScreen: document.getElementById("pauseScreen"),
  countdown: document.getElementById("countdown")
};

const goScreen = document.getElementById("goScreen");

let level = 1;
let score = 0;
let highScore = Number(localStorage.getItem("rocketDodgerHighScore") || 0);
let running = false;
let paused = false;
let gameEnded = false;
let frameId = 0;
let lastTime = 0;
let elapsed = 0;
let remaining = 45;
let timerAccumulator = 0;
let spawnTimer = 0;
let obstacles = [];
let mysteries = [];
let particles = [];
let mysteryTimer = 5;
let keys = {};
let audioCtx = null;
let musicNodes = [];
let musicTimer = null;

const rocket = { x: W / 2, y: H - 82, w: 54, h: 82, vx: 0, tilt: 0, invulnerable: 0 };

const stars = Array.from({ length: 150 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  r: Math.random() * 1.5 + .25,
  speed: Math.random() * 18 + 8,
  alpha: Math.random() * .65 + .35
}));

ui.high.textContent = highScore;

function initAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
}

function tone(freq, duration = .12, type = "sine", volume = .05, delay = 0) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function startMusic() {
  initAudio();
  stopMusic();
  let beat = 0;
  const notes = [110, 110, 146.8, 110, 164.8, 146.8, 130.8, 98];
  musicTimer = setInterval(() => {
    if (!running || paused || !audioCtx) return;
    tone(notes[beat++ % notes.length], .18, "triangle", .018);
  }, level === 1 ? 480 : 300);
}

function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}

function formatTime(value) {
  const safe = Math.max(0, Math.ceil(value));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function resetMission(nextLevel = level) {
  level = nextLevel;
  score = 0;
  remaining = level === 1 ? 45 : 60;
  elapsed = 0;
  timerAccumulator = 0;
  spawnTimer = 0;
  obstacles = [];
  mysteries = [];
  particles = [];
  rocket.x = W / 2;
  rocket.y = H - 82;
  rocket.vx = 0;
  rocket.tilt = 0;
  gameEnded = false;
  paused = false;
  ui.level.textContent = level;
  ui.score.textContent = "0";
  ui.time.textContent = formatTime(remaining);
}

function countdownAndStart() {
  resetMission(level);
  initAudio();
  running = false;
  goScreen.classList.add("visible");
}

function beginGame() {
  goScreen.classList.remove("visible");
  tone(660, .22, "square", .06);
  running = true;
  paused = false;
  lastTime = performance.now();
  startMusic();
  cancelAnimationFrame(frameId);
  frameId = requestAnimationFrame(loop);
}

function spawnObstacle() {
  const levelScale = level === 1 ? 1 : 1.42;
  const meteor = Math.random() < (level === 1 ? .25 : .38);
  const r = meteor ? 20 + Math.random() * 20 : 24 + Math.random() * 25;
  const xMargin = r + 10;
  const x = xMargin + Math.random() * (W - xMargin * 2);
  let vx = 0;
  if (level === 2 && Math.random() < .55) vx = (Math.random() < .5 ? -1 : 1) * (25 + Math.random() * 55);
  obstacles.push({
    x, y: -r * 2,
    r,
    vx,
    vy: (level === 1 ? 105 : 170) * levelScale + Math.random() * (level === 1 ? 70 : 105),
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - .5) * 2.2,
    meteor,
    craterSeed: Math.random() * 10,
    scored: false,
    glow: Math.random() * 10
  });
}

function spawnMystery() {
  const r = 20;
  mysteries.push({
    x: r + 25 + Math.random() * (W - r * 2 - 50),
    y: -r * 2,
    r,
    vy: level === 1 ? 92 : 145,
    vx: level === 2 ? (Math.random() - .5) * 80 : 0,
    angle: 0,
    type: Math.random() < .55 ? "star" : "gem",
    pulse: Math.random() * Math.PI * 2
  });
}

function update(dt) {
  elapsed += dt;
  timerAccumulator += dt;
  if (timerAccumulator >= 1) {
    timerAccumulator -= 1;
    remaining--;
    ui.time.textContent = formatTime(remaining);
  }

  stars.forEach(star => {
    star.y += star.speed * dt * (level === 1 ? 1 : 1.35);
    if (star.y > H) { star.y = -3; star.x = Math.random() * W; }
  });

  const acceleration = 1800;
  const maxSpeed = level === 1 ? 410 : 470;
  if (keys.ArrowLeft || keys.KeyA) rocket.vx -= acceleration * dt;
  if (keys.ArrowRight || keys.KeyD) rocket.vx += acceleration * dt;
  if (!keys.ArrowLeft && !keys.KeyA && !keys.ArrowRight && !keys.KeyD) rocket.vx *= Math.pow(.001, dt);
  rocket.vx = Math.max(-maxSpeed, Math.min(maxSpeed, rocket.vx));
  rocket.x += rocket.vx * dt;
  rocket.x = Math.max(34, Math.min(W - 34, rocket.x));
  rocket.tilt += ((rocket.vx / maxSpeed * .28) - rocket.tilt) * Math.min(1, dt * 10);

  if (Math.random() < .85) {
    particles.push({ x: rocket.x + (Math.random() - .5) * 12, y: rocket.y + 38, vx: (Math.random() - .5) * 30, vy: 160 + Math.random() * 100, life: .35 + Math.random() * .25, maxLife: .6, r: 3 + Math.random() * 4, color: Math.random() < .5 ? "#54efff" : "#ff9d3d" });
  }
  particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; });
  particles = particles.filter(p => p.life > 0);

  spawnTimer -= dt;
  mysteryTimer -= dt;
  if (spawnTimer <= 0) {
    spawnObstacle();
    if (level === 2 && elapsed > 12 && Math.random() < .22) spawnObstacle();
    const difficulty = level === 1 ? 1.18 - Math.min(.45, elapsed / 170) : .72 - Math.min(.28, elapsed / 180);
    spawnTimer = difficulty + Math.random() * (level === 1 ? .45 : .28);
  }
  if (mysteryTimer <= 0) {
    spawnMystery();
    mysteryTimer = level === 1 ? 8 + Math.random() * 5 : 6 + Math.random() * 4;
  }

  for (const m of mysteries) {
    m.y += m.vy * dt;
    m.x += m.vx * dt;
    m.angle += dt * 1.8;
    m.pulse += dt * 3;
    if (m.x < m.r || m.x > W - m.r) m.vx *= -1;

    const dx = m.x - rocket.x;
    const dy = m.y - (rocket.y - 4);
    if (dx * dx + dy * dy < (m.r + 30) * (m.r + 30)) {
      score += 5;
      ui.score.textContent = score;
      if (score > highScore) {
        highScore = score;
        localStorage.setItem("rocketDodgerHighScore", highScore);
        ui.high.textContent = highScore;
      }
      tone(660, .08, "triangle", .06);
      tone(990, .14, "sine", .05, .08);
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        particles.push({ x: m.x, y: m.y, vx: Math.cos(a) * (70 + Math.random() * 100), vy: Math.sin(a) * (70 + Math.random() * 100), life: .45 + Math.random() * .45, maxLife: .9, r: 2 + Math.random() * 4, color: m.type === "star" ? "#ffe36e" : "#72f4ff" });
      }
      m.collected = true;
    }
  }
  mysteries = mysteries.filter(m => !m.collected && m.y < H + m.r * 2);

  for (const o of obstacles) {
    o.x += o.vx * dt;
    o.y += o.vy * dt;
    o.angle += o.spin * dt;
    if (o.x < o.r || o.x > W - o.r) o.vx *= -1;

    if (!o.scored && o.y - o.r > rocket.y + rocket.h / 2) {
      o.scored = true;
      score++;
      ui.score.textContent = score;
      if (score > highScore) {
        highScore = score;
        localStorage.setItem("rocketDodgerHighScore", highScore);
        ui.high.textContent = highScore;
      }
      tone(880, .06, "sine", .025);
    }

    const dx = o.x - rocket.x;
    const dy = o.y - (rocket.y - 4);
    const collisionRadius = o.r * .78 + 20;
    if (dx * dx + dy * dy < collisionRadius * collisionRadius) {
      explode();
      gameOver();
      return;
    }
  }
  obstacles = obstacles.filter(o => o.y < H + o.r * 2);

  if (remaining <= 0) levelComplete();
}

let backgroundTheme = "blue";

const themePalettes = {
  blue: ["#07112d", "#0b1a3e", "#06101f"],
  purple: ["#16082d", "#34205e", "#0d0924"],
  red: ["#2b0913", "#5a1c32", "#120812"],
  green: ["#061e20", "#124a43", "#071513"]
};

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  const palette = themePalettes[backgroundTheme];
  gradient.addColorStop(0, palette[0]);
  gradient.addColorStop(.55, palette[1]);
  gradient.addColorStop(1, palette[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  for (const star of stars) {
    ctx.globalAlpha = star.alpha;
    ctx.fillStyle = star.r > 1.3 ? "#bfefff" : "#ffffff";
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = level === 2 ? .12 : .08;
  ctx.strokeStyle = "#6daeff";
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const y = H - 30 - i * 38;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(W * .3, y - 20, W * .7, y + 20, W, y - 5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawObstacle(o) {
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.angle);
  if (o.meteor) {
    const glow = ctx.createRadialGradient(-o.r * .2, -o.r * .2, 2, 0, 0, o.r * 1.2);
    glow.addColorStop(0, "#ffda86");
    glow.addColorStop(.45, "#ec742f");
    glow.addColorStop(.8, "#993924");
    glow.addColorStop(1, "#48233a");
    ctx.fillStyle = glow;
    ctx.shadowColor = "#ff7a35";
    ctx.shadowBlur = 18;
  } else {
    const rock = ctx.createRadialGradient(-o.r * .35, -o.r * .35, 2, 0, 0, o.r);
    rock.addColorStop(0, "#cad3b0");
    rock.addColorStop(.35, "#8b8e7d");
    rock.addColorStop(.75, "#555b61");
    rock.addColorStop(1, "#252d3e");
    ctx.fillStyle = rock;
    ctx.shadowColor = "#91a9c6";
    ctx.shadowBlur = 8;
  }

  ctx.beginPath();
  const points = 9;
  for (let i = 0; i < points; i++) {
    const a = i / points * Math.PI * 2;
    const noise = .78 + (((i * 17 + Math.floor(o.craterSeed)) % 7) / 20);
    const px = Math.cos(a) * o.r * noise;
    const py = Math.sin(a) * o.r * noise;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.globalAlpha = .55;
  ctx.fillStyle = "#323a43";
  ctx.beginPath(); ctx.ellipse(-o.r * .25, -o.r * .1, o.r * .16, o.r * .1, .5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(o.r * .25, o.r * .25, o.r * .12, o.r * .16, -.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawMystery(m) {
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(m.angle);
  const pulse = 1 + Math.sin(m.pulse) * .12;
  ctx.scale(pulse, pulse);
  ctx.shadowColor = m.type === "star" ? "#ffe36e" : "#72f4ff";
  ctx.shadowBlur = 24;
  ctx.fillStyle = m.type === "star" ? "#ffe36e" : "#72f4ff";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;

  if (m.type === "star") {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 === 0 ? m.r : m.r * .48;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -m.r);
    ctx.lineTo(m.r * .72, 0);
    ctx.lineTo(0, m.r);
    ctx.lineTo(-m.r * .72, 0);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawRocket() {
  ctx.save();
  ctx.translate(rocket.x, rocket.y);
  ctx.rotate(rocket.tilt);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const flame = ctx.createLinearGradient(0, 25, 0, 72);
  flame.addColorStop(0, "#fff8b5");
  flame.addColorStop(.35, "#54efff");
  flame.addColorStop(1, "rgba(74, 98, 255, 0)");
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.moveTo(-13, 31);
  ctx.quadraticCurveTo(0, 84 + Math.random() * 12, 13, 31);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#dcecff";
  ctx.strokeStyle = "#73a7db";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -44);
  ctx.bezierCurveTo(25, -20, 27, 15, 15, 37);
  ctx.lineTo(-15, 37);
  ctx.bezierCurveTo(-27, 15, -25, -20, 0, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ef3d58";
  ctx.beginPath(); ctx.moveTo(-24, 13); ctx.lineTo(-38, 43); ctx.lineTo(-14, 35); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(24, 13); ctx.lineTo(38, 43); ctx.lineTo(14, 35); ctx.closePath(); ctx.fill();

  ctx.fillStyle = "#6de6ff";
  ctx.shadowColor = "#69dfff";
  ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(0, -7, 11, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#16315d";
  ctx.beginPath(); ctx.arc(3, -10, 7, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = "#ffc85a";
  ctx.beginPath(); ctx.moveTo(-13, 36); ctx.lineTo(13, 36); ctx.lineTo(9, 50); ctx.lineTo(-9, 50); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawParticles() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  particles.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}

function explode(x = rocket.x, y = rocket.y) {
  tone(90, .45, "sawtooth", .09);
  tone(55, .5, "square", .05, .05);
  for (let i = 0; i < 50; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 260;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .5 + Math.random() * .8, maxLife: 1.3, r: 2 + Math.random() * 7, color: Math.random() < .5 ? "#ffad43" : "#54efff" });
  }
}

function draw() {
  drawBackground();
  obstacles.forEach(drawObstacle);
  mysteries.forEach(drawMystery);
  drawRocket();
  drawParticles();
}

function loop(now) {
  if (!running || paused) return;
  const dt = Math.min(.033, (now - lastTime) / 1000 || 0);
  lastTime = now;
  update(dt);
  draw();
  if (running && !paused) frameId = requestAnimationFrame(loop);
}

function levelComplete() {
  if (!running) return;
  running = false;
  stopMusic();
  tone(523, .15, "square", .05); tone(659, .15, "square", .05, .15); tone(784, .25, "square", .05, .3);
  if (level === 1) {
    document.getElementById("levelTitle").textContent = "LEVEL 1 CLEAR";
    document.getElementById("levelMessage").textContent = `Great flying! Score: ${score}. The asteroid field is next.`;
    document.getElementById("nextBtn").textContent = "ENTER LEVEL 2";
  } else {
    document.getElementById("levelTitle").textContent = "MISSION ACCOMPLISHED";
    document.getElementById("levelMessage").textContent = `You conquered the galaxy! Final score: ${score}.`;
    document.getElementById("nextBtn").textContent = "PLAY AGAIN";
  }
  ui.levelScreen.classList.add("visible");
  draw();
}

function gameOver() {
  if (!running) return;
  running = false;
  stopMusic();
  document.getElementById("finalScore").textContent = score;
  setTimeout(() => ui.gameOverScreen.classList.add("visible"), 450);
}

function togglePause() {
  if (!running) return;
  paused = !paused;
  if (paused) {
    stopMusic();
    ui.pauseScreen.classList.add("visible");
  } else {
    ui.pauseScreen.classList.remove("visible");
    startMusic();
    lastTime = performance.now();
    frameId = requestAnimationFrame(loop);
  }
}

function restart() {
  stopMusic();
  ui.levelScreen.classList.remove("visible");
  ui.gameOverScreen.classList.remove("visible");
  ui.pauseScreen.classList.remove("visible");
  resetMission(level);
  countdownAndStart();
}

window.addEventListener("keydown", e => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === "Escape" || e.code === "KeyP") togglePause();
});
window.addEventListener("keyup", e => { keys[e.code] = false; });
window.addEventListener("blur", () => {
  if (running && !paused) togglePause();
});

function bindHold(id, code) {
  const button = document.getElementById(id);
  const press = e => { e.preventPreventDefault; keys[code] = true; };
  button.addEventListener("pointerdown", e => { e.preventDefault(); button.setPointerCapture(e.pointerId); keys[code] = true; });
  button.addEventListener("pointerup", () => { keys[code] = false; });
  button.addEventListener("pointercancel", () => { keys[code] = false; });
  button.addEventListener("lostpointercapture", () => { keys[code] = false; });
}
bindHold("leftBtn", "ArrowLeft");
bindHold("rightBtn", "ArrowRight");

document.getElementById("startBtn").addEventListener("click", () => {
  ui.startScreen.classList.remove("visible");
  countdownAndStart();
});
document.getElementById("nextBtn").addEventListener("click", () => {
  ui.levelScreen.classList.remove("visible");
  level = level === 1 ? 2 : 1;
  countdownAndStart();
});
document.getElementById("gameOverRestart").addEventListener("click", restart);
document.getElementById("pauseBtn").addEventListener("click", togglePause);
document.getElementById("resumeBtn").addEventListener("click", togglePause);
document.getElementById("restartBtn").addEventListener("click", restart);
document.getElementById("goBtn").addEventListener("click", beginGame);

document.querySelectorAll(".theme-dot").forEach(button => {
  button.addEventListener("click", () => {
    backgroundTheme = button.dataset.theme;
    document.querySelectorAll(".theme-dot").forEach(dot => dot.classList.remove("active"));
    button.classList.add("active");
    localStorage.setItem("rocketDodgerTheme", backgroundTheme);
    draw();
  });
});

backgroundTheme = localStorage.getItem("rocketDodgerTheme") || "blue";
const savedThemeButton = document.querySelector(`.theme-dot[data-theme="${backgroundTheme}"]`);
if (savedThemeButton) {
  document.querySelectorAll(".theme-dot").forEach(dot => dot.classList.remove("active"));
  savedThemeButton.classList.add("active");
}

resetMission(1);
draw();
