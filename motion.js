(() => {
  'use strict';
  // MOTION_PURE_START
  function wrapIndex(index,length){return length?(index%length+length)%length:0;}
  function canAutoAdvance(state){return state.count>1&&!state.paused&&!state.hovered&&!state.focused&&!state.hidden&&!state.reduced&&!state.a11y;}
  // MOTION_PURE_END

  function initHeroCarousel(){
    const root=document.getElementById('heroCarousel');
    if(!root)return;
    const images=[document.getElementById('heroImageA'),document.getElementById('heroImageB')];
    const title=document.getElementById('heroTitle'),meta=document.getElementById('heroMeta');
    const dots=document.getElementById('heroDots'),pauseButton=document.getElementById('heroPause');
    const previous=document.getElementById('heroPrev'),next=document.getElementById('heroNext');
    const controls=root.querySelector('.hero-controls'),caption=document.getElementById('heroCaption');
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let slides=[],index=0,active=0,timer=0,paused=false,hovered=false,focused=false;
    const state=()=>({paused,hovered,focused,hidden:document.hidden,reduced:motion.matches,a11y:document.documentElement.dataset.a11y==='1',count:slides.length});
    const translate=key=>document.documentElement.lang==='be'?((window.I18N_BE||{})[key]||key):key;

    function stop(){clearTimeout(timer);timer=0;}
    function schedule(){
      stop();
      if(!canAutoAdvance(state()))return;
      timer=setTimeout(()=>{show(index+1,false);schedule();},4500);
    }
    function updateDots(){
      [...dots.children].forEach((dot,i)=>{
        dot.setAttribute('aria-pressed',String(i===index));
        dot.setAttribute('aria-label',`${i+1} / ${slides.length}: ${slides[i].title}`);
      });
    }
    function show(nextIndex,manual=true){
      if(!slides.length)return;
      index=wrapIndex(nextIndex,slides.length);
      const incoming=images[1-active],outgoing=images[active],slide=slides[index];
      incoming.src=slide.image;
      incoming.alt=`${slide.title}, ${slide.school}, ${slide.city}`;
      incoming.removeAttribute('aria-hidden');
      outgoing.setAttribute('aria-hidden','true');
      incoming.classList.add('is-active');outgoing.classList.remove('is-active');active=1-active;
      title.textContent=slide.title;meta.textContent=`${slide.school} · ${slide.city}`;
      caption.setAttribute('aria-live',manual?'polite':'off');
      updateDots();
    }
    function rebuildDots(){
      dots.replaceChildren();
      slides.forEach((slide,i)=>{
        const button=document.createElement('button');
        button.type='button';button.textContent=String(i+1);
        button.addEventListener('click',()=>{show(i,true);schedule();});
        dots.append(button);
      });
      updateDots();
    }
    function updateLabels(){
      const text=paused?'Продолжить':'Пауза';
      const label=paused?'Возобновить смену фотографий':'Приостановить смену фотографий';
      pauseButton.textContent=translate(text);
      pauseButton.setAttribute('aria-label',translate(label));
      previous.setAttribute('aria-label',translate('Предыдущая фотография'));
      next.setAttribute('aria-label',translate('Следующая фотография'));
      root.setAttribute('aria-label',translate('Фотографии студенческих и волонтёрских отрядов'));
    }
    function fallback(){
      stop();slides=[];controls.hidden=true;
      images[0].src='assets/belarus-youth.jpg';
      images[0].alt='Трое молодых людей обсуждают учёбу и возможности';
      images[0].classList.add('is-active');images[0].removeAttribute('aria-hidden');
      images[1].classList.remove('is-active');images[1].setAttribute('aria-hidden','true');
      title.textContent='ПРОСТАРТ';meta.textContent='Возможности для молодёжи Беларуси';
    }
    function load(slide){
      return new Promise(resolve=>{
        const image=new Image();
        image.onload=()=>resolve(slide);image.onerror=()=>resolve(null);image.src=slide.image;
      });
    }

    previous.addEventListener('click',()=>{show(index-1,true);schedule();});
    next.addEventListener('click',()=>{show(index+1,true);schedule();});
    pauseButton.addEventListener('click',()=>{
      paused=!paused;pauseButton.setAttribute('aria-pressed',String(paused));updateLabels();schedule();
    });
    root.addEventListener('mouseenter',()=>{hovered=true;stop();});
    root.addEventListener('mouseleave',()=>{hovered=false;schedule();});
    root.addEventListener('focusin',()=>{focused=true;stop();});
    root.addEventListener('focusout',event=>{if(!root.contains(event.relatedTarget)){focused=false;schedule();}});
    document.addEventListener('visibilitychange',schedule);
    document.addEventListener('prostart:a11y',schedule);
    document.addEventListener('prostart:lang',updateLabels);
    if(motion.addEventListener)motion.addEventListener('change',schedule);else motion.addListener(schedule);

    controls.hidden=true;updateLabels();
    Promise.all((window.HERO_SLIDES||[]).map(load)).then(loaded=>{
      if(!loaded[0]){fallback();return;}
      slides=loaded.filter(Boolean);
      if(!slides.length){fallback();return;}
      rebuildDots();show(0,false);controls.hidden=false;schedule();
    }).catch(fallback);
  }

  function initReveals(){
    const selector='.job-card,.activity-card,.vol-squad,.detachment-card,.document-card,.benefit-card,.campaign-card,.news-card,.application-item';
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    let observer;
    if('IntersectionObserver' in window){
      observer=new IntersectionObserver(entries=>{
        for(const entry of entries){
          if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target);}
        }
      },{threshold:.08,rootMargin:'0px 0px 30px'});
    }
    function registerNodes(nodes){
      nodes.forEach((el,order)=>{
        if(el.classList.contains('motion-reveal'))return;
        el.classList.add('motion-reveal');
        el.style.setProperty('--reveal-order',String(Math.min(order,8)));
        if(!observer||reduced.matches||document.documentElement.dataset.a11y==='1')el.classList.add('is-visible');
        else observer.observe(el);
      });
    }
    function register(scope=document){
      const nodes=[];
      if(scope.nodeType===1&&scope.matches?.(selector))nodes.push(scope);
      if(scope.querySelectorAll)nodes.push(...scope.querySelectorAll(selector));
      registerNodes(nodes);
    }
    register();
    const main=document.getElementById('main');
    if(main){
      const mutations=new MutationObserver(records=>{
        const nodes=[];
        for(const record of records)for(const node of record.addedNodes){
          if(node.nodeType!==1)continue;
          if(node.matches?.(selector))nodes.push(node);
          if(node.querySelectorAll)nodes.push(...node.querySelectorAll(selector));
        }
        if(nodes.length)registerNodes(nodes);
      });
      mutations.observe(main,{childList:true,subtree:true});
    }
    document.addEventListener('prostart:a11y',()=>register());
  }

  initHeroCarousel();
  initReveals();
})();
