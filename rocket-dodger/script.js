"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const frame = document.getElementById("gameFrame");

const scoreEl = document.getElementById("score");
const bestScoreEl = document.getElementById("bestScore");
const heartsEl = document.getElementById("hearts");
const statusText = document.getElementById("statusText");
const difficultyText = document.getElementById("difficultyText");
const startOverlay = document.getElementById("startOverlay");
const pauseOverlay = document.getElementById("pauseOverlay");
const gameOverOverlay = document.getElementById("gameOverOverlay");
const finalScoreEl = document.getElementById("finalScore");
const newBestEl = document.getElementById("newBest");
const pauseButton = document.getElementById("pauseButton");
const pauseIcon = document.getElementById("pauseIcon");
const levelEl = document.getElementById("levelDisplay");
const timerEl = document.getElementById("countdownTimer");

let bestScore = Number(localStorage.getItem("rocketDodgerBest") || 0);
let gameState = "ready";
let lastTime = 0;
let elapsed = 0;
let score = 0;
let shake = 0;
let spawnTimer = 0;
let invulnerable = 0;

const world = { width: 960, height: 540 };
let canvasScale = 1;
let canvasOffsetX = 0;
let canvasOffsetY = 0;
let renderDpr = 1;

const keys = { left: false, right: false, up: false, down: false };

const stars = Array.from({ length: 210 }, (_, i) => {
  const layer = i % 3;
  const speed = layer === 0 ? 10 + (i % 6) * 3 : layer === 1 ? 24 + (i % 8) * 4 : 48 + (i % 10) * 5;
  return {
    x: (i * 83.7 + (i % 11) * 19) % world.width,
    y: (i * 47.3 + (i % 13) * 11) % world.height,
    size: layer === 0 ? 0.55 + (i % 2) * 0.18 : layer === 1 ? 0.9 + (i % 3) * 0.18 : 1.35 + (i % 4) * 0.24,
    speed,
    alpha: layer === 0 ? 0.20 + (i % 5) * 0.05 : layer === 1 ? 0.38 + (i % 4) * 0.08 : 0.55 + (i % 3) * 0.12,
    layer,
    twinkle: (i * 0.73) % (Math.PI * 2),
    tint: i % 9 === 0 ? "#9defff" : i % 13 === 0 ? "#d7c2ff" : "#edf3ff"
  };
});

const nebulae = [
  { x: 180, y: 150, r: 190, speed: 3.2, phase: 0.2, color: [68, 92, 170] },
  { x: 760, y: 390, r: 220, speed: 2.1, phase: 1.7, color: [133, 74, 145] },
  { x: 560, y: 80, r: 130, speed: 4.0, phase: 3.1, color: [44, 142, 158] }
];

const dust = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 131.3) % world.width,
  y: (i * 73.8) % world.height,
  radius: 18 + (i % 6) * 9,
  speed: 5 + (i % 5) * 2,
  alpha: 0.018 + (i % 4) * 0.006
}));

const player = { x: world.width / 2, y: world.height - 70, w: 44, h: 32, speed: 290, health: 3, angle: 0, vx: 0, vy: 0 };
let obstacles = [];
let particles = [];
let exhaustParticles = [];
let collectibles = [];
let collectibleTimer = 2.4;

bestScoreEl.textContent = formatScore(bestScore);

const missions = {
  1: { name: "TRAINING MISSION", duration: 45, speed: 1, spawn: 0.95, meteor: false },
  2: { name: "ADVANCED MISSION", duration: 60, speed: 1.28, spawn: 0.58, meteor: true }
};
let currentLevel = 1;
let countdownToken = 0;

const levelCompleteOverlay = document.getElementById("levelCompleteOverlay");
const countdownOverlay = document.getElementById("countdownOverlay");
const countdownText = document.getElementById("countdownText");
const levelCompleteScore = document.getElementById("levelCompleteScore");
const levelCompleteTitle = document.getElementById("levelCompleteTitle");

function formatScore(value) {
  return String(Math.floor(value)).padStart(4, "0");
}

function formatTime(seconds) {
  const safeSeconds = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function resizeCanvas() {
  const rect = frame.getBoundingClientRect();
  renderDpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(rect.width * renderDpr));
  canvas.height = Math.max(1, Math.round(rect.height * renderDpr));
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;

  const worldAspect = world.width / world.height;
  const frameAspect = rect.width / rect.height;

  if (frameAspect > worldAspect) {
    canvasScale = (rect.height * renderDpr) / world.height;
    canvasOffsetX = (canvas.width - world.width * canvasScale) / 2;
    canvasOffsetY = 0;
  } else {
    canvasScale = (rect.width * renderDpr) / world.width;
    canvasOffsetX = 0;
    canvasOffsetY = (canvas.height - world.height * canvasScale) / 2;
  }

  ctx.setTransform(canvasScale, 0, 0, canvasScale, canvasOffsetX, canvasOffsetY);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
}

function resetGame(level = currentLevel) {
  currentLevel = level;
  player.x = world.width / 2;
  player.y = world.height - 70;
  player.vx = 0;
  player.vy = 0;
  player.health = 3;
  player.angle = 0;
  obstacles = [];
  particles = [];
  exhaustParticles = [];
  collectibles = [];
  collectibleTimer = 2.4;
  elapsed = 0;
  score = 0;
  spawnTimer = 0.7;
  invulnerable = 0;
  shake = 0;
  updateHealth();
  scoreEl.textContent = "0000";
  difficultyText.textContent = `${missions[currentLevel].name} // ${currentLevel === 1 ? "CRUISE" : "EXTREME"}`;
  statusText.textContent = missions[currentLevel].name;
  levelEl.textContent = String(currentLevel).padStart(2, "0");
  timerEl.textContent = formatTime(missions[currentLevel].duration);
}

function startGame(level = currentLevel) {
  initAudio(); playSound("button");
  resetGame(level);
  countdownToken++;
  const token = countdownToken;
  gameState = "countdown";
  startOverlay.classList.add("hidden");
  gameOverOverlay.classList.add("hidden");
  levelCompleteOverlay.classList.add("hidden");
  pauseOverlay.classList.add("hidden");
  countdownOverlay.classList.remove("hidden");
  countdownText.textContent = "3";
  countdownText.className = "count-pop";
  pauseIcon.textContent = "Ⅱ";
  stopMusic();

  let count = 3;
  tone(495, 0.09, "sine", 0.03);
  const countdown = setInterval(() => {
    if (token !== countdownToken) { clearInterval(countdown); return; }
    if (gameState === "paused" || gameState === "countdownPaused") return;
    count--;
    if (count > 0) {
      countdownText.textContent = String(count);
      countdownText.className = "";
      void countdownText.offsetWidth;
      countdownText.className = "count-pop";
      tone(440 + count * 55, 0.09, "sine", 0.03);
    } else {
      countdownText.textContent = "GO!";
      countdownText.className = "go-pop";
      playSound("go");
      clearInterval(countdown);
      setTimeout(() => {
        if (token === countdownToken && gameState === "countdown") {
          countdownOverlay.classList.add("hidden");
          gameState = "playing";
          lastTime = performance.now();
          startMusic();
        }
      }, 700);
    }
  }, 1000);
}

function completeLevel() {
  if (gameState !== "playing") return;
  gameState = "levelComplete";
  stopMusic();
  playSound("levelup");
  levelCompleteScore.textContent = formatScore(score);
  if (currentLevel === 1 && score > bestScore) {
    bestScore = score;
    newBestEl.classList.remove("hidden");
    localStorage.setItem("rocketDodgerBest", String(bestScore));
  } else {
    newBestEl.classList.add("hidden");
  }
  setTimeout(() => {
    levelCompleteOverlay.classList.remove("hidden");
    levelCompleteTitle.textContent = missions[currentLevel].name;
  }, 500);
}

function endGame() {
  if (gameState === "gameover") return;
  gameState = "gameover";
  stopMusic();
  playSound("explosion");
  setTimeout(() => {
    gameOverOverlay.classList.remove("hidden");
    finalScoreEl.textContent = formatScore(score);
    if (score > bestScore) {
      bestScore = score;
      bestScoreEl.textContent = formatScore(bestScore);
      newBestEl.classList.remove("hidden");
      localStorage.setItem("rocketDodgerBest", String(bestScore));
    } else {
      newBestEl.classList.add("hidden");
    }
  }, 500);
}

function updateHealth() {
  heartsEl.innerHTML = "";
  for (let i = 0; i < player.health; i++) {
    const heart = document.createElement("div");
    heart.className = "heart";
    heart.style.width = "24px";
    heart.style.height = "24px";
    heart.style.backgroundColor = i % 2 === 0 ? "#ff4d4d" : "#ff9999";
    heart.style.borderRadius = "50%";
    heart.style.display = "inline-block";
    heart.style.margin = "2px";
    heartsEl.appendChild(heart);
  }
}

function burst(x, y, color, radius) {
  const count = 12 + Math.floor(Math.random() * 8);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * (Math.PI * 2);
    const speed = 50 + Math.random() * 50;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.6 + Math.random() * 0.4,
      size: Math.random() * 2 + 1,
      color,
      rotation: Math.random() * Math.PI * 2,
      spin: Math.random() * 200 - 100
    });
  }
}

function spawnObstacle() {
  const difficulty = Math.min(elapsed / 60, 1);
  const types = currentLevel === 1
    ? ["asteroid", "asteroid", "asteroid", "mine"]
    : ["asteroid", "meteor", "meteor", "mine", "asteroid", "meteor"];
  const type = types[Math.floor(Math.random() * types.length)];
  const isAsteroid = type === "asteroid" || type === "meteor";
  const radius = type === "mine" ? 22 : 14 + Math.random() * 34;

  obstacles.push({
    type,
    x: type === "meteor" ? world.width + radius + 20 : (isAsteroid ? radius + Math.random() * (world.width - radius * 2) : world.width + radius + 20),
    y: isAsteroid ? (type === "meteor" ? 35 + Math.random() * (world.height - 70) : -radius - 20) : 35 + Math.random() * (world.height - 70),
    r: radius,
    vx: type === "meteor" ? -(330 + difficulty * 220 + Math.random() * 90) : (isAsteroid ? (Math.random() - 0.5) * (45 + difficulty * 35) : -(260 + difficulty * 170 + Math.random() * 55)),
    vy: type === "meteor" ? (Math.random() - 0.5) * 65 : (isAsteroid ? (95 + difficulty * 155 + Math.random() * 130) * missions[currentLevel].speed : (Math.random() - 0.5) * (35 + difficulty * 35)),
    rotation: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * (1.8 + radius * 0.018),
    points: isAsteroid ? makeAsteroidShape(radius) : [],
    craters: isAsteroid ? makeCraters(radius) : [],
    glow: type === "meteor" ? "rgba(255, 143, 99, 0.62)" : "rgba(163, 193, 224, 0.48)",
    pulse: Math.random() * Math.PI * 2
  });
}

function spawnCollectible() {
  const type = Math.random() < 0.5 ? "star" : "gem";
  const x = Math.random() * (world.width - 60) + 30;
  const y = Math.random() * (world.height - 60) + 30;
  const vx = (Math.random() - 0.5) * 60;
  const vy = (Math.random() - 0.5) * 60;
  const spin = Math.random() * 200 - 100;
  collectibles.push({
    x, y,
    vx, vy,
    radius: 20,
    phase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    spin,
    type,
    color: type === "star" ? "#ffe66d" : "#78d7ff"
  });
}

function makeAsteroidShape(radius) {
  const points = [];
  for (let i = 0; i < 10; i++) {
    const angle = i / 10 * Math.PI * 2;
    const variation = 0.76 + Math.random() * 0.24;
    points.push({ x: Math.cos(angle) * radius * variation, y: Math.sin(angle) * radius * variation });
  }
  return points;
}

function makeCraters(radius) {
  return Array.from({ length: 2 + Math.floor(Math.random() * 3) }, () => {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.random() * radius * 0.5;
    return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, r: radius * (0.08 + Math.random() * 0.1) };
  });
}

let audioContext = null;
let musicTimer = null;
let soundEnabled = true;

function initAudio() {
  if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === "suspended") audioContext.resume();
}

function tone(frequency, duration = 0.08, type = "sine", volume = 0.035, slide = 0) {
  if (!soundEnabled) return;
  initAudio();
  const now = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  if (slide) oscillator.frequency.linearRampToValueAtTime(slide, now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  oscillator.connect(gain); gain.connect(audioContext.destination);
  oscillator.start(now); oscillator.stop(now + duration);
}

function playSound(name) {
  if (!soundEnabled) return;
  if (name === "star") tone(880, 0.12, "triangle", 0.045, 1240);
  if (name === "gem") tone(660, 0.16, "sine", 0.04, 1320);
  if (name === "collision") tone(110, 0.24, "sawtooth", 0.055, 55);
  if (name === "explosion") { tone(80, 0.55, "sawtooth", 0.07, 30); tone(45, 0.7, "square", 0.025, 25); }
  if (name === "button") tone(420, 0.07, "sine", 0.025, 520);
  if (name === "go") tone(660, 0.18, "triangle", 0.05, 990);
  if (name === "levelup") tone(520, 0.35, "triangle", 0.055, 1040);
}

function startMusic() {
  stopMusic();
  let phase = 0;
  musicTimer = setInterval(() => {
    if (soundEnabled && gameState === "playing") {
      const notes = [110, 138.59, 164.81, 138.59];
      tone(notes[phase++ % notes.length], 0.32, "sine", 0.008);
    }
  }, 520);
}

function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; }
function playMusic() { startMusic(); }

function togglePause() {
  if (gameState === "countdown") {
    gameState = "countdownPaused";
    pauseOverlay.classList.remove("hidden");
    pauseIcon.textContent = "▶";
    countdownOverlay.classList.add("hidden");
    stopMusic();
  } else if (gameState === "countdownPaused") {
    gameState = "countdown";
    pauseOverlay.classList.add("hidden");
    pauseIcon.textContent = "Ⅱ";
    countdownOverlay.classList.remove("hidden");
  } else if (gameState === "playing") {
    gameState = "paused";
    pauseOverlay.classList.remove("hidden");
    pauseIcon.textContent = "▶";
    statusText.textContent = "Flight suspended";
    stopMusic();
  } else if (gameState === "paused") {
    gameState = "playing";
    pauseOverlay.classList.add("hidden");
    pauseIcon.textContent = "Ⅱ";
    statusText.textContent = "Flight in progress";
    lastTime = performance.now();
    startMusic();
  }
}

function updateCollectibles(dt) {
  collectibleTimer -= dt;
  if (collectibleTimer <= 0) {
    spawnCollectible();
    collectibleTimer = currentLevel === 1 ? 1.8 + Math.random() * 1.8 : 1.1 + Math.random() * 1.2;
  }
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    c.phase += dt * 3;
    c.rotation += c.spin * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.x = Math.max(c.radius, Math.min(world.width - c.radius, c.x));

    const dx = c.x - player.x;
    const dy = c.y - player.y;
    if (dx * dx + dy * dy < (c.radius + 22) * (c.radius + 22)) {
      collectibles.splice(i, 1);
      score += 5;
      burst(c.x, c.y, c.color, c.radius);
      playSound(c.type);
      scoreEl.textContent = formatScore(score);
    } else if (c.y > world.height + c.radius) {
      collectibles.splice(i, 1);
    }
  }
}

function collidesPlayer(obstacle) {
  const dx = obstacle.x - player.x;
  const dy = obstacle.y - player.y;
  const radius = obstacle.r * 0.72;
  return dx * dx + dy * dy < (radius + 20) * (radius + 20);
}

function update(dt) {
  elapsed += dt;
  score += dt * (currentLevel === 1 ? 2 : 3);
  scoreEl.textContent = formatScore(score);
  timerEl.textContent = formatTime(missions[currentLevel].duration - elapsed);

  if (elapsed >= missions[currentLevel].duration) {
    completeLevel();
    return;
  }

  let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
  if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
  player.vx += dx * player.speed * dt;
  player.vy += dy * player.speed * dt;
  player.vx *= Math.pow(0.05, dt);
  player.vy *= Math.pow(0.05, dt);
  player.x = Math.max(38, Math.min(world.width - 38, player.x + player.vx * dt));
  player.y = Math.max(30, Math.min(world.height - 30, player.y + player.vy * dt));
  player.angle += (dy * 0.14 - player.angle) * Math.min(1, dt * 8);

  invulnerable = Math.max(0, invulnerable - dt);
  shake = Math.max(0, shake - dt * 20);

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnObstacle();
    spawnTimer = missions[currentLevel].spawn * (0.55 + Math.random() * 0.55);
  }

  updateCollectibles(dt);

  for (let i = obstacles.length - 1; i >= 0; i--) {
    const ob = obstacles[i];
    ob.x += ob.vx * dt * missions[currentLevel].speed;
    ob.y += ob.vy * dt * missions[currentLevel].speed;
    ob.rotation += ob.spin * dt;

    if (ob.type === "meteor") {
      if (ob.x < -ob.r) obstacles.splice(i, 1);
    } else if (ob.y > world.height + ob.r) {
      obstacles.splice(i, 1);
    } else {
      if (ob.x < ob.r || ob.x > world.width - ob.r) ob.vx *= -1;
    }

    if (obstacles[i] && invulnerable <= 0 && collidesPlayer(ob)) {
      obstacles.splice(i, 1);
      player.health--;
      invulnerable = 1.2;
      shake = 12;
      burst(ob.x, ob.y, ob.type === "meteor" ? "#ff9a5c" : "#ff765f", ob.r);
      playSound("collision");
      updateHealth();
      if (player.health <= 0) endGame();
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    p.size *= Math.pow(0.98, dt * 60);
    if (p.life <= 0) particles.splice(i, 1);
  }

  stars.forEach(star => {
    star.twinkle += dt;
    star.x -= star.speed * dt * (1 + elapsed / 180);
    if (star.x < -5) star.x = world.width + 5;
  });
}

function drawBackground() {
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor === "rgba(0, 0, 0, 0)" ? "#090c21" : "#090c21";
  ctx.fillRect(0, 0, world.width, world.height);

  const themeName = document.body.dataset.theme || "blue";
  const palettes = {
    blue: ["#1c3d78", "#45bdb1", "#66f3e4"],
    purple: ["#552178", "#a44dca", "#d394ff"],
    red: ["#76212f", "#b64b42", "#ff9a5c"],
    green: ["#174f43", "#36a87e", "#72efbd"]
  };
  const palette = palettes[themeName];

  nebulae.forEach((n, i) => {
    const gradient = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    gradient.addColorStop(0, i % 2 ? "rgba(143,82,190,.14)" : "rgba(67,105,195,.14)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  });

  stars.forEach(star => {
    ctx.globalAlpha = star.alpha * (0.75 + Math.sin(star.twinkle) * 0.25);
    ctx.fillStyle = star.tint;
    ctx.shadowBlur = star.layer === 2 ? 8 : 0;
    ctx.shadowColor = palette[2];
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

function drawPlayer() {
  if (invulnerable > 0 && Math.floor(invulnerable * 12) % 2 === 0) return;
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);
  ctx.shadowBlur = 18;
  ctx.shadowColor = getComputedStyle(document.documentElement).getPropertyValue("--cyan");

  ctx.fillStyle = "#67e8de";
  ctx.beginPath();
  ctx.moveTo(-22, -7); ctx.lineTo(-48 - Math.random() * 12, 0); ctx.lineTo(-22, 7); ctx.closePath(); ctx.fill();

  ctx.fillStyle = "#eaf4ff";
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--cyan");
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-20, -12); ctx.quadraticCurveTo(4, -18, 24, 0); ctx.quadraticCurveTo(4, 18, -20, 12); ctx.closePath(); ctx.fill(); ctx.stroke();

  ctx.fillStyle = "#183a5c";
  ctx.beginPath(); ctx.ellipse(5, 0, 9, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#72d7ff";
  ctx.beginPath(); ctx.ellipse(3, -2, 5, 3, -0.2, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = "#657793";
  ctx.beginPath(); ctx.moveTo(-5, -11); ctx.lineTo(-18, -25); ctx.lineTo(-17, -8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-5, 11); ctx.lineTo(-18, 25); ctx.lineTo(-17, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawObstacles() {
  obstacles.forEach(ob => {
    ctx.save(); ctx.translate(ob.x, ob.y); ctx.rotate(ob.rotation);
    ctx.shadowBlur = 12; ctx.shadowColor = ob.glow;
    if (ob.type === "meteor") {
      ctx.fillStyle = "#9d6048"; ctx.strokeStyle = "#ffad76";
    } else if (ob.type === "mine") {
      ctx.fillStyle = "#b74d62"; ctx.strokeStyle = "#ff8798";
    } else {
      ctx.fillStyle = "#777f96"; ctx.strokeStyle = "#b7c7dc";
    }
    ctx.beginPath();
    if (ob.points.length) {
      ob.points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    } else {
      ctx.arc(0, 0, ob.r * 0.7, 0, Math.PI * 2);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  });
}

function drawCollectibles() {
  collectibles.forEach(c => {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rotation);
    ctx.shadowBlur = 16; ctx.shadowColor = c.color;
    ctx.fillStyle = c.color;
    ctx.strokeStyle = "#ffffff";
    if (c.type === "star") {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / 5;
        const r = i % 2 === 0 ? 18 : 8;
        const x = Math.cos(angle) * r; const y = Math.sin(angle) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    } else {
      ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(12, 0); ctx.lineTo(7, 15); ctx.lineTo(-7, 15); ctx.lineTo(-12, 0); ctx.closePath();
    }
    ctx.fill(); ctx.stroke(); ctx.restore();
  });
}

function drawParticles() {
  particles.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(canvasScale, 0, 0, canvasScale, canvasOffsetX, canvasOffsetY);
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawBackground();
  drawObstacles();
  drawCollectibles();
  drawParticles();
  if (gameState !== "gameover") drawPlayer();
}

function loop(time) {
  const dt = Math.min(Math.max((time - lastTime) / 1000 || 0, 0), 0.033);
  lastTime = time;
  if (gameState === "playing") update(dt);
  draw();
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(key) || ["a", "d", "w", "s"].includes(key)) event.preventDefault();
  if (key === "arrowleft" || key === "a") keys.left = true;
  if (key === "arrowright" || key === "d") keys.right = true;
  if (key === "arrowup" || key === "w") keys.up = true;
  if (key === "arrowdown" || key === "s") keys.down = true;
  if (key === " " && ["playing", "paused", "countdown", "countdownPaused"].includes(gameState)) togglePause();
});

window.addEventListener("keyup", event => {
  const key = event.key.toLowerCase();
  if (key === "arrowleft" || key === "a") keys.left = false;
  if (key === "arrowright" || key === "d") keys.right = false;
  if (key === "arrowup" || key === "w") keys.up = false;
  if (key === "arrowdown" || key === "s") keys.down = false;
});

document.querySelectorAll(".mobile-controls button").forEach(button => {
  const keyName = button.dataset.key;
  const setKey = (value) => event => { event.preventDefault(); keys[keyName] = value; };
  button.addEventListener("pointerdown", setKey(true));
  button.addEventListener("pointerup", setKey(false));
  button.addEventListener("pointerleave", setKey(false));
  button.addEventListener("pointercancel", setKey(false));
});

pauseButton.addEventListener("click", () => {
  if (["playing", "paused", "countdown", "countdownPaused"].includes(gameState)) togglePause();
});
document.getElementById("startButton").addEventListener("click", () => startGame(1));
document.getElementById("resumeButton").addEventListener("click", togglePause);
document.getElementById("restartButton").addEventListener("click", () => startGame(currentLevel));
document.getElementById("pauseRestartButton").addEventListener("click", () => startGame(currentLevel));
document.getElementById("flyAgainButton").addEventListener("click", () => startGame(currentLevel));
document.getElementById("continueButton").addEventListener("click", () => startGame(2));
document.getElementById("levelTwoButton").addEventListener("click", () => startGame(2));

const themeColors = {
  blue: { accent: "#66f3e4" }, purple: { accent: "#bf82ff" }, red: { accent: "#ff7a83" }, green: { accent: "#72efbd" }
};

function applyTheme(themeName) {
  document.body.dataset.theme = themeName;
  document.documentElement.style.setProperty("--cyan", themeColors[themeName].accent);
  document.documentElement.style.setProperty("--cyan-bright", themeColors[themeName].accent);
}

document.querySelectorAll(".theme-button").forEach(button => {
  button.addEventListener("click", () => {
    playSound("button");
    document.querySelectorAll(".theme-button").forEach(option => option.classList.remove("active"));
    button.classList.add("active");
    applyTheme(button.dataset.theme);
  });
});

const soundButton = document.getElementById("soundButton");
soundButton.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundButton.textContent = soundEnabled ? "♪" : "×";
  soundButton.title = soundEnabled ? "Sound on" : "Sound off";
  if (soundEnabled) playSound("button"); else stopMusic();
});

if ("ResizeObserver" in window) {
  new ResizeObserver(resizeCanvas).observe(frame);
}
window.addEventListener("resize", resizeCanvas);
window.addEventListener("orientationchange", resizeCanvas);
applyTheme("blue");
resizeCanvas();
updateHealth();
lastTime = performance.now();
requestAnimationFrame(loop);