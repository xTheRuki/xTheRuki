/* ============================================================
   engine.js  —  game logic, rendering, flow
   ============================================================ */
(function(){
"use strict";

const TOTAL = 60; // عدد پرونده‌های نقشه (تولید بی‌نهایت ادامه داره)

/* ---------- persistence ---------- */
const SAVE_KEY = "findkiller.save.v1";
function defaultSave(){ return { lang:"fa", sound:true, playerName:"", maxUnlocked:1, stars:{}, tutorialDone:false }; }
let save = loadSave();
function loadSave(){
  try{ const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if(s&&s.stars) return Object.assign(defaultSave(), s); }catch(e){}
  return defaultSave();
}
function persist(){ try{ localStorage.setItem(SAVE_KEY, JSON.stringify(save)); }catch(e){} }

/* ---------- i18n helpers ---------- */
let lang = save.lang || "fa";
function T(){ return I18N[lang]; }
function txt(key, ...args){
  const v = I18N[lang][key];
  return typeof v === "function" ? v(...args) : v;
}
const FA = ["۰","۱","۲","۳","۴","۵","۶","۷","۸","۹"];
function ln(n){ return lang==="fa" ? String(n).replace(/\d/g, d=>FA[+d]) : String(n); }
function totalStars(){ return Object.values(save.stars).reduce((a,b)=>a+b,0); }

/* ---------- sound ---------- */
let actx=null;
function beep(type){
  if(!save.sound) return;
  try{
    actx = actx || new (window.AudioContext||window.webkitAudioContext)();
    const o=actx.createOscillator(), g=actx.createGain();
    o.connect(g); g.connect(actx.destination);
    const t=actx.currentTime;
    if(type==="ok"){ o.type="triangle"; o.frequency.setValueAtTime(523,t); o.frequency.setValueAtTime(784,t+0.12); g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.25,t+.02); g.gain.exponentialRampToValueAtTime(.0001,t+.42); o.start(t); o.stop(t+.44); }
    else if(type==="no"){ o.type="sawtooth"; o.frequency.setValueAtTime(300,t); o.frequency.exponentialRampToValueAtTime(110,t+.3); g.gain.setValueAtTime(.2,t); g.gain.exponentialRampToValueAtTime(.0001,t+.32); o.start(t); o.stop(t+.34); }
    else { o.type="square"; o.frequency.setValueAtTime(680,t); g.gain.setValueAtTime(.12,t); g.gain.exponentialRampToValueAtTime(.0001,t+.08); o.start(t); o.stop(t+.09); }
  }catch(e){}
}

/* ---------- state ---------- */
let screen = "welcome";
let current = null;
let currentLevel = 1;
let attempts = 0;
let pendingTutorial = false;
let coachStep = 0;
let reviewTimer = null;

/* ---------- scene svg ---------- */
function buildScene(c, big){
  const L = I18N[lang].locations[c.locId];
  const accent = L.accent;
  const blood = c.method.blood;
  const weapon = c.method.weapon;
  const wIcon = weapon!=="none" ? "weapon_"+weapon : "weapon_none";
  const id = "bg"+Math.random().toString(36).slice(2,7);
  return `
  <svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" role="img">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${accent}"/>
        <stop offset="1" stop-color="#0a0e18"/>
      </linearGradient>
    </defs>
    <rect width="400" height="200" fill="url(#${id})"/>
    <rect y="150" width="400" height="50" fill="rgba(0,0,0,.28)"/>
    <line x1="0" y1="150" x2="400" y2="150" stroke="rgba(255,255,255,.12)"/>
    <line x1="120" y1="200" x2="160" y2="150" stroke="rgba(255,255,255,.06)"/>
    <line x1="280" y1="200" x2="240" y2="150" stroke="rgba(255,255,255,.06)"/>
    <rect x="22" y="26" width="60" height="44" rx="4" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.12)"/>
    <line x1="52" y1="26" x2="52" y2="70" stroke="rgba(255,255,255,.12)"/>
    <line x1="22" y1="48" x2="82" y2="48" stroke="rgba(255,255,255,.12)"/>
    <ellipse cx="210" cy="168" rx="120" ry="20" fill="rgba(0,0,0,.18)"/>
    <text x="372" y="44" font-size="34" opacity=".14" text-anchor="middle">${L.icon}</text>
    ${blood ? `<ellipse cx="262" cy="160" rx="48" ry="12" fill="rgba(226,59,78,.5)"/>
      <image href="assets/fx/splat00.png" x="232" y="128" width="74" height="74" opacity=".92"/>
      <image href="assets/fx/splat05.png" x="300" y="150" width="42" height="42" opacity=".8"/>` : ``}
    <g stroke="#eef3ff" stroke-width="2.4" fill="none" opacity=".92" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="244" cy="120" r="12"/>
      <path d="M254 124 C 284 120, 314 130, 322 146 C 327 157, 318 163, 307 163 L 262 163 C 250 163, 245 151, 254 124 Z"/>
    </g>
    <g transform="translate(64,120)">
      <path d="M0 30 L18 8 L28 18 L10 38 Z" fill="rgba(57,214,224,.22)" stroke="#39d6e0" stroke-width="1.6"/>
      <use href="#icon-${wIcon}" x="4" y="2" width="22" height="22" style="color:#06222a"/>
      <text x="14" y="56" fill="#39d6e0" font-size="12" font-weight="800" text-anchor="middle">1</text>
    </g>
  </svg>`;
}

/* ---------- clues ---------- */
function buildClues(c){
  const Td = I18N[lang];
  return c.cluesOrder.map((k,idx)=>{
    const raw = c.signature[k];
    const vlabel = (k==="hat"||k==="glasses"||k==="blood") ? Td.val.bool[raw] : (Td.val[k] ? Td.val[k][raw] : raw);
    const text = Td.clue[k](vlabel, raw);
    let ic = k;
    if(k==="weapon") ic="weapon_"+raw;
    else if(k==="height") ic="height_"+raw;
    else if(k==="handed") ic="hand_"+raw;
    return `<div class="clue" style="animation-delay:${idx*55}ms"><div class="cic">${iconSvg(ic)}</div><div>${text}</div></div>`;
  }).join("");
}

/* ---------- suspects table ---------- */
function buildSuspects(c){
  const Td = I18N[lang];
  const names = I18N[lang].names, occ = I18N[lang].occupations;
  const heads = c.suspects.map((s,i)=>`
    <div class="susp-head" id="head-${i}">
      <img class="pic" src="assets/chars/${s.model}_idle.png" alt="" style="filter:hue-rotate(${s.hue}deg) drop-shadow(0 6px 8px rgba(0,0,0,.5))">
      <div class="nm">${names[s.nameIdx]}</div>
      <div class="occ">${occ[s.occIdx]}</div>
    </div>`).join("");
  const rows = ATTR_KEYS.map(k=>`
    <div class="attr-label">${iconSvg(k)}<span>${Td.attr[k]}</span></div>
    ${c.suspects.map((s,i)=>`<div class="attr-cell" id="cell-${k}-${i}">${renderCell(k, s[k], lang)}</div>`).join("")}
  `).join("");
  const accuse = c.suspects.map((s,i)=>`
    <button class="accuse-btn" data-action="accuse" data-i="${i}" ${i===0?`id="coach-accuse"`:""}>
      ${Td.accuseBtn}<span class="lbl">${names[s.nameIdx]}</span>
    </button>`).join("");
  return `
  <div class="suspects" id="coach-suspects">
    <div class="corner"></div>${heads}
    ${rows}
    <div class="accuse-row">${accuse}</div>
  </div>`;
}

/* ---------- screens ---------- */
function topbar(opts){
  opts = opts||{};
  const left = opts.back ? `<button class="round" data-action="back" aria-label="back">${iconSvg("arrow_right")}</button>` : "";
  const right = `
    <button class="round ${save.sound?"on":""}" data-action="sound" aria-label="sound">${iconSvg(save.sound?"sound_on":"sound_off")}</button>
    <button class="round" data-action="settings" aria-label="settings">${iconSvg("gear")}</button>`;
  const mid = opts.title ? `<div class="title">${opts.title}${opts.sub?`<small>${opts.sub}</small>`:""}</div>` : "";
  return `<div class="topbar">${left}${mid}<div class="spacer"></div>${right}</div>`;
}

function renderWelcome(){
  const Td = I18N[lang];
  const name = save.playerName || (lang==="fa"?"کارآگاه":"Detective");
  const hasProgress = save.maxUnlocked>1 || totalStars()>0;
  const html = `
  <div class="wrap center-col">
    <div class="brand">${Td.appSub}</div>
    <div class="logo"><div class="hat-man">🕵️</div></div>
    <div class="welcome-name">${txt("welcomeTitle", name)}</div>
    <div class="sub">${Td.welcomeSub}</div>
    <div class="field" style="text-align:start;max-width:340px;margin:6px auto 0;width:100%">
      <label>${Td.yourName}</label>
      <input id="nameInput" maxlength="20" placeholder="${Td.namePlaceholder}" value="${save.playerName||""}">
    </div>
    <button class="btn block" data-action="start" style="max-width:340px;margin:0 auto">${Td.startBtn}</button>
    ${hasProgress ? `<button class="btn ghost block" data-action="map" style="max-width:340px;margin:0 auto">${Td.mapTitle} · ${ln(save.maxUnlocked-1)}</button>` : ``}
    <button class="btn ghost block" data-action="howto" style="max-width:340px;margin:0 auto">${Td.howToBtn}</button>
    <button class="round" data-action="lang" style="margin:4px auto 0;width:auto;padding:0 18px;border-radius:999px;height:42px;font-weight:800">${Td.langBtn}</button>
    <div class="footnote">${lang==="fa"?"نسخه آزمایشی · منابع هنری CC0":"Prototype · CC0 art assets"}</div>
  </div>`;
  app.innerHTML = html;
}

function renderGame(){
  const c = current, Td = I18N[lang];
  const L = I18N[lang].locations[c.locId];
  const html = `
  ${topbar({back:true, title: ln(c.level)+" · "+Td.level, sub: Td.appTitle})}
  <div class="wrap">
    <div class="scene" id="coach-scene">
      ${buildScene(c)}
      <div class="scene-tag"><span class="dot"></span>${L.name} · ${Td.methods[c.method.id].title}</div>
    </div>
    <p class="sub" style="text-align:start;margin:0 2px 14px;line-height:1.7">
      ${L.scene} ${Td.victims[c.victimIdx]} ${Td.methods[c.method.id].scene}
    </p>
    <div class="card" id="coach-clues">
      <div class="section-h"><span class="ic crim">${iconSvg("clue")}</span>${Td.cluesTitle}</div>
      <div class="clue-list">${buildClues(c)}</div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="section-h"><span class="ic">${iconSvg("magnifier")}</span>${Td.suspectsTitle}</div>
      ${buildSuspects(c)}
    </div>
    <button class="btn crimson block review-btn" data-action="review">${iconSvg("play")} ${Td.reviewBtn}</button>
    <div class="footnote">${Td.appSub}</div>
  </div>`;
  app.innerHTML = html;
}

function renderMap(){
  const Td = I18N[lang];
  let cells="";
  for(let n=1;n<=TOTAL;n++){
    const unlocked = n<=save.maxUnlocked;
    const st = save.stars[n]||0;
    const stars = st>0 ? `<div class="stars">${"★".repeat(st)}</div>` : (unlocked?`<div class="stars" style="color:var(--txt-mute)">○</div>`:`<div class="lock">${iconSvg("lock")}</div>`);
    cells += `<div class="case ${unlocked?"":"locked"} ${st>0?"cleared":""}" ${unlocked?`data-action="play" data-i="${n}"`:""}>
      <div class="tag">#${ln(n)}</div>
      <div>${unlocked?ln(n):""}</div>
      ${stars}
    </div>`;
  }
  const html = `
  ${topbar({back:true, title: Td.mapTitle, sub: `${ln(totalStars())} ${Td.totalScore}`})}
  <div class="wrap">
    <div class="progress-pill" style="margin:2px auto 14px"><span class="star-mini">${iconSvg("trophy")}</span> ${ln(totalStars())} ${Td.totalScore}</div>
    <div class="map-grid">${cells}</div>
    <div class="footnote">${Td.casesCleared}: ${ln(Object.keys(save.stars).length)} / ${ln(TOTAL)}</div>
  </div>`;
  app.innerHTML = html;
}

/* ---------- level loading ---------- */
function loadLevel(n, tutorial){
  current = genCase(n);
  currentLevel = n;
  attempts = 0;
  current._locked = false;
  pendingTutorial = !!tutorial;
  screen = "game";
  renderGame();
  if(pendingTutorial){ setTimeout(startCoach, 450); }
}

/* ---------- accuse / resolve ---------- */
function accuse(i){
  if(!current || current._locked) return;
  beep("click");
  attempts++;
  const sus = current.suspects[i];
  const matches = current.sigKeys.map(k => sus[k] === current.signature[k]);
  const all = matches.every(Boolean);
  current.sigKeys.forEach((k,idx)=>{
    const cell = document.getElementById("cell-"+k+"-"+i);
    if(cell) cell.classList.add(matches[idx]?"match":"miss");
  });
  const head = document.getElementById("head-"+i);
  if(!all && head) head.classList.add("wrong-glow");
  if(all){
    beep("ok");
    resolveCorrect(i);
  } else {
    beep("no");
    toast(I18N[lang].hintWrong);
  }
}

function resolveCorrect(i){
  current._locked = true;
  const stars = attempts===1?3:(attempts===2?2:1);
  const lvl = current.level;
  if(stars > (save.stars[lvl]||0)) save.stars[lvl] = stars;
  if(lvl >= save.maxUnlocked) save.maxUnlocked = Math.min(TOTAL, lvl+1);
  persist();
  const head = document.getElementById("head-"+current.killerIdx);
  if(head) head.classList.add("killer-glow");
  setTimeout(()=>showResult(true, stars), 700);
}

function revealPose(c){
  if(c.method.id==="strangle") return "rope";
  if(c.method.weapon && c.method.weapon!=="none" && c.method.weapon!=="poison") return "attack0";
  return "idle";
}

function showResult(correct, stars){
  const c = current, Td = I18N[lang];
  const names = I18N[lang].names;
  const k = c.suspects[c.killerIdx];
  const pose = revealPose(c);
  const splat = c.method.blood ? `<img src="assets/fx/splat08.png" style="position:absolute;width:120px;height:120px;left:50%;top:54%;transform:translate(-50%,-50%);opacity:.85;pointer-events:none" alt="">` : "";
  const cluesList = c.cluesOrder.map(kk=>{
    const raw=c.signature[kk];
    const vlabel=(kk==="hat"||kk==="glasses"||kk==="blood")?Td.val.bool[raw]:(Td.val[kk]?Td.val[kk][raw]:raw);
    return `<div style="display:flex;gap:8px;align-items:flex-start;margin:5px 0"><span style="color:var(--green)">${iconSvg("check")}</span><span>${Td.clue[kk](vlabel,raw)}</span></div>`;
  }).join("");
  const starStr = "★".repeat(stars)+"☆".repeat(3-stars);
  const html = `
    <div class="big-ic ok">${iconSvg("check")}</div>
    <h2>${Td.correctTitle}</h2>
    <div class="killer-reveal">
      <div style="position:relative;width:118px;height:150px">
        <img src="assets/chars/${k.model}_${pose}.png" alt="" style="width:118px;height:150px;object-fit:contain">
        ${splat}
      </div>
      <div class="name">${Td.killerWas} <b>${names[k.nameIdx]}</b></div>
    </div>
    <div class="explain">
      <b style="color:var(--gold)">${Td.cluesTitle}:</b>
      ${cluesList}
      <div style="margin-top:8px">${ln(stars)} ${Td.stars[stars]||""} · ${iconSvg("star")} ${ln(totalStars())} ${Td.totalScore}</div>
    </div>
    <div class="row-btns">
      <button class="btn ghost" data-action="map">${Td.mapBtn}</button>
      <button class="btn ghost" data-action="retry">${iconSvg("retry")} ${Td.retryBtn}</button>
      ${currentLevel<TOTAL?`<button class="btn" data-action="next">${Td.nextBtn} ${iconSvg("arrow_left")}</button>`:`<button class="btn" data-action="map">${Td.mapBtn}</button>`}
    </div>`;
  openModal(html);
}

/* ---------- review overlay ---------- */
function openReview(){
  if(!current) return;
  const Td = I18N[lang];
  const positions = [[262,120],[78,138],[210,165],[330,90],[150,60],[300,150]];
  const steps = [{cap:Td.reviewIntro, pos:[200,100]}].concat(
    current.cluesOrder.map((kk,idx)=>{
      const raw=current.signature[kk];
      const vlabel=(kk==="hat"||kk==="glasses"||kk==="blood")?Td.val.bool[raw]:(Td.val[kk]?Td.val[kk][raw]:raw);
      return { cap: Td.clue[kk](vlabel,raw), pos: positions[(idx+1)%positions.length] };
    })
  );
  let idx=0;
  const review = document.getElementById("review");
  review.innerHTML = `
    <div class="modal">
      <h2>${iconSvg("magnifier")} ${Td.reviewTitle}</h2>
      <div class="review-stage" id="rv-stage">
        ${buildScene(current)}
        <div class="scan-ring" id="rv-ring"></div>
      </div>
      <div class="review-cap" id="rv-cap"></div>
      <div class="row-btns">
        <button class="btn ghost" data-action="close-review">${Td.close}</button>
        <button class="btn" data-action="close-review">${Td.skip}</button>
      </div>
    </div>`;
  review.classList.add("active");
  const ring = document.getElementById("rv-ring");
  const cap = document.getElementById("rv-cap");
  function showStep(){
    const s = steps[idx];
    ring.style.left = (s.pos[0]/400*100)+"%";
    ring.style.top  = (s.pos[1]/200*100)+"%";
    ring.classList.add("on");
    cap.innerHTML = `<span class="step">${ln(idx+1)}/${ln(steps.length)}</span> ${s.cap}`;
  }
  showStep();
  reviewTimer = setInterval(()=>{
    idx++;
    if(idx>=steps.length){ clearInterval(reviewTimer); reviewTimer=null; ring.classList.remove("on"); cap.innerHTML = `<span class="step">✓</span> ${Td.close}`; return; }
    showStep();
  }, 2000);
}
function closeReview(){ if(reviewTimer){clearInterval(reviewTimer);reviewTimer=null;} document.getElementById("review").classList.remove("active"); }

/* ---------- tutorial coachmarks ---------- */
const COACH_TARGETS = ["coach-scene","coach-clues","coach-suspects","coach-accuse"];
function startCoach(){
  coachStep = 0;
  showCoach();
}
function showCoach(){
  const Td = I18N[lang];
  const id = COACH_TARGETS[coachStep];
  const el = document.getElementById(id);
  const ov = document.getElementById("coach");
  if(!el){ finishCoach(); return; }
  const r = el.getBoundingClientRect();
  const pad=8;
  ov.innerHTML = `<div class="spotlight" style="left:${r.left-pad}px;top:${r.top-pad}px;width:${r.width+pad*2}px;height:${r.height+pad*2}px"></div>`;
  const bubble = document.createElement("div");
  bubble.className="coach";
  const last = coachStep===COACH_TARGETS.length-1;
  const nextLabel = lang==="fa" ? "بعد" : "Next";
  bubble.innerHTML = `${Td.tut[coachStep]}<div class="next"><button data-action="coach-next">${last?Td.continueBtn:nextLabel}</button></div>`;
  // place bubble
  document.body.appendChild(bubble);
  const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
  let top = r.bottom+10;
  if(top+bh > window.innerHeight-10) top = Math.max(10, r.top-bh-10);
  let left = Math.min(Math.max(10, r.left), window.innerWidth-bw-10);
  bubble.style.top = top+"px"; bubble.style.left = left+"px";
  ov.appendChild(bubble);
}
function coachNext(){
  coachStep++;
  const old = document.querySelector(".coach"); if(old) old.remove();
  if(coachStep>=COACH_TARGETS.length){ finishCoach(); return; }
  showCoach();
}
function finishCoach(){
  save.tutorialDone = true; persist();
  document.getElementById("coach").innerHTML="";
  toast(I18N[lang].tutorialDone+" ✓");
}

/* ---------- modals ---------- */
function openModal(html){
  const ov = document.getElementById("overlay");
  ov.innerHTML = `<div class="modal">${html}</div>`;
  ov.classList.add("active");
}
function closeModal(){ document.getElementById("overlay").classList.remove("active"); }

function openHowTo(){
  const Td=I18N[lang];
  openModal(`<h2>${iconSvg("info")} ${Td.howToTitle}</h2><div class="explain">${Td.howToBody}</div>
    <div class="row-btns"><button class="btn block" data-action="close-modal">${Td.close}</button></div>`);
}
function openSettings(){
  const Td=I18N[lang];
  openModal(`
    <h2>${iconSvg("gear")} ${Td.settingsTitle}</h2>
    <div class="toggle-row"><span>${Td.score}</span><span class="counter"><span class="star-mini">${iconSvg("star")}</span> ${ln(totalStars())}</span></div>
    <div class="toggle-row"><span>${Td.soundLabel}</span>
      <button class="seg" style="width:auto" data-action="sound"><span class="sel" style="padding:6px 14px;background:${save.sound?'linear-gradient(180deg,var(--gold-2),var(--gold))':'transparent'};color:${save.sound?'#241a00':'var(--txt-dim)'};border-radius:999px">${save.sound?(lang==='fa'?'روشن':'On'):(lang==='fa'?'خاموش':'Off')}</span></button>
    </div>
    <div class="toggle-row"><span>${Td.langBtn==='EN'?'زبان / Language':'Language / زبان'}</span>
      <div class="seg" style="width:160px">
        <button class="${lang==='fa'?'sel':''}" data-action="lang-fa">فا</button>
        <button class="${lang==='en'?'sel':''}" data-action="lang-en">EN</button>
      </div>
    </div>
    <div class="toggle-row" style="border:none"><span>${Td.creditsTitle}</span></div>
    <div class="credits-list">${Td.creditsBody}</div>
    <div class="row-btns" style="margin-top:14px">
      <button class="btn ghost" data-action="reset">${iconSvg("retry")} ${Td.resetLabel}</button>
      <button class="btn" data-action="close-modal">${Td.close}</button>
    </div>`);
}

/* ---------- actions ---------- */
function handleAction(act, i, el){
  switch(act){
    case "start": {
      const inp = document.getElementById("nameInput");
      if(inp && inp.value.trim()) save.playerName = inp.value.trim();
      persist();
      if(!save.tutorialDone){ loadLevel(1, true); }
      else { screen="map"; renderMap(); }
      break;
    }
    case "map": screen="map"; renderMap(); closeModal(); break;
    case "back":
      if(screen==="game"){ screen="map"; renderMap(); }
      else { screen="welcome"; renderWelcome(); }
      break;
    case "play": loadLevel(i, false); break;
    case "accuse": accuse(i); break;
    case "retry": closeModal(); loadLevel(currentLevel, false); break;
    case "next": closeModal(); loadLevel(Math.min(TOTAL, currentLevel+1), false); break;
    case "review": openReview(); break;
    case "close-review": closeReview(); break;
    case "howto": openHowTo(); break;
    case "settings": openSettings(); break;
    case "close-modal": closeModal(); break;
    case "sound":
      save.sound = !save.sound; persist();
      if(save.sound) beep("click");
      // refresh visible toggles
      if(screen==="game") renderGame(); else if(screen==="map") renderMap(); else renderWelcome();
      const ov=document.getElementById("overlay"); if(ov.classList.contains("active")) openSettings();
      break;
    case "lang": setLang(lang==="fa"?"en":"fa"); break;
    case "lang-fa": setLang("fa"); break;
    case "lang-en": setLang("en"); break;
    case "reset":
      if(confirm(lang==="fa"?"همه پیشرفت پاک بشه؟":"Erase all progress?")){
        save = defaultSave(); persist(); closeModal(); screen="welcome"; renderWelcome();
      }
      break;
    case "coach-next": coachNext(); break;
  }
}

function setLang(l){
  lang = l; save.lang = l; persist();
  document.documentElement.lang = l;
  document.documentElement.dir = (l==="fa")?"rtl":"ltr";
  // re-render whatever is on screen
  if(screen==="welcome") renderWelcome();
  else if(screen==="game") renderGame();
  else if(screen==="map") renderMap();
  const ov=document.getElementById("overlay");
  if(ov.classList.contains("active") && current && screen==="game" && document.querySelector(".killer-reveal")) showResult(true, save.stars[current.level]||1);
}

/* ---------- toast ---------- */
let toastT=null;
function toast(msg){
  const t=document.getElementById("toast");
  t.innerHTML=msg; t.classList.add("show");
  clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove("show"), 2400);
}

/* ---------- boot ---------- */
const app = document.getElementById("app");
document.documentElement.lang = lang;
document.documentElement.dir = (lang==="fa")?"rtl":"ltr";
document.body.insertAdjacentHTML("beforeend", '<div id="overlay" class="overlay"></div><div id="review" class="overlay"></div><div id="coach"></div>');

document.addEventListener("click", (e)=>{
  const a = e.target.closest("[data-action]");
  if(!a) return;
  handleAction(a.dataset.action, a.dataset.i!==undefined?+a.dataset.i:null, a);
});

renderWelcome();

})();
