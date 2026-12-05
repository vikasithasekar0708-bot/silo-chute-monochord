"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;

const ui = {
  level: document.getElementById("levelValue"), ratio: document.getElementById("ratioValue"),
  progress: document.getElementById("progressValue"), score: document.getElementById("scoreValue"),
  time: document.getElementById("timeValue"), instructions: document.getElementById("instructions"),
  pause: document.getElementById("pauseScreen"), win: document.getElementById("winScreen"),
  lose: document.getElementById("loseScreen")
};

let level = 1, running = false, paused = false;
let score = 0, remaining = 75, timerAcc = 0;
let balls = [], particles = [], keys = {}, last = 0;
let bridges = [], walls = [], hoppers = [], drops = [];
let cupProgress = [0, 0], levelProgress = [0, 0, 0, 0];
let audioCtx = null, musicTimer = null;

function initAudio() { if (!audioCtx) audioCtx = new (AudioContext || webkitAudioContext)(); if (audioCtx.state === "suspended") audioCtx.resume(); }
function tone(freq, duration=.08, type="sine", volume=.04) { if (!audioCtx) return; const o=audioCtx.createOscillator(), g=audioCtx.createGain(); o.type=type; o.frequency.value=freq; g.gain.setValueAtTime(volume,audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration); o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime+duration); }
function startMusic(){ stopMusic(); let n=0; const notes=[130,164,196,164,146,196,220,196]; musicTimer=setInterval(()=>{if(running&&!paused)tone(notes[n++%notes.length],.12,"triangle",.012)},420); }
function stopMusic(){ if(musicTimer)clearInterval(musicTimer); musicTimer=null; }

function timeText(n){ n=Math.max(0,Math.ceil(n)); return `${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`; }

function resetLevel(){
  balls=[]; particles=[]; drops=[]; timerAcc=0; cupProgress=[0,0]; levelProgress=[0,0,0,0];
  remaining=level===1?75:90;
  bridges=[]; walls=[]; hoppers=[];
  if(level===1){
    bridges=[{x:500,y:230,min:260,max:740,w:95,drag:false}];
    walls=[{ax:390,ay:330,bx:500,by:390},{ax:610,ay:330,bx:500,by:390},{ax:190,ay:390,bx:310,by:430},{ax:810,ay:390,bx:690,by:430}];
    hoppers=[{x:830,y:310,r:30,vx:38,phase:0}];
  }else{
    bridges=[{x:410,y:205,min:180,max:650,w:82,drag:false},{x:590,y:360,min:250,max:780,w:82,drag:false}];
    walls=[{ax:300,ay:280,bx:410,by:330},{ax:520,ay:280,bx:410,by:330},{ax:690,ay:310,bx:590,by:365},{ax:815,ay:430,bx:590,by:365},{ax:130,ay:430,bx:260,by:465},{ax:870,ay:490,bx:740,by:530}];
    hoppers=[{x:260,y:300,r:28,vx:52,phase:0},{x:760,y:420,r:28,vx:-45,phase:2}];
  }
  ui.level.textContent=String(level).padStart(2,"0"); ui.ratio.textContent=level===1?"3:2":"3:2 / 2:3";
  ui.progress.textContent="0 / 5"; ui.score.textContent=String(score).padStart(4,"0"); ui.time.textContent=timeText(remaining);
}

function launchBall(){
  if(!running||paused||balls.length>8)return;
  const lane=level===1?0:(balls.length%2);
  const y=level===1?155:(lane===0?145:300);
  const x=level===1?105:(lane===0?100:120);
  balls.push({x,y,vx:160+(lane*35),vy:55,r:11,lane,trail:[],alive:true});
  tone(210,.05,"square",.025);
}

function segmentCollision(ball, wall){
  const a={ax:wall.ax,ay:wall.ay}, b={ax:wall.bx,ay:wall.by};
  const abx=b.ax-a.ax, aby=b.ay-a.ay;
  const apx=ball.x-a.ax, apy=ball.y-a.ay;
  const t=Math.max(0,Math.min(1,(apx*abx+apy*aby)/(abx*abx+aby*aby)));
  const cx=a.ax+abx*t, cy=a.ay+aby*t;
  let dx=ball.x-cx, dy=ball.y-cy, d=Math.sqrt(dx*dx+dy*dy)||.001;
  const radius=ball.r+7;
  if(d<radius){
    dx/=d;dy/=d;ball.x=cx+dx*radius;ball.y=cy+dy*radius;
    const vn=ball.vx*dx+ball.vy*dy;
    if(vn<0){ball.vx-=1.8*vn*dx;ball.vy-=1.8*vn*dy;tone(310+.3*Math.abs(vn),.025,"triangle",.018);}
  }
}

function circleCollision(ball,c){
  const dx=ball.x-c.x,dy=ball.y-c.y,d=Math.sqrt(dx*dx+dy*dy)||.001;
  if(d<ball.r+c.r){
    const nx=dx/d,ny=dy/d,vn=ball.vx*nx+ball.vy*ny;
    ball.x=c.x+nx*(ball.r+c.r+1);ball.y=c.y+ny*(ball.r+c.r+1);
    if(vn<0){ball.vx-=1.75*vn*nx;ball.vy-=1.75*vn*ny;} ball.vx+=Math.sin(c.phase)*35;
  }
}

function update(dt){
  remaining-=dt; timerAcc+=dt;
  if(timerAcc>=1){timerAcc-=1;ui.time.textContent=timeText(remaining)}
  if(remaining<=0){lose("The timer reached zero before calibration was complete.");return}

  if(keys.KeyA||keys.ArrowLeft) bridges.forEach((b,i)=>{b.x-= (i===0?260:220)*dt});
  if(keys.KeyD||keys.ArrowRight) bridges.forEach((b,i)=>{b.x+=(i===0?260:220)*dt});
  bridges.forEach(b=>b.x=Math.max(b.min,Math.min(b.max,b.x)));

  hoppers.forEach(h=>{h.phase+=dt*2.2;h.x+=h.vx*dt;if(h.x<h.r+150||h.x>W-h.r-150)h.vx*=-1});

  for(const ball of balls){
    ball.vy+=390*dt; ball.x+=ball.vx*dt; ball.y+=ball.vy*dt;
    ball.trail.push({x:ball.x,y:ball.y});if(ball.trail.length>12)ball.trail.shift();

    if(ball.x<ball.r){ball.x=ball.r;ball.vx=Math.abs(ball.vx)*.82;}
    if(ball.x>W-ball.r){ball.x=W-ball.r;ball.vx=-Math.abs(ball.vx)*.82;}
    if(ball.y<ball.r){ball.y=ball.r;ball.vy=Math.abs(ball.vy)*.82;}

    walls.forEach(w=>segmentCollision(ball,w));hoppers.forEach(h=>circleCollision(ball,h));

    for(const b of bridges){
      const dx=ball.x-b.x,dy=ball.y-b.y; if(dy>-12&&dy<12&&Math.abs(dx)<b.w/2+ball.r){ball.y=b.y-12-ball.r;ball.vy=-Math.abs(ball.vy)*.92;ball.vx+=dx*.9;tone(500,.035,"sine",.018)}
    }

    const cupY=level===1?590:570;
    if(ball.y>cupY){
      const laneTotal = level===1?0:ball.lane;
      const left=ball.x<W/2;
      cupProgress[laneTotal] += left?1:1; // count total without side preference
      if(left){levelProgress[laneTotal*2]+=1}else{levelProgress[laneTotal*2+1]+=1}
      score+=left?160:100;ui.score.textContent=String(score).padStart(4,"0");
      ball.alive=false;
      for(let i=0;i<14;i++)particles.push({x:ball.x,y:cupY,vx:(Math.random()-.5)*180,vy:-80-Math.random()*160,life:.5,r:2+Math.random()*4,color:left?"#ffb21c":"#d94d36"});
      tone(left?440:330,.10,"triangle",.05);
      updateProgress();
    }
  }
  balls=balls.filter(b=>b.alive&&b.y<H+60);
  particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=300*dt;p.life-=dt});particles=particles.filter(p=>p.life>0);
}

function updateProgress(){
  if(level===1){
    const left=levelProgress[0],right=levelProgress[1], total=left+right;
    ui.progress.textContent=`${total} / 5`;
    if(total>=5){ if(left===3&&right===2)win("Exact 3:2 ratio achieved. Bridge alignment verified."); else lose("Ratio mismatched. The target is exactly 3:2."); }
  }else{
    const lane0=levelProgress[0]+levelProgress[1],lane1=levelProgress[2]+levelProgress[3];
    ui.progress.textContent=`${lane0+lane1} / 10`;
    if(lane0>=5&&lane1>=5){
      if(levelProgress[0]===3&&levelProgress[1]===2&&levelProgress[2]===2&&levelProgress[3]===3)win("Both split-lane ratios achieved: 3:2 and 2:3.");
      else lose("The split-lane ratios do not match the objectives.");
    }
  }
}

function win(message){running=false;stopMusic();document.getElementById("winMessage").textContent=message;ui.win.classList.add("visible");tone(440,.12,"square",.04);tone(660,.16,"square",.04,.12)}
function lose(message){running=false;stopMusic();document.getElementById("loseMessage").textContent=message;ui.lose.classList.add("visible");tone(110,.3,"sawtooth",.05)}

function drawBackground(){
  const palette=calmThemes[calmTheme];
  const gradient=ctx.createLinearGradient(0,0,W,H);gradient.addColorStop(0,palette[0]);gradient.addColorStop(.65,palette[1]);gradient.addColorStop(1,palette[2]);ctx.fillStyle=gradient;ctx.fillRect(0,0,W,H);
}

function drawString(y,x1=120,x2=880){
  ctx.save();ctx.strokeStyle="#dfc98d";ctx.lineWidth=3;ctx.shadowColor="#ffb21c";ctx.shadowBlur=5;ctx.beginPath();
  const phase=performance.now()*0.008;ctx.moveTo(x1,y);
  for(let x=x1;x<=x2;x+=10){ctx.lineTo(x,y+Math.sin(x*.09+phase)*1.8)}ctx.stroke();ctx.restore();
}

function drawBridge(b){ctx.save();ctx.fillStyle="#e5c990";ctx.strokeStyle="#766a50";ctx.lineWidth=3;ctx.fillRect(b.x-b.w/2,b.y-8,b.w,16);ctx.strokeRect(b.x-b.w/2,b.y-8,b.w,16);ctx.fillStyle="#ffb21c";ctx.fillRect(b.x-7,b.y-14,14,28);ctx.restore()}

function drawWall(w){ctx.save();ctx.strokeStyle="#d94d36";ctx.lineWidth=16;ctx.lineCap="square";ctx.shadowColor="#d94d36";ctx.shadowBlur=8;ctx.beginPath();ctx.moveTo(w.ax,w.ay);ctx.lineTo(w.bx,w.by);ctx.stroke();ctx.restore()}
function drawHopper(h){ctx.save();ctx.translate(h.x,h.y);ctx.rotate(h.phase);ctx.fillStyle="#53605b";ctx.strokeStyle="#b4b19c";ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,h.r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-h.r*.7,0);ctx.lineTo(h.r*.7,0);ctx.moveTo(0,-h.r*.7);ctx.lineTo(0,h.r*.7);ctx.stroke();ctx.restore()}

function drawLauncher(){ctx.save();ctx.fillStyle="#ffb21c";ctx.fillRect(35,level===1?115:105,90,42);ctx.fillStyle="#161d1d";ctx.font="700 12px Chivo Mono";ctx.fillText("CHUTE",55,141);ctx.restore()}

function drawCups(){
  ctx.save();ctx.fillStyle="#8d8a75";ctx.strokeStyle="#e5d6b1";ctx.lineWidth=3;
  if(level===1){ctx.fillRect(180,590,260,30);ctx.strokeRect(180,590,260,30);ctx.fillRect(560,590,260,30);ctx.strokeRect(560,590,260,30);ctx.fillStyle="#ffb21c";ctx.fillText("LEFT  /  3",280,614);ctx.fillText("RIGHT  /  2",660,614)}
  else{ctx.fillRect(120,570,210,30);ctx.strokeRect(120,570,210,30);ctx.fillRect(335,570,210,30);ctx.strokeRect(335,570,210,30);ctx.fillRect(610,570,210,30);ctx.strokeRect(610,570,210,30);ctx.fillRect(825,570,155,30);ctx.strokeRect(825,570,155,30);}
  ctx.restore();
}

function draw(){
  drawBackground();drawLauncher();
  if(level===1){drawString(230,120,880);}else{drawString(205,150,850);drawString(360,180,820);}
  walls.forEach(drawWall);hoppers.forEach(drawHopper);bridges.forEach(drawBridge);drawCups();
  for(const ball of balls){ctx.save();ctx.strokeStyle="rgba(255,178,28,.18)";ctx.lineWidth=5;ctx.beginPath();ball.trail.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();ctx.fillStyle="#ffca54";ctx.shadowColor="#ffb21c";ctx.shadowBlur=14;ctx.beginPath();ctx.arc(ball.x,ball.y,ball.r,0,Math.PI*2);ctx.fill();ctx.restore()}
  for(const p of particles){ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
}

function loop(now){if(!running||paused)return;const dt=Math.min(.033,(now-last)/1000||0);last=now;update(dt);draw();if(running&&!paused)requestAnimationFrame(loop)}

function startRun(){resetLevel();running=true;paused=false;last=performance.now();startMusic();requestAnimationFrame(loop)}
function togglePause(){if(!running)return;paused=!paused;ui.pause.classList.toggle("visible",paused);if(paused)stopMusic();else{last=performance.now();startMusic();requestAnimationFrame(loop)}}

window.addEventListener("keydown",e=>{if(["ArrowLeft","ArrowRight","Space","KeyA","KeyD"].includes(e.code))e.preventDefault();keys[e.code]=true;if(e.code==="Space")launchBall();if(e.code==="KeyP"||e.code==="Escape")togglePause()});
window.addEventListener("keyup",e=>keys[e.code]=false);

canvas.addEventListener("pointerdown",e=>{const r=canvas.getBoundingClientRect();const x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;for(const b of bridges){if(Math.abs(x-b.x)<b.w/2+30&&Math.abs(y-b.y)<40)b.drag=true;b.dragX=x-b.x}});
canvas.addEventListener("pointermove",e=>{const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width;for(const b of bridges){if(b.drag)b.x=Math.max(b.min,Math.min(b.max,x-b.dragX))}});
window.addEventListener("pointerup",()=>bridges.forEach(b=>b.drag=false));

function bind(id,code,action){const el=document.getElementById(id);el.addEventListener("pointerdown",e=>{e.preventDefault();if(action)action();else keys[code]=true});el.addEventListener("pointerup",()=>{if(!action)keys[code]=false});el.addEventListener("pointerleave",()=>{if(!action)keys[code]=false})}
bind("leftBtn","ArrowLeft");bind("rightBtn","ArrowRight");bind("launchBtn",null,launchBall);

document.getElementById("demoBtn").addEventListener("click",()=>{document.getElementById("homeScreen").classList.remove("visible");ui.instructions.classList.add("visible")});
document.getElementById("startBtn").addEventListener("click",()=>{ui.instructions.classList.remove("visible");initAudio();resetLevel();document.getElementById("goScreen").classList.add("visible")});
document.getElementById("goBtn").addEventListener("click",()=>{document.getElementById("goScreen").classList.remove("visible");startRun()});
document.getElementById("pauseBtn").addEventListener("click",togglePause);document.getElementById("resumeBtn").addEventListener("click",togglePause);
document.getElementById("restartBtn").addEventListener("click",prepareLaunch);
document.getElementById("retryBtn").addEventListener("click",prepareLaunch);
document.getElementById("nextBtn").addEventListener("click",()=>{level=level===1?2:1;score+=500;prepareLaunch()});

// Calm palette declarations are initialized near game state.
let calmTheme = localStorage.getItem("monochordCalmTheme") || "sage";
const calmThemes = {
  sage: ["#1d2926", "#2d3b36", "#121918"],
  blue: ["#1a2930", "#30454d", "#11191c"],
  sand: ["#302d23", "#4a4635", "#1b1914"],
  slate: ["#24292a", "#3a4647", "#15191a"]
};

calmTheme=localStorage.getItem("monochordCalmTheme")||"sage";
const savedDot=document.querySelector(`.theme-dot[data-theme="${calmTheme}"]`);
if(savedDot){document.querySelectorAll(".theme-dot").forEach(dot=>dot.classList.remove("active"));savedDot.classList.add("active");}

document.querySelectorAll(".theme-dot").forEach(button=>{
  button.addEventListener("click",()=>{
    calmTheme=button.dataset.theme;
    document.querySelectorAll(".theme-dot").forEach(dot=>dot.classList.remove("active"));
    button.classList.add("active");
    localStorage.setItem("monochordCalmTheme",calmTheme);
    draw();
  });
});

let fontTheme=localStorage.getItem("monochordFontTheme")||"cream";
const fontThemes={cream:"#f1e7ca",blue:"#b7d7df",sage:"#bdd7c4",rose:"#dfb7b0"};

function applyFontTheme(){
  document.documentElement.style.setProperty("--cream",fontThemes[fontTheme]);
}

document.querySelectorAll(".font-dot").forEach(button=>{
  button.addEventListener("click",()=>{
    fontTheme=button.dataset.font;
    localStorage.setItem("monochordFontTheme",fontTheme);
    document.querySelectorAll(".font-dot").forEach(dot=>dot.classList.remove("active"));
    button.classList.add("active");
    applyFontTheme();
  });
});
const savedFont=document.querySelector(`.font-dot[data-font="${fontTheme}"]`);
if(savedFont){document.querySelectorAll(".font-dot").forEach(dot=>dot.classList.remove("active"));savedFont.classList.add("active");}
applyFontTheme();

function prepareLaunch(){stopMusic();ui.win.classList.remove("visible");ui.lose.classList.remove("visible");ui.pause.classList.remove("visible");resetLevel();document.getElementById("goScreen").classList.add("visible")}

resetLevel();draw();
