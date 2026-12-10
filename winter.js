(() => {
  'use strict';
  // WINTER_PURE_START
  function snowAllowed(a11y,reduced,hidden,preference){return !a11y&&!reduced&&!hidden&&preference!=='0';}
  function snowCount(width){return width<680?48:96;}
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
      context.shadowColor='rgba(36,78,92,.28)';context.shadowBlur=flake.radius>2.7?4:0;
      context.beginPath();context.arc(flake.x,flake.y,flake.radius,0,Math.PI*2);context.fill();
      context.shadowBlur=0;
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
    document.documentElement.dataset.effects=active?'on':'off';
    toggle.disabled=blocked;toggle.setAttribute('aria-pressed',String(active));
    const text=blocked?'Снег и эффекты отключены в режиме для слабовидящих или при уменьшении движения':active?'Выключить снег и эффекты':'Включить снег и эффекты';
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
