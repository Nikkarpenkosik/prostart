(() => {
  'use strict';
  // WINTER_PURE_START
  function snowAllowed(a11y,reduced,hidden,preference){return !a11y&&!reduced&&!hidden&&preference!=='0';}
  function snowCount(width){return width<680?24:36;}
  // WINTER_PURE_END

  const canvas=document.getElementById('winterSnow');
  const toggle=document.getElementById('snowToggle');
  if(!canvas){if(toggle)toggle.disabled=true;return;}
  const context=canvas.getContext('2d');
  if(!context){if(toggle)toggle.disabled=true;return;}

  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let preference=null;
  try{preference=localStorage.getItem('prostartSnow');}catch(_){}
  let width=0,height=0,ratio=1,flakes=[],frame=0,lastTime=0;

  const a11yEnabled=()=>document.documentElement.dataset.a11y==='1';
  const allowed=()=>snowAllowed(a11yEnabled(),motion.matches,document.hidden,preference);
  const label=key=>document.documentElement.lang==='be'?(window.I18N_BE&&window.I18N_BE[key])||key:key;

  function clearSnow(){context.clearRect(0,0,width,height);}
  function createFlake(anyHeight=true){
    return {
      x:Math.random()*width,
      y:anyHeight?Math.random()*height:-8,
      radius:1.2+Math.random()*2.5,
      speed:13+Math.random()*25,
      drift:(Math.random()-.5)*12,
      phase:Math.random()*Math.PI*2,
      opacity:.35+Math.random()*.5
    };
  }
  function resizeSnow(){
    width=window.innerWidth;height=window.innerHeight;ratio=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.max(1,Math.round(width*ratio));canvas.height=Math.max(1,Math.round(height*ratio));
    context.setTransform(ratio,0,0,ratio,0,0);
    flakes=Array.from({length:snowCount(width)},()=>createFlake(true));
    clearSnow();
  }
  function drawSnow(seconds){
    clearSnow();
    for(const flake of flakes){
      flake.phase+=seconds*.7;
      flake.y+=flake.speed*seconds;flake.x+=(flake.drift+Math.sin(flake.phase)*7)*seconds;
      if(flake.y>height+8){Object.assign(flake,createFlake(false));}
      if(flake.x<-8)flake.x=width+8;if(flake.x>width+8)flake.x=-8;
      context.globalAlpha=flake.opacity;context.fillStyle='#ffffff';
      context.beginPath();context.arc(flake.x,flake.y,flake.radius,0,Math.PI*2);context.fill();
      if(flake.radius>2.7){
        context.globalAlpha=flake.opacity*.65;context.strokeStyle='#ffffff';context.lineWidth=.8;
        context.beginPath();context.moveTo(flake.x-flake.radius*1.8,flake.y);context.lineTo(flake.x+flake.radius*1.8,flake.y);context.moveTo(flake.x,flake.y-flake.radius*1.8);context.lineTo(flake.x,flake.y+flake.radius*1.8);context.stroke();
      }
    }
    context.globalAlpha=1;
  }
  function stopSnow(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;lastTime=0;clearSnow();
  }
  function tick(time){
    frame=0;
    if(!allowed()){stopSnow();return;}
    const seconds=lastTime?Math.min((time-lastTime)/1000,.05):0;lastTime=time;
    drawSnow(seconds);
    frame=requestAnimationFrame(tick);
  }
  function updateToggle(){
    if(!toggle)return;
    const blocked=a11yEnabled()||motion.matches;
    const active=!blocked&&preference!=='0';
    toggle.disabled=blocked;toggle.setAttribute('aria-pressed',String(active));
    const text=blocked?'Снег отключён в режиме для слабовидящих или при уменьшении движения':active?'Выключить снег':'Включить снег';
    toggle.setAttribute('aria-label',label(text));toggle.title=label(text);
  }
  function refreshSnow(){
    updateToggle();
    if(!allowed()){stopSnow();return;}
    if(!frame)frame=requestAnimationFrame(tick);
  }

  toggle?.addEventListener('click',()=>{
    preference=preference==='0'?'1':'0';
    try{localStorage.setItem('prostartSnow',preference);}catch(_){}
    refreshSnow();
  });
  document.addEventListener('visibilitychange',refreshSnow);
  document.addEventListener('prostart:a11y',refreshSnow);
  document.addEventListener('prostart:lang',updateToggle);
  window.addEventListener('resize',()=>{resizeSnow();refreshSnow();},{passive:true});
  if(motion.addEventListener)motion.addEventListener('change',refreshSnow);else motion.addListener(refreshSnow);
  resizeSnow();refreshSnow();
})();
