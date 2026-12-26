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
assert.match(html,/src="motion\.js(?:\?[^"]*)?"/);
const server=fs.readFileSync(path.join(root,'server.js'),'utf8');
assert.match(server,/PUBLIC_TOP = new Set\(\[[^\]]*'motion\.js'/s);
assert.match(source,/function initReveals\(\)/);
assert.match(source,/new IntersectionObserver\(/);
assert.match(source,/new MutationObserver\(/);
assert.match(source,/--reveal-order/);
const motionCss=fs.readFileSync(path.join(root,'winter.css'),'utf8');
assert.match(motionCss,/\.motion-reveal\.is-visible\s*\{[^}]*animation:\s*prostart-reveal/s);
assert.match(motionCss,/html\[data-a11y="1"\] \.motion-reveal\s*\{[^}]*opacity:\s*1 !important;/s);
assert.match(motionCss,/html\[data-effects="off"\] \.motion-reveal\s*\{[^}]*animation:\s*none !important;/s);
assert.match(motionCss,/\.motion-reveal\.is-visible\.job-card:hover,\s*\.motion-reveal\.is-visible\.detachment-card:hover\s*\{[^}]*transform:\s*translateY\(-3px\)/s);
assert.match(motionCss,/@media \(prefers-reduced-motion:reduce\)\s*\{\s*\.motion-reveal,\.motion-reveal\.is-visible\s*\{[^}]*transform:\s*none !important;/s);
console.log('PASS: пять локальных слайдов, циклы, пауза и безопасный вывод');
