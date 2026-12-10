# Expressive Winter Interface Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore compact readable typography and clear surfaces while adding a verified five-photo hero carousel, denser snowfall, abundant decorative motion and accessible interface reveals.

**Architecture:** Keep all visual overrides in `winter.css`, keep the single canvas loop isolated in `winter.js`, and put carousel/reveal behaviour in a new dependency-free `motion.js`. Use fixed local slide metadata, DOM `textContent`, CSS transforms and pure VM-testable rules; do not alter the content API, admin CRUD or Telegram code.

**Tech Stack:** Node.js 18+, vanilla browser JavaScript, HTML, CSS, Canvas 2D, IntersectionObserver, Node built-in tests, InAppBrowser verification.

## Global Constraints

- Preserve every existing page, route, form, admin/API workflow and Telegram behaviour.
- Add no runtime dependency and no remote executable library.
- Use only the five local photographs and exact institutional captions defined in the approved spec.
- Do not invent dates, events or actions shown in photographs.
- Normal body text keeps its previous size; the low-vision mode remains enlarged.
- At desktop widths the home title has exactly two intact lines; widths down to 360 px have no horizontal overflow.
- Snow is capped at 96 particles wide / 48 narrow, DPR 2 and one animation frame loop.
- Reduced motion and low-vision mode stop automatic and decorative movement without disabling manual controls.
- Do not send forms, Telegram messages or broadcasts during testing.
- Stop temporary development servers before the final response.

---

### Task 1: Readable surfaces and compact headings

**Files:**
- Create: `tests/readability.test.js`
- Modify: `index.html:77`
- Modify: `winter.css`
- Modify: `package.json:10`

**Interfaces:**
- Consumes: existing `.home-intro`, `.intro-copy`, `.intro-art` and i18n text nodes.
- Produces: `.hero-title-line`, solid content surfaces and balanced heading rules reused by all later animation tasks.

- [ ] **Step 1: Write the failing readability test**

Create `tests/readability.test.js`:

```js
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'winter.css'),'utf8');
assert.equal((html.match(/class="hero-title-line"/g)||[]).length,2,'Обе фразы H1 должны быть отдельными строками');
assert.match(css,/\.hero-title-line\s*\{[^}]*display:\s*inline-block;[^}]*white-space:\s*nowrap;/s);
assert.match(css,/\.home-intro h1\s*\{[^}]*font-size:\s*clamp\(42px, 4\.25vw, 58px\)/s);
assert.match(css,/text-wrap:\s*balance;/,'Заголовки должны получать сбалансированные переносы');
assert.match(css,/body::before\s*\{[^}]*opacity:\s*\.52;/s,'Зимний фон должен быть смягчён');
assert.match(css,/--muted:\s*#4e5d53;/,'Вторичный текст должен быть темнее');
assert.match(css,/@media \(max-width: 560px\)[\s\S]*?\.home-intro h1\s*\{[^}]*clamp\(29px, 8\.7vw, 38px\)/s);
console.log('PASS: компактный H1, переносы и контрастные поверхности');
```

Add `node tests/readability.test.js &&` immediately before `node tests/winter-behavior.test.js` in the `test` script.

- [ ] **Step 2: Run RED**

Run: `node tests/readability.test.js`
Expected: FAIL because `.hero-title-line` does not exist.

- [ ] **Step 3: Add intact title phrases**

Replace the current H1 with:

```html
<h1><span class="hero-title-line">Первая работа.</span><br/><em class="hero-title-line">С уверенностью.</em></h1>
```

The existing i18n walker will continue translating the two text nodes without changes.

- [ ] **Step 4: Implement contrast and responsive typography**

Append this focused block to `winter.css` so it wins over earlier responsive rules:

```css
/* Читаемая зимняя сцена: плотные поверхности и компактные заголовки. */
:root {
  --muted: #4e5d53;
  --line: #c2cec5;
  --line-strong: #91a397;
  --surface: #ffffff;
  --surface-soft: #f1f6f2;
}
body::before { opacity: .52; }
:root[data-theme="dark"] {
  --muted: #b7c4ba;
  --line: #46534a;
  --line-strong: #74847a;
}
.hero-title-line { display: inline-block; white-space: nowrap; }
.home-intro {
  grid-template-columns: minmax(0, .98fr) minmax(0, 1.02fr);
  gap: 30px;
  background: rgba(255,255,255,.98);
  border-color: rgba(40,110,68,.32);
}
.home-intro h1 { font-size: clamp(42px, 4.25vw, 58px); letter-spacing: -.065em; }
h2, h3, .vol-squad h2, .subpage-hero h1 { text-wrap: balance; }
.vol-school, .activity-card-copy p, .job-employer, .job-location { overflow-wrap: break-word; }
.filter-panel, .news-rail, .job-card, .subpage-hero,
.document-card, .mission-panel, .eligibility-panel,
.partner-submit-panel, .campaign-card, .vol-squad {
  background: var(--surface);
  border-color: var(--line);
}
:root[data-theme="dark"] body::before { opacity: .28; }
@media (max-width: 820px) {
  .home-intro h1 { font-size: clamp(34px, 6vw, 46px); }
}
@media (max-width: 560px) {
  .home-intro h1 { font-size: clamp(29px, 8.7vw, 38px); }
}
```

Do not change the existing `html[data-a11y="1"] body { font-size:20px }` or control-size overrides.

- [ ] **Step 5: Run GREEN and regression tests**

Run: `node tests/readability.test.js && npm test && git diff --check`
Expected: all existing suites and the new readability suite PASS.

- [ ] **Step 6: Commit**

```bash
git add index.html winter.css tests/readability.test.js package.json
git commit -m "Restore compact headings and readable surfaces"
```

---

### Task 2: Verified five-photo hero carousel

**Files:**
- Create: `data/hero-slides.js`
- Create: `motion.js`
- Create: `tests/motion-behavior.test.js`
- Modify: `index.html:15-22,81-83`
- Modify: `winter.css`
- Modify: `data/i18n.js`
- Modify: `server.js:463`
- Modify: `package.json:10`

**Interfaces:**
- Consumes: `window.HERO_SLIDES`, `#heroCarousel`, `#heroImageA`, `#heroImageB`, `#heroTitle`, `#heroMeta`, `#heroDots`, `#heroPrev`, `#heroNext`, `#heroPause`.
- Produces: `wrapIndex(index,length)`, `canAutoAdvance(state)`, `initHeroCarousel()` and document event compatibility with `prostart:a11y` / `prostart:lang`.

- [ ] **Step 1: Write failing carousel tests**

Create `tests/motion-behavior.test.js`:

```js
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const motionPath=path.join(root,'motion.js');
assert.ok(fs.existsSync(motionPath),'Должен существовать motion.js');
const source=fs.readFileSync(motionPath,'utf8');
const start=source.indexOf('  // MOTION_PURE_START');
const end=source.indexOf('  // MOTION_PURE_END',start);
assert.ok(start>=0&&end>start);
const pure={};vm.createContext(pure);vm.runInContext(source.slice(start,end),pure);
assert.equal(pure.wrapIndex(-1,5),4);
assert.equal(pure.wrapIndex(5,5),0);
assert.equal(pure.wrapIndex(2,0),0);
assert.equal(pure.canAutoAdvance({paused:false,hovered:false,focused:false,hidden:false,reduced:false,a11y:false,count:5}),true);
for(const key of ['paused','hovered','focused','hidden','reduced','a11y']){
  const state={paused:false,hovered:false,focused:false,hidden:false,reduced:false,a11y:false,count:5};state[key]=true;
  assert.equal(pure.canAutoAdvance(state),false,key);
}
assert.equal(pure.canAutoAdvance({paused:false,hovered:false,focused:false,hidden:false,reduced:false,a11y:false,count:1}),false);
const dataContext={window:{}};vm.createContext(dataContext);
vm.runInContext(fs.readFileSync(path.join(root,'data/hero-slides.js'),'utf8'),dataContext);
const slides=dataContext.window.HERO_SLIDES;
assert.equal(slides.length,5);
for(const slide of slides){
  assert.ok(slide.id&&slide.title&&slide.school&&slide.city);
  assert.match(slide.image,/^assets\/(squads|volunteers)\//);
  assert.ok(fs.existsSync(path.join(root,slide.image)),slide.image);
}
assert.doesNotMatch(source,/\.innerHTML\s*=/,'Подписи карусели выводятся через textContent');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const id of ['heroCarousel','heroImageA','heroImageB','heroTitle','heroMeta','heroDots','heroPrev','heroNext','heroPause'])assert.ok(html.includes(`id="${id}"`),id);
assert.ok(html.includes('src="data/hero-slides.js"'));
assert.ok(html.includes('src="motion.js"'));
const server=fs.readFileSync(path.join(root,'server.js'),'utf8');
assert.match(server,/PUBLIC_TOP = new Set\(\[[^\]]*'motion\.js'/s);
console.log('PASS: пять локальных слайдов, циклы, пауза и безопасный вывод');
```

Add `node tests/motion-behavior.test.js &&` before the winter test in `package.json`.

- [ ] **Step 2: Run RED**

Run: `node tests/motion-behavior.test.js`
Expected: FAIL with `Должен существовать motion.js`.

- [ ] **Step 3: Create exact local slide data**

Create `data/hero-slides.js`:

```js
window.HERO_SLIDES = [
  {id:'ggmk-dsk',title:'Отряд ГГМК на «Гомельском ДСК»',school:'Гомельский государственный машиностроительный колледж',city:'Гомель',image:'assets/squads/ggmk-dsk-6493.jpg'},
  {id:'brsu-nashe-leto',title:'«Наше лето» имени Зины Портновой',school:'Брестский государственный университет имени А.С. Пушкина',city:'Брест',image:'assets/squads/brsu-nashe-leto-1.webp'},
  {id:'psu-zodchie',title:'ССО «Зодчие»',school:'Полоцкий государственный университет имени Евфросинии Полоцкой',city:'Новополоцк',image:'assets/squads/psu-zodchie.webp'},
  {id:'vsu-stal',title:'СПрО «Сталь» имени П.В. Кондратьева',school:'Витебский государственный университет имени П.М. Машерова',city:'Витебск',image:'assets/squads/vsu-stal-1.webp'},
  {id:'bntu-otkrytaya-dusha',title:'Волонтёрский отряд «Открытая душа»',school:'Белорусский национальный технический университет · инженерно-педагогический факультет',city:'Минск',image:'assets/volunteers/bntu-otkrytaya-dusha-1.webp'}
];
```

- [ ] **Step 4: Add semantic fallback markup and scripts**

Replace `.intro-art` with:

```html
<div class="intro-art hero-carousel" id="heroCarousel" aria-label="Фотографии студенческих и волонтёрских отрядов" aria-roledescription="карусель">
  <div class="hero-stage">
    <img alt="Отряд ГГМК на «Гомельском ДСК», Гомель" class="hero-image is-active" id="heroImageA" src="assets/squads/ggmk-dsk-6493.jpg"/>
    <img alt="" aria-hidden="true" class="hero-image" id="heroImageB" src="assets/squads/ggmk-dsk-6493.jpg"/>
    <div class="hero-caption" id="heroCaption" aria-live="off"><strong id="heroTitle">Отряд ГГМК на «Гомельском ДСК»</strong><span id="heroMeta">Гомельский государственный машиностроительный колледж · Гомель</span></div>
  </div>
  <div class="hero-controls">
    <button aria-label="Предыдущая фотография" id="heroPrev" type="button">←</button>
    <div aria-label="Выбор фотографии" class="hero-dots" id="heroDots" role="group"></div>
    <button aria-label="Следующая фотография" id="heroNext" type="button">→</button>
    <button aria-label="Приостановить смену фотографий" aria-pressed="false" class="hero-pause" id="heroPause" type="button">Пауза</button>
  </div>
</div>
```

Load `data/hero-slides.js` before `app.js`, then `motion.js` after `winter.js`. Add `'motion.js'` to `PUBLIC_TOP`; `data` is already public.

- [ ] **Step 5: Implement pure rules and carousel controller**

Start `motion.js` with this complete public-rule block:

```js
(() => {
  'use strict';
  // MOTION_PURE_START
  function wrapIndex(index,length){return length?(index%length+length)%length:0;}
  function canAutoAdvance(state){return state.count>1&&!state.paused&&!state.hovered&&!state.focused&&!state.hidden&&!state.reduced&&!state.a11y;}
  // MOTION_PURE_END
```

Continue the same IIFE with `initHeroCarousel()` implementing these exact operations:

```js
function initHeroCarousel(){
  const root=document.getElementById('heroCarousel');
  if(!root)return;
  const images=[document.getElementById('heroImageA'),document.getElementById('heroImageB')];
  const title=document.getElementById('heroTitle'),meta=document.getElementById('heroMeta');
  const dots=document.getElementById('heroDots'),pauseButton=document.getElementById('heroPause');
  const controls=root.querySelector('.hero-controls'),caption=document.getElementById('heroCaption');
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let slides=[],index=0,active=0,timer=0,paused=false,hovered=false,focused=false;
  const state=()=>({paused,hovered,focused,hidden:document.hidden,reduced:motion.matches,a11y:document.documentElement.dataset.a11y==='1',count:slides.length});
  function stop(){clearTimeout(timer);timer=0;}
  function schedule(){
    stop();
    if(!canAutoAdvance(state()))return;
    timer=setTimeout(()=>{show(index+1,false);schedule();},4500);
  }
  function updateDots(){
    [...dots.children].forEach((dot,i)=>{dot.setAttribute('aria-pressed',String(i===index));dot.setAttribute('aria-label',`${i+1} / ${slides.length}: ${slides[i].title}`);});
  }
  function show(next,manual=true){
    if(!slides.length)return;
    index=wrapIndex(next,slides.length);
    const incoming=images[1-active],outgoing=images[active],slide=slides[index];
    incoming.src=slide.image;incoming.alt=`${slide.title}, ${slide.school}, ${slide.city}`;incoming.removeAttribute('aria-hidden');
    outgoing.setAttribute('aria-hidden','true');
    incoming.classList.add('is-active');outgoing.classList.remove('is-active');active=1-active;
    title.textContent=slide.title;meta.textContent=`${slide.school} · ${slide.city}`;
    caption.setAttribute('aria-live',manual?'polite':'off');
    updateDots();
  }
  function rebuildDots(){
    dots.replaceChildren();slides.forEach((slide,i)=>{const b=document.createElement('button');b.type='button';b.textContent=String(i+1);b.addEventListener('click',()=>{show(i,true);schedule();});dots.append(b);});updateDots();
  }
  function fallback(){
    stop();slides=[];controls.hidden=true;images[0].src='assets/belarus-youth.jpg';images[0].alt='Трое молодых людей обсуждают учёбу и возможности';images[0].classList.add('is-active');images[1].classList.remove('is-active');title.textContent='ПРОСТАРТ';meta.textContent='Возможности для молодёжи Беларуси';
  }
  function load(slide){return new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(slide);img.onerror=()=>resolve(null);img.src=slide.image;});}
  document.getElementById('heroPrev').addEventListener('click',()=>{show(index-1,true);schedule();});
  document.getElementById('heroNext').addEventListener('click',()=>{show(index+1,true);schedule();});
  pauseButton.addEventListener('click',()=>{paused=!paused;pauseButton.setAttribute('aria-pressed',String(paused));updatePauseLabel();schedule();});
  root.addEventListener('mouseenter',()=>{hovered=true;stop();});
  root.addEventListener('mouseleave',()=>{hovered=false;schedule();});
  root.addEventListener('focusin',()=>{focused=true;stop();});
  root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget)){focused=false;schedule();}});
  document.addEventListener('visibilitychange',schedule);
  document.addEventListener('prostart:a11y',schedule);
  if(motion.addEventListener)motion.addEventListener('change',schedule);else motion.addListener(schedule);
  controls.hidden=true;
  Promise.all((window.HERO_SLIDES||[]).map(load)).then(loaded=>{
    slides=loaded.filter(Boolean);
    if(!slides.length){fallback();return;}
    if(!loaded[0]&&loaded.some(Boolean)){slides=[];fallback();return;}
    rebuildDots();show(0,false);controls.hidden=false;schedule();
  }).catch(fallback);
}
initHeroCarousel();
})();
```

Add these exact i18n entries: `Пауза → Паўза`, `Продолжить → Працягнуць`, `Предыдущая фотография → Папярэдняя фатаграфія`, `Следующая фотография → Наступная фатаграфія`, `Приостановить смену фотографий → Прыпыніць змену фатаграфій`, `Возобновить смену фотографий → Аднавіць змену фатаграфій`. Insert this function inside `initHeroCarousel()` before `fallback()`:

```js
function updatePauseLabel(){
  const be=document.documentElement.lang==='be',dict=window.I18N_BE||{};
  const text=paused?'Продолжить':'Пауза';
  const label=paused?'Возобновить смену фотографий':'Приостановить смену фотографий';
  pauseButton.textContent=be?(dict[text]||text):text;
  pauseButton.setAttribute('aria-label',be?(dict[label]||label):label);
}
document.addEventListener('prostart:lang',updatePauseLabel);
updatePauseLabel();
```

Dynamic institutional captions remain Russian as elsewhere.

- [ ] **Step 6: Style crossfade and controls**

Append:

```css
.hero-carousel { position: relative; overflow: hidden; min-height: 330px; }
.hero-stage { position:absolute; inset:0; }
.hero-image { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:0; transform:scale(1.06); transition:opacity .8s ease,transform 4.5s ease; }
.hero-image.is-active { opacity:1; transform:scale(1); }
.hero-caption { position:absolute; left:14px; right:14px; bottom:58px; display:grid; gap:3px; padding:12px 14px; border:1px solid rgba(255,255,255,.55); border-radius:13px; background:rgba(20,35,27,.88); color:#fff; }
.hero-caption strong { font-size:14px; line-height:1.35; }
.hero-caption span { font-size:10px; line-height:1.45; color:#f2f5f2; }
.hero-controls { position:absolute; z-index:2; left:14px; right:14px; bottom:13px; display:flex; align-items:center; gap:7px; }
.hero-controls[hidden] { display:none; }
.hero-controls button { min-width:36px; min-height:36px; border:1px solid var(--line-strong); border-radius:999px; background:#fff; color:#183c29; cursor:pointer; }
.hero-dots { display:flex; gap:5px; flex:1; justify-content:center; }
.hero-dots button { min-width:25px; width:25px; min-height:25px; height:25px; padding:0; font-size:10px; }
.hero-dots button[aria-pressed="true"] { background:var(--green-action); color:#fff; }
.hero-controls .hero-pause { padding:0 12px; font-size:11px; }
@media (max-width:560px) { .hero-carousel { min-height:280px; } .hero-caption { bottom:60px; } .hero-controls { gap:5px; } .hero-controls .hero-pause { padding:0 8px; } }
@media (prefers-reduced-motion:reduce) { .hero-image { transition:none; transform:none; } }
html[data-a11y="1"] .hero-image { transition:none; transform:none; }
```

- [ ] **Step 7: Run GREEN and browser smoke checks**

Run: `node --check motion.js && node tests/motion-behavior.test.js && npm test`
Expected: PASS. In the browser verify five captions, next/previous wrap, dots, pause, focus pause, hidden-tab pause and broken-image fallback without form submissions.

- [ ] **Step 8: Commit**

```bash
git add data/hero-slides.js motion.js tests/motion-behavior.test.js index.html winter.css data/i18n.js server.js package.json
git commit -m "Add verified animated hero carousel"
```

---

### Task 3: Denser snow and abundant ambient motion

**Files:**
- Modify: `winter.js:5,24-56,69-94`
- Modify: `winter.css`
- Modify: `index.html:25-28,62`
- Modify: `data/i18n.js`
- Modify: `tests/winter-behavior.test.js:23-26`

**Interfaces:**
- Consumes: existing `localStorage.prostartSnow`, `prostart:a11y`, reduced-motion media query and snow toggle.
- Produces: `snowCount(width)` with 48/96 limits and `html[data-effects="off"]` for stopping ambient CSS animation.

- [ ] **Step 1: Change tests to the approved limits and effect switch**

Replace the four count assertions with:

```js
assert.equal(context.snowCount(390),48);
assert.equal(context.snowCount(679),48);
assert.equal(context.snowCount(680),96);
assert.equal(context.snowCount(1440),96);
assert.match(source,/dataset\.effects\s*=\s*active\s*\?\s*'on'\s*:\s*'off'/);
```

Immediately after the existing `const css=fs.readFileSync(...)` declaration in the same test, add:

```js
assert.match(css,/html\[data-effects="off"\][^{]*\.winter-decoration/);
```

- [ ] **Step 2: Run RED**

Run: `node tests/winter-behavior.test.js`
Expected: FAIL on the old 24/36 values.

- [ ] **Step 3: Intensify one safe canvas loop**

Use `function snowCount(width){return width<680?48:96;}` and replace `createFlake` with:

```js
function createFlake(anyHeight=true){
  const near=Math.random()<.2;
  return {
    x:Math.random()*width,
    y:anyHeight?Math.random()*height:-12,
    radius:near?2.8+Math.random()*2.5:1+Math.random()*2.3,
    speed:near?55+Math.random()*55:25+Math.random()*48,
    drift:(Math.random()-.5)*28,
    phase:Math.random()*Math.PI*2,
    opacity:near?.65+Math.random()*.3:.32+Math.random()*.48
  };
}
```

Keep DPR 2, delta cap, recycling and the single RAF guard. In `updateToggle`, immediately after computing `active`, add:

```js
document.documentElement.dataset.effects=active?'on':'off';
```

Set `#winterSnow { z-index:3; }`; header, mobile snow control, toasts and modals keep their higher existing z-indexes. Canvas remains `pointer-events:none`.

- [ ] **Step 4: Add more decorative motion without layout overflow**

Add three more `aria-hidden="true"` snowflake SVGs using classes `winter-decoration-four`, `winter-decoration-five`, `winter-decoration-six`, plus two empty `span.winter-orb` elements. Reuse the existing snowflake path. Append CSS:

```css
#winterSnow { z-index:3; }
.winter-decoration-four { top:35vh; right:16vw; width:38px; height:38px; animation:winter-spin 9s linear infinite; }
.winter-decoration-five { top:72vh; left:20vw; width:62px; height:62px; color:#c10328; animation:winter-spin-drift 13s ease-in-out infinite alternate; }
.winter-decoration-six { top:12vh; right:4vw; width:30px; height:30px; color:#b78210; animation:winter-spin 7s linear infinite reverse; }
.winter-orb { position:fixed; z-index:0; width:16px; height:16px; border:3px solid rgba(193,3,40,.35); border-radius:50%; pointer-events:none; animation:winter-orb-travel 11s ease-in-out infinite alternate; }
.winter-orb-one { top:31vh; left:8vw; }
.winter-orb-two { top:66vh; right:9vw; width:23px; height:23px; border-color:rgba(40,110,68,.4); animation-duration:15s; }
@keyframes winter-spin { to { transform:rotate(360deg); } }
@keyframes winter-spin-drift { from { transform:translate(-14px,-18px) rotate(0); } to { transform:translate(20px,22px) rotate(300deg); } }
@keyframes winter-orb-travel { from { transform:translate(-12px,-30px) scale(.8); } to { transform:translate(28px,35px) scale(1.25); } }
.ribbon-ornament { animation:winter-ribbon 8s linear infinite; background-size:auto 140%; }
@keyframes winter-ribbon { to { background-position:80px center; } }
.proof-icon, .safety-symbol svg { transform-origin:center; animation:winter-icon-turn 9s ease-in-out infinite; }
@keyframes winter-icon-turn { 0%,100% { transform:rotate(-5deg) translateY(0); } 50% { transform:rotate(8deg) translateY(-5px); } }
html[data-effects="off"] .winter-decoration,
html[data-effects="off"] .winter-orb,
html[data-effects="off"] .ribbon-ornament,
html[data-effects="off"] .proof-icon,
html[data-effects="off"] .safety-symbol svg { animation:none !important; }
@media (prefers-reduced-motion:reduce) {
  .winter-orb,.ribbon-ornament,.proof-icon,.safety-symbol svg { animation:none !important; }
}
html[data-a11y="1"] .winter-orb { display:none; }
@media (max-width:820px) {
  .winter-decoration-four,.winter-decoration-six,.winter-orb { display:none; }
  .winter-decoration-five { left:24px; }
}
```

Keep the previously fixed `left:14px` and `right:14px` mobile decorations. Change the toggle’s visible `<span>Снег</span>` to `<span>Эффекты</span>` and add `Эффекты → Эфекты` to i18n. Replace the `text` assignment in `updateToggle()` with:

```js
const text=blocked?'Снег и эффекты отключены в режиме для слабовидящих или при уменьшении движения':active?'Выключить снег и эффекты':'Включить снег и эффекты';
```

Add exact Belarusian dictionary values for those three strings: `Снег і эфекты адключаны ў рэжыме для слабавідушчых або пры памяншэнні руху`, `Выключыць снег і эфекты`, `Уключыць снег і эфекты`.

- [ ] **Step 5: Run GREEN and inspect real pixels**

Run: `node --check winter.js && node tests/winter-behavior.test.js && npm test`
Expected: PASS. Capture a visible browser screenshot and verify many flakes at multiple positions; then turn effects off, reload and confirm snow is cleared and decoration animation names are `none`.

- [ ] **Step 6: Commit**

```bash
git add winter.js winter.css index.html data/i18n.js tests/winter-behavior.test.js
git commit -m "Intensify snowfall and ambient winter motion"
```

---

### Task 4: Interface reveals, microanimations and full verification

**Files:**
- Modify: `motion.js`
- Modify: `winter.css`
- Modify: `tests/motion-behavior.test.js`

**Interfaces:**
- Consumes: existing rendered cards, dynamically updated `#main`, `prefers-reduced-motion`, `data-a11y` and `data-effects`.
- Produces: `initReveals()` using one IntersectionObserver and one MutationObserver; no app/API changes.

- [ ] **Step 1: Add failing reveal tests**

Append to `tests/motion-behavior.test.js` before its final `console.log`:

```js
assert.match(source,/function initReveals\(\)/);
assert.match(source,/new IntersectionObserver\(/);
assert.match(source,/new MutationObserver\(/);
assert.match(source,/--reveal-order/);
const motionCss=fs.readFileSync(path.join(root,'winter.css'),'utf8');
assert.match(motionCss,/\.motion-reveal\.is-visible\s*\{[^}]*animation:\s*prostart-reveal/s);
assert.match(motionCss,/html\[data-a11y="1"\] \.motion-reveal\s*\{[^}]*opacity:\s*1 !important;/s);
assert.match(motionCss,/html\[data-effects="off"\] \.motion-reveal\s*\{[^}]*animation:\s*none !important;/s);
```

- [ ] **Step 2: Run RED**

Run: `node tests/motion-behavior.test.js`
Expected: FAIL because `initReveals()` does not exist.

- [ ] **Step 3: Implement one bounded reveal controller**

Insert `initReveals()` before `initHeroCarousel();` and call both initialisers:

```js
function initReveals(){
  const selector='.job-card,.activity-card,.vol-squad,.detachment-card,.document-card,.benefit-card,.campaign-card,.news-card,.application-item';
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let observer;
  if('IntersectionObserver' in window){
    observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target);}}},{threshold:.08,rootMargin:'0px 0px 30px'});
  }
  function register(scope=document){
    const nodes=[];
    if(scope.nodeType===1&&scope.matches?.(selector))nodes.push(scope);
    if(scope.querySelectorAll)nodes.push(...scope.querySelectorAll(selector));
    for(const el of nodes){
      if(el.classList.contains('motion-reveal'))continue;
      el.classList.add('motion-reveal');
      el.style.setProperty('--reveal-order',String(Math.min(nodes.indexOf(el),8)));
      if(!observer||reduced.matches||document.documentElement.dataset.a11y==='1')el.classList.add('is-visible');
      else observer.observe(el);
    }
  }
  register();
  const mutations=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)register(node);});
  mutations.observe(document.getElementById('main'),{childList:true,subtree:true});
  document.addEventListener('prostart:a11y',()=>register());
}
initHeroCarousel();
initReveals();
```

Remove the earlier standalone `initHeroCarousel();` so each initialiser runs once. The observer only adds classes; it never changes content, click handlers or layout dimensions.

- [ ] **Step 4: Add reveal and interaction CSS**

Append:

```css
.motion-reveal { opacity:0; transform:translateY(24px) scale(.985); }
.motion-reveal.is-visible { opacity:1; transform:none; animation:prostart-reveal .65s cubic-bezier(.2,.75,.25,1) backwards; animation-delay:calc(var(--reveal-order,0) * 65ms); }
@keyframes prostart-reveal { from { opacity:0; transform:translateY(24px) scale(.985); } to { opacity:1; transform:translateY(0) scale(1); } }
.button, .hero-controls button, .filter-submit { transition:transform .2s ease,box-shadow .2s ease,background .2s ease; }
.button:hover, .filter-submit:hover { transform:translateY(-3px); box-shadow:0 9px 20px rgba(30,85,56,.18); }
.button span[aria-hidden="true"], .button > span:last-child { display:inline-block; transition:transform .2s ease; }
.button:hover span[aria-hidden="true"], .button:hover > span:last-child { transform:translateX(5px) rotate(-8deg); }
.activity-card .activity-photo img, .vol-photos img { transition:transform .55s ease,box-shadow .3s ease; }
.activity-card:hover .activity-photo img, .vol-photos img:hover { transform:scale(1.045) rotate(.4deg); }
.nav-dropdown.open .nav-dropdown-panel { animation:prostart-menu-in .28s ease both; }
@keyframes prostart-menu-in { from { opacity:0; transform:translateY(-9px) scale(.98); } to { opacity:1; transform:translateY(0) scale(1); } }
@media (prefers-reduced-motion:reduce) {
  .motion-reveal,.motion-reveal.is-visible { opacity:1; transform:none; animation:none !important; }
}
html[data-a11y="1"] .motion-reveal { opacity:1 !important; transform:none !important; animation:none !important; }
html[data-effects="off"] .motion-reveal { opacity:1 !important; transform:none !important; animation:none !important; }
```

- [ ] **Step 5: Verify all pages, typography and controls**

Run a temporary server with empty Telegram/DeepSeek environment variables. In InAppBrowser:

1. At 1720, 1440, 1024, 820, 390 and 360 px measure `document.documentElement.scrollWidth <= innerWidth` and inspect H1 line rectangles. On desktop the two `.hero-title-line` elements must have equal line-top positions within their own lines and no extra wrapped fragment.
2. Capture home, activity, detachments, volunteer, documents, parents and submit screenshots in light mode; capture home and documents in dark mode. Verify no text sits directly on trees and captions remain readable.
3. Exercise five slides, both arrows, five dots, pause/resume, keyboard focus, reduced motion, low-vision mode and hidden-tab behaviour.
4. Exercise the snow/effects switch and reload; verify real canvas pixels differ between enabled/disabled states.
5. Verify search yields zero for an impossible query and reset restores 17 general jobs; activity still has 20 photos, volunteer 11 squads, lightbox closes by Escape, empty organisation form does not submit, `/admin/` shows login and Belarusian/dark settings persist.

Use this overflow diagnostic when a width fails:

```js
[...document.body.querySelectorAll('*')].filter(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width&&r.height&&s.display!=='none'&&s.visibility!=='hidden'&&(r.left<-.5||r.right>innerWidth+.5)}).map(el=>({tag:el.tagName,cls:el.getAttribute('class'),left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right}));
```

Fix the offending element itself rather than hiding global horizontal overflow.

- [ ] **Step 6: Run complete automated verification**

Run:

```bash
npm test
node --check app.js
node --check winter.js
node --check motion.js
node --check admin/admin.js
node --check server.js
git diff --check
```

Expected: every suite PASS, every syntax check exit 0, no diff whitespace error.

- [ ] **Step 7: Commit and stop the temporary server**

```bash
git add motion.js winter.css tests/motion-behavior.test.js
git commit -m "Add animated interface reveals and interaction polish"
```

Stop the temporary server, confirm port 3000 is closed, leave no Node/npm descendant running and provide the standard Kimi Work preview path/link. Review the final diff and do not commit secrets or local runtime state.
