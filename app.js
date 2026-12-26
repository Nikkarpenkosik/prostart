/* ПРОСТАРТ — клиентская логика */
(() => {
  'use strict';
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => [...r.querySelectorAll(s)];
  const data = window.APP_DATA || {};
  const catalogJobs = [...(data.jobs || [])].filter(j => !j.detachment && !j.isVolunteer && j.catalogCategory !== 'Студенческие отряды');
  // Реальные вакансии из открытых источников (data/vacancies.js). Выдуманных карточек здесь нет:
  // обычные вакансии приходят только из снимка фида и от организаций, прошедших модерацию.
  const feed = window.VACANCY_FEED || {};
  const feedJobs = (feed.items || []).filter(Boolean).map(v => ({...v, tag: v.tag || 'Вакансия'}));
  let tgBotUsername = 'prostartbrsmbot';
  // VACANCY_PURE_START
  // Статусы вакансии: open (по умолчанию), filled, expired, archived. В каталоге — только открытые и не просроченные.
  function effectiveStatus(j, now = Date.now()) {
    if (j.status && j.status !== 'open') return j.status;
    if (j.validUntil) { const t = new Date(j.validUntil).getTime(); if (Number.isFinite(t) && t < now) return 'expired'; }
    return 'open';
  }
  function isJobOpen(j, now = Date.now()) { return effectiveStatus(j, now) === 'open'; }
  // Возраст: каталог показывает только предложения для подростков 14–18 лет.
  // minAge/maxAge могут быть null — это открытая граница («с 16 лет»).
  function jobAgeRange(j) {
    const toNum = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
    const min = toNum(j.minAge), max = toNum(j.maxAge);
    return { min: Number.isFinite(min) ? min : null, max: Number.isFinite(max) ? max : null };
  }
  function isTeenSuitable(j) {
    const { min, max } = jobAgeRange(j);
    if (min !== null && min > 18) return false;
    if (max !== null && max < 14) return false;
    if (min !== null && max !== null && min > max) return false;
    return true;
  }
  function matchesAge(j, age) {
    if (!age) return true;
    const { min, max } = jobAgeRange(j);
    if (min !== null && age < min) return false;
    if (max !== null && age > max) return false;
    return true;
  }
  // Регионы Беларуси для карты вакансий: «Минск» — отдельный город, «Минский район» — область.
  // Если город не распознан, регион определяем по адресу в описании вакансии.
  function normalizePlace(value) {
    return String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/[’'`]/g, '').replace(/\s+/g, ' ').trim();
  }
  const REGION_CITY_STEMS = {
    brest: ['баранович', 'белоозерск', 'берез', 'брест', 'ганцев', 'городищ', 'давид-город', 'дрогичин', 'жабинк', 'иванов', 'ивацев', 'каменец', 'кобрин', 'коссов', 'лунинец', 'ляхович', 'малорит', 'микашевич', 'пинск', 'пружан', 'столин', 'телехан'],
    vitebsk: ['бешенкович', 'браслав', 'верхнедвинск', 'витебск', 'глубок', 'городок', 'докшиц', 'дубровн', 'лепел', 'лиозн', 'миор', 'новолукомл', 'новополоцк', 'оболь', 'орш', 'освея', 'полоцк', 'постав', 'россон', 'сенн', 'толочин', 'ушач', 'чашник', 'шумилин'],
    gomel: ['брагин', 'буд-кошелев', 'василевич', 'ветк', 'гомел', 'добруш', 'ельск', 'жлобин', 'калинкович', 'корм', 'лельчиц', 'лоев', 'мозыр', 'наровл', 'октябрьск', 'петриков', 'речиц', 'рогачев', 'светлогорск', 'стрешин', 'хойник', 'чечерск'],
    grodno: ['берестовиц', 'волковыс', 'воронов', 'гродн', 'дятлов', 'ивье', 'зельв', 'корелич', 'лид', 'мост', 'новогруд', 'островец', 'ошмян', 'порозов', 'свислоч', 'скидель', 'слоним', 'сморгон', 'щучин'],
    'minsk-region': ['березин', 'борисов', 'боровлян', 'вилейк', 'воложин', 'дзержинск', 'жданович', 'жодин', 'заславл', 'клецк', 'копыл', 'крупк', 'логойск', 'любан', 'марьин', 'мачулищ', 'молодечн', 'мядел', 'несвиж', 'пухович', 'радошкович', 'ратомк', 'рудзенск', 'слуцк', 'смолевич', 'солигорск', 'старые дороги', 'столбц', 'узд', 'фанопол', 'червен'],
    mogilev: ['белынич', 'бобруйск', 'быхов', 'глуск', 'горк', 'дрибин', 'кировск', 'кличев', 'климович', 'костюкович', 'краснополь', 'кричев', 'кругл', 'могилев', 'мстислав', 'осипович', 'славгород', 'хотимск', 'чаус', 'чериков', 'шклов']
  };
  function jobRegion(j) {
    if (!j) return '';
    const city = normalizePlace(j.city);
    if (city === 'минск' || city === 'г. минск' || city === 'город минск' || city === 'minsk') return 'minsk-city';
    for (const key of Object.keys(REGION_CITY_STEMS)) {
      if (REGION_CITY_STEMS[key].some(stem => city.includes(stem))) return key;
    }
    if (city.includes('минск')) return 'minsk-region';
    const address = normalizePlace([j.address, j.description, j.short].filter(Boolean).join(' '));
    if (/(?:^|\s)г\.?\s*минск(?:\s|,|$)|город\s+минск/.test(address)) return 'minsk-city';
    if (/обл\.?\s*брестск|брестская\s+область/.test(address)) return 'brest';
    if (/обл\.?\s*витебск|витебская\s+область/.test(address)) return 'vitebsk';
    if (/обл\.?\s*гомельск|гомельская\s+область/.test(address)) return 'gomel';
    if (/обл\.?\s*гродненск|гродненская\s+область/.test(address)) return 'grodno';
    if (/обл\.?\s*могилевск|могилевская\s+область/.test(address)) return 'mogilev';
    if (/обл\.?\s*минск|минская\s+область/.test(address)) return 'minsk-region';
    return '';
  }
  // VACANCY_PURE_END
  const allJobs = [...catalogJobs, ...feedJobs];
  const jobs = allJobs.filter(j => isJobOpen(j) && isTeenSuitable(j));
  const profiles = data.detachments || [];
  const detachmentJobs = window.DETACHMENT_VACANCIES || [];
  const modal = $('#modalBackdrop'), modalContent = $('#modalContent');
  let currentPage = 'home';
  const squadPages = ['activity','rights','detachments'];
  const volunteerPages = ['volunteer','volunteer-campaigns'];
  function closeSquadMenu(){
    $('#squadMenu')?.classList.remove('open');
    $('#squadMenuToggle')?.setAttribute('aria-expanded','false');
  }
  function closeVolunteerMenu(){
    $('#volunteerMenu')?.classList.remove('open');
    $('#volunteerMenuToggle')?.setAttribute('aria-expanded','false');
  }
  function closeMobileMenu(returnFocus=false){
    const nav=$('#primaryNav'), menu=$('#mobileMenuButton');
    if(!nav||!nav.classList.contains('open'))return;
    nav.classList.remove('open');
    closeSquadMenu();
    closeVolunteerMenu();
    menu?.setAttribute('aria-expanded','false');
    menu?.setAttribute('aria-label','Открыть меню');
    document.body.classList.remove('menu-open');
    if(returnFocus)menu?.focus({preventScroll:true});
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeHref = u => /^https?:\/\//i.test(u || '') ? u : '#';
  function formatDate(value){ const t = new Date(value); return Number.isFinite(t.getTime()) ? t.toLocaleDateString('ru-RU') : ''; }
  function sourceRef(j){
    const url = safeHref(j.sourceUrl || '');
    const name = esc(j.sourceName || 'Открытый источник');
    return url === '#' ? name : `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`;
  }
  // Deep-link отклика через Telegram-бота: ?start=v_<id> (заявка организации или внешняя вакансия ГСЗ).
  function botStartUrl(j){
    const id=String(j&&j.id||''), name=/^[A-Za-z0-9_]{4,32}$/.test(tgBotUsername)?tgBotUsername:'prostartbrsmbot';
    if(!/^[A-Za-z0-9_-]{1,46}$/.test(id))return '';
    return `https://t.me/${name}?start=v_${id}`;
  }
  const icons = {
    helmet:'<path d="M3 15a9 9 0 0 1 18 0v2H3z"/><path d="M12 6v9M3 15h18M7 17v2m10-2v2"/>',
    users:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    graduation:'<path d="m2 10 10-6 10 6-10 6z"/><path d="M6 12v5c4 3 8 3 12 0v-5m4-2v7"/>',
    medical:'<path d="M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11Z"/><path d="M8 12h2l1.2-2.5L13 15l1.2-3H16"/>',
    wheat:'<path d="M12 22V3m0 7c-4 0-6-2-6-5 4 0 6 2 6 5Zm0 4c4 0 6-2 6-5-4 0-6 2-6 5Zm0-9c-3 0-4.5-1.5-4.5-4.5C10.5 3.5 12 5 12 8Z"/>',
    factory:'<path d="M3 21V9l6 3V8l6 4V5h6v16z"/><path d="M7 17h2m3 0h2m3 0h2M17 5V2"/>',
    leaf:'<path d="M20 4c-9 0-15 4-15 11a5 5 0 0 0 5 5c7 0 11-7 10-16Z"/><path d="M4 21c3-6 7-9 13-12"/>'
  };
  // ACCESSIBILITY_BEHAVIOR_START
  function preferredScrollBehavior(a11y,reduced){return a11y||reduced?'auto':'smooth';}
  // ACCESSIBILITY_BEHAVIOR_END
  function showPage(page) {
    if (!$(`[data-page="${page}"]`)) page='home';
    currentPage=page;
    $$('.page-view').forEach(v=>v.classList.toggle('active',v.dataset.page===page));
    $$('.nav-link').forEach(b=>b.classList.toggle('active',b.dataset.nav===page));
    // Меню «Студотряды»: подсвечиваем пункт и родителя, закрываем выпадающий список.
    $$('.nav-dropdown-item').forEach(b=>b.classList.toggle('active',b.dataset.nav===page));
    $('#squadMenuToggle')?.classList.toggle('active',squadPages.includes(page));
    $('#volunteerMenuToggle')?.classList.toggle('active',volunteerPages.includes(page));
    closeSquadMenu();
    closeVolunteerMenu();
    closeMobileMenu();
    try { history.replaceState(null,'','#'+page); } catch (_) {}
    const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({top:0,behavior:preferredScrollBehavior(document.documentElement.dataset.a11y==='1',reducedMotion)});
    if(page==='applications') renderApplications();
  }
  document.addEventListener('click', e => {
    const nav=e.target.closest('[data-nav]');
    if(nav){e.preventDefault();showPage(nav.dataset.nav);}
  });
  // Переход к блоку на главной (например, «Приложение» в подвале) без смены страницы.
  document.addEventListener('click', e => {
    const jump=e.target.closest('[data-scroll]');
    if(!jump)return;
    const target=document.getElementById(jump.dataset.scroll);
    if(!target)return;
    e.preventDefault();
    const targetPage=target.closest('.page-view')?.dataset.page||currentPage;
    const fromOther=targetPage!==currentPage;
    if(fromOther){showPage(targetPage);window.scrollTo({top:0,behavior:'instant'});}
    const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior=fromOther?'instant':preferredScrollBehavior(document.documentElement.dataset.a11y==='1',reducedMotion);
    requestAnimationFrame(()=>target.scrollIntoView({behavior,block:'start'}));
  });
  // Выпадающие меню: клик, закрытие вне меню и возврат фокуса по Escape.
  for(const key of ['squad','volunteer']){
    const box=$('#'+key+'Menu'),toggle=$('#'+key+'MenuToggle');
    toggle?.addEventListener('click',()=>{
      const open=!box.classList.contains('open');
      closeSquadMenu();closeVolunteerMenu();
      box.classList.toggle('open',open);toggle.setAttribute('aria-expanded',String(open));
    });
  }
  document.addEventListener('click',e=>{
    if(!e.target.closest('#squadMenu'))closeSquadMenu();
    if(!e.target.closest('#volunteerMenu'))closeVolunteerMenu();
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const key=['squad','volunteer'].find(k=>$('#'+k+'Menu')?.classList.contains('open'));
    if(!key)return;
    closeSquadMenu();closeVolunteerMenu();$('#'+key+'MenuToggle')?.focus();
  });
  const menu=$('#mobileMenuButton');
  const primaryNav=$('#primaryNav');
  function syncToolProxies(){
    const setState=(name,val)=>{const b=$(`[data-tool-state="${name}"]`);if(b)b.textContent=val;};
    setState('lang',$('#langToggle')?.textContent?.trim()||'БЕЛ');
    const snow=$('#snowToggle'), snowActive=snow?.getAttribute('aria-pressed')==='true';
    setState('snow',snow?.disabled?'Недоступно':snowActive?'Вкл':'Выкл');
    const proxySnow=$('[data-tool-proxy="snowToggle"]');
    if(proxySnow){proxySnow.setAttribute('aria-pressed',String(snowActive));proxySnow.disabled=!!snow?.disabled;}
    const a11yOn=$('#a11yToggle')?.getAttribute('aria-pressed')==='true';
    setState('a11y',a11yOn?'Вкл':'Выкл');
    $('[data-tool-proxy="a11yToggle"]')?.setAttribute('aria-pressed',String(a11yOn));
    const dark=document.documentElement.dataset.theme==='dark';
    setState('theme',dark?'Вкл':'Выкл');
    $('[data-tool-proxy="themeToggle"]')?.setAttribute('aria-pressed',String(dark));
  }
  function openMobileMenu(){
    if(!primaryNav)return;
    primaryNav.classList.add('open');
    menu?.setAttribute('aria-expanded','true');
    menu?.setAttribute('aria-label','Закрыть меню');
    document.body.classList.add('menu-open');
    syncToolProxies();
    requestAnimationFrame(()=>primaryNav.querySelector('.nav-link')?.focus({preventScroll:true}));
  }
  menu?.addEventListener('click',()=>{
    if(primaryNav?.classList.contains('open'))closeMobileMenu(true);else openMobileMenu();
  });
  $$('[data-tool-proxy]').forEach(btn=>btn.addEventListener('click',()=>{
    const target=$('#'+btn.dataset.toolProxy);
    if(target&&!target.disabled)target.click();
    syncToolProxies();
  }));
  ['langToggle','snowToggle','a11yToggle','themeToggle'].forEach(id=>$('#'+id)?.addEventListener('click',()=>requestAnimationFrame(syncToolProxies)));
  document.addEventListener('prostart:lang',()=>requestAnimationFrame(syncToolProxies));
  document.addEventListener('prostart:a11y',()=>requestAnimationFrame(syncToolProxies));
  window.addEventListener('load',()=>requestAnimationFrame(syncToolProxies));
  document.addEventListener('keydown',e=>{
    if(!primaryNav?.classList.contains('open'))return;
    if(e.key==='Escape'){closeMobileMenu(true);return;}
    if(e.key!=='Tab')return;
    const items=[menu,...primaryNav.querySelectorAll('button:not([disabled]),a[href]')].filter(el=>el&&el.offsetParent!==null);
    if(!items.length)return;
    const first=items[0],last=items[items.length-1];
    if(!primaryNav.contains(document.activeElement)&&document.activeElement!==menu){e.preventDefault();first.focus();}
    else if(e.shiftKey&&(document.activeElement===first||document.activeElement===menu)){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
  syncToolProxies();
  window.addEventListener('hashchange',()=>showPage(location.hash.slice(1)||'home'));
  if(location.hash) showPage(location.hash.slice(1));

  // Main catalogue: general vacancies only, no detachment listings.
  const city=$('#cityFilter'), category=$('#categoryFilter');
  const regionConfig=window.BELARUS_REGIONS||{regions:{},order:[],drawOrder:[],viewBox:'0 0 640 560'};
  const filterPanel=$('#filterPanel'), filterTrigger=$('#mobileFilterTrigger'), filterBackdrop=$('#filterBackdrop');
  const regionMapPanel=$('#regionMapPanel'), regionMapToggle=$('#regionMapToggle');
  let selectedRegion='';
  let lastRegionStatus='';
  let filterHistoryPushed=false;
  function setFiltersOpen(open,opts={}){
    const isOpen=document.body.classList.contains('filters-open');
    if(open===isOpen)return;
    document.body.classList.toggle('filters-open',open);
    filterTrigger?.setAttribute('aria-expanded',String(open));
    if(filterBackdrop)filterBackdrop.hidden=!open;
    if(open){
      if(window.matchMedia('(max-width: 820px)').matches&&!filterHistoryPushed){
        try{history.pushState({...history.state,prostartFilters:true},'');filterHistoryPushed=true;}catch(_){}
      }
      requestAnimationFrame(()=>$('#ageFilter')?.focus({preventScroll:true}));
    }else{
      if(filterHistoryPushed&&!opts.fromPop){filterHistoryPushed=false;try{history.back();}catch(_){}}
      else filterHistoryPushed=false;
      if(!opts.noFocus)filterTrigger?.focus({preventScroll:true});
    }
  }
  function setRegionMapOpen(open){
    regionMapPanel?.classList.toggle('is-open',open);
    regionMapToggle?.setAttribute('aria-expanded',String(open));
  }
  function buildRegionMap(){
    const map=$('#belarusRegionMap'), list=$('#regionList'), panel=$('#regionMapPanel');
    if(!map||!list)return;
    const regions=regionConfig.regions||{};
    const order=(regionConfig.order||Object.keys(regions)).filter(key=>regions[key]);
    if(!order.length){if(panel)panel.hidden=true;return;}
    const drawOrder=(regionConfig.drawOrder||order).filter(key=>regions[key]);
    map.setAttribute('viewBox',regionConfig.viewBox||'0 0 640 560');
    map.innerHTML=drawOrder.map(key=>{
      const region=regions[key];
      if(key==='minsk-city'||region.point){
        const point=region.point||region.label||{x:320,y:280};
        const label=region.label||{x:point.x+14,y:point.y,anchor:'start'};
        const anchor=label.anchor==='end'?'end':'start';
        const hitX=anchor==='end'?point.x-76:point.x-4;
        return `<g class="region-group region-city" data-region="${esc(key)}"><rect class="region-city-hit" height="42" rx="11" width="88" x="${hitX.toFixed(1)}" y="${(point.y-21).toFixed(1)}"/><circle class="region-shape region-city-shape" cx="${point.x}" cy="${point.y}" r="7.5"/><text class="region-label region-city-label" text-anchor="${anchor}" x="${label.x}" y="${label.y}"><tspan class="region-name" x="${label.x}">${esc(region.short)}</tspan><tspan class="region-count" x="${label.x}" dy="15">0</tspan></text></g>`;
      }
      const label=region.label||{x:320,y:280};
      return `<g class="region-group" data-region="${esc(key)}"><path class="region-shape" d="${region.path}" fill-rule="evenodd"/><text class="region-label" text-anchor="middle" x="${label.x}" y="${label.y}"><tspan class="region-name" x="${label.x}">${esc(region.short)}</tspan><tspan class="region-count" x="${label.x}" dy="15">0</tspan></text></g>`;
    }).join('');
    list.innerHTML=order.map(key=>{
      const label=key==='minsk-city'?'г. Минск':(regions[key].name||key);
      return `<button aria-pressed="false" class="region-list-button" data-region-filter="${esc(key)}" type="button"><span>${esc(label)}</span><b class="region-count-chip">0</b></button>`;
    }).join('');
  }
  function fillFilters(){
    const regionJobs=selectedRegion?jobs.filter(j=>jobRegion(j)===selectedRegion):jobs;
    [[city,'city',regionJobs],[category,'category',jobs]].forEach(([sel,key,source])=>{
      if(!sel)return;const cur=sel.value;
      sel.querySelectorAll('option:not(:first-child)').forEach(o=>o.remove());
      [...new Set(source.map(x=>x[key]).filter(Boolean))].sort().forEach(v=>sel.insertAdjacentHTML('beforeend',`<option value="${esc(v)}">${esc(v)}</option>`));
      sel.value=cur;
    });
  }
  function filteredJobs(options={}){
    const q=($('#jobSearch')?.value||'').trim().toLowerCase(), c=options.ignoreCity?'':(city?.value||''), cat=category?.value||'', rawAge=Number($('#ageFilter')?.value||0);
    // Сервис — для подростков 14–18 лет: введённый возраст ограничиваем этим диапазоном.
    const age=rawAge?Math.min(18,Math.max(14,rawAge)):0;
    const region=options.ignoreRegion?'':selectedRegion;
    return jobs.filter(j=>isTeenSuitable(j)&&matchesAge(j,age)&&(!c||j.city===c)&&(!cat||j.category===cat)&&(!region||jobRegion(j)===region)&&(!q||[j.title,j.employer,j.short,j.description,j.city,j.category].join(' ').toLowerCase().includes(q)));
  }
  function regionLevel(count,max){
    if(!count)return 0;
    if(max<=1)return 4;
    const share=count/max;
    return share>=.7?4:share>=.4?3:share>=.2?2:1;
  }
  function renderRegionMap(list){
    const panel=$('#regionMapPanel'), regions=regionConfig.regions||{};
    if(!panel||panel.hidden)return;
    const counts={}; Object.keys(regions).forEach(key=>counts[key]=0);
    const scope=filteredJobs({ignoreRegion:true});
    for(const j of scope){const key=jobRegion(j);if(key&&Object.prototype.hasOwnProperty.call(counts,key))counts[key]++;}
    const max=Math.max(1,...Object.values(counts));
    const active=selectedRegion?regions[selectedRegion]:null;
    const toggleText=$('#regionMapToggleText');
    if(toggleText)toggleText.textContent=active?(active.name||'Регион'):'Вся Беларусь';
    const allButton=$('#regionAllButton'), allCount=$('#regionAllCount');
    if(allButton)allButton.setAttribute('aria-pressed',String(!selectedRegion));
    if(allCount)allCount.textContent=String(scope.length);
    $$('#regionList [data-region-filter]').forEach(btn=>{
      const key=btn.dataset.regionFilter, count=counts[key]||0;
      btn.setAttribute('aria-pressed',String(key===selectedRegion));
      btn.classList.toggle('is-empty',count===0);
      const chip=btn.querySelector('.region-count-chip'); if(chip)chip.textContent=String(count);
    });
    $$('#belarusRegionMap .region-group').forEach(group=>{
      const key=group.dataset.region, count=counts[key]||0;
      group.dataset.level=String(regionLevel(count,max));
      group.classList.toggle('is-selected',key===selectedRegion);
      const value=group.querySelector('.region-count'); if(value)value.textContent=String(count);
    });
    const status=$('#regionMapStatus');
    if(status){
      const total=list?list.length:0, forms=['предложение','предложения','предложений'];
      const active=selectedRegion?regions[selectedRegion]:null;
      const nextStatus=active?`${active.name}: ${total} ${plural(total,forms)}.`:`Показаны вакансии всех регионов — ${total} ${plural(total,forms)}.`;
      if(status.textContent!==nextStatus){
        status.textContent=nextStatus;
        const root=document.documentElement;
        const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if(lastRegionStatus&&status.animate&&!reduced&&root.dataset.a11y!=='1'&&root.dataset.effects!=='off'){
          status.getAnimations().forEach(a=>a.cancel());
          status.animate([{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'cubic-bezier(.2,.7,.3,1)'});
        }
      }
      lastRegionStatus=nextStatus;
    }
  }
  function selectRegion(region){
    const next=String(region||'');
    const target=next&&next===selectedRegion?'':next;
    selectedRegion=(regionConfig.regions||{})[target]?target:'';
    fillFilters();
    renderJobs();
    if(window.matchMedia('(max-width: 820px)').matches)setRegionMapOpen(false);
  }
  buildRegionMap();
  fillFilters();
  function renderJobs(){
    const list=filteredJobs(), grid=$('#jobsGrid'); if(!grid)return;
    grid.innerHTML=list.map(j=>`<article class="job-card" data-job="${esc(j.id)}"><div class="job-topline"><span class="job-category">${esc(j.category||'Вакансия')}</span><span class="job-badge">${esc(j.tag||'Вакансия')}</span></div><h4>${esc(j.title)}</h4><p class="job-employer">${esc(j.employer)}</p><p class="job-short">${esc(j.short||j.description||'Условия и обязанности уточняются.')}</p>${j.sourceName||j.sourceUrl?`<p class="job-source">Источник: ${sourceRef(j)}</p>`:''}<div class="job-bottom"><div><div class="job-pay">${esc(j.pay||'Оплата по условиям работодателя')}</div><div class="job-location">${esc(j.city||'Беларусь')} · ${esc(j.schedule||'График уточняется')}</div></div><button class="button button-small button-outline" data-job="${esc(j.id)}" type="button">Подробнее</button></div></article>`).join('');
    $('#resultsCount').textContent=`${list.length} ${plural(list.length,['предложение','предложения','предложений'])}`;
    $('#emptyState').hidden=!!list.length;
    grid.hidden=!list.length;
    if(!list.length){
      const none=jobs.length===0;
      const title=$('#emptyStateTitle'), text=$('#emptyStateText'), reset=$('#emptyReset');
      if(title)title.textContent=none?'Опубликованных вакансий пока нет':'Пока ничего не нашлось';
      if(text)text.textContent=none?'Сюда попадают только реальные предложения: из открытых источников и от организаций после проверки модератором. Официальный банк вакансий — по ссылке выше.':'Попробуй изменить фильтры — возможно, рядом есть другое направление.';
      if(reset)reset.hidden=none;
    }
    renderRegionMap(list);
    renderActiveFilters();
  }
  function activeFilterItems(){
    const items=[];
    const q=($('#jobSearch')?.value||'').trim();
    if(q)items.push({key:'search',label:`Поиск: ${q}`});
    const age=$('#ageFilter')?.value;
    if(age)items.push({key:'age',label:`Возраст: ${age}`});
    if(city?.value)items.push({key:'city',label:`Город: ${city.value}`});
    if(category?.value)items.push({key:'category',label:`Направление: ${category.value}`});
    if(selectedRegion){const r=(regionConfig.regions||{})[selectedRegion];items.push({key:'region',label:`Регион: ${r?.name||selectedRegion}`});}
    return items;
  }
  function renderActiveFilters(){
    const box=$('#activeFilters');if(!box)return;
    const items=activeFilterItems();
    box.innerHTML=items.map(x=>`<button aria-label="Убрать фильтр ${esc(x.label)}" class="active-filter-chip" data-clear-filter="${esc(x.key)}" type="button"><span>${esc(x.label)}</span><b aria-hidden="true">×</b></button>`).join('');
    box.hidden=!items.length;
    const count=$('#activeFilterCount');
    if(count){count.textContent=String(items.length);count.hidden=!items.length;}
    filterTrigger?.classList.toggle('has-active',items.length>0);
  }
  function plural(n,forms){const x=n%100,y=n%10;return forms[x>10&&x<20?2:y>1&&y<5?1:y===1?0:2];}
  ['#applyFilters','#jobSearch','#cityFilter','#categoryFilter','#ageFilter'].forEach(sel=>$(sel)?.addEventListener(sel==='#applyFilters'?'click':(['#cityFilter','#categoryFilter'].includes(sel)?'change':'input'),()=>{renderJobs();if(sel==='#applyFilters')setFiltersOpen(false);}));
  filterTrigger?.addEventListener('click',()=>setFiltersOpen(!document.body.classList.contains('filters-open')));
  $('#filterSheetClose')?.addEventListener('click',()=>setFiltersOpen(false));
  filterBackdrop?.addEventListener('click',()=>setFiltersOpen(false));
  document.addEventListener('keydown',e=>{
    if(!document.body.classList.contains('filters-open'))return;
    if(e.key==='Escape'){setFiltersOpen(false);return;}
    if(e.key!=='Tab')return;
    const fields=$('#filterFields');if(!fields)return;
    const items=[...fields.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled])')].filter(el=>el.offsetParent!==null);
    if(!items.length)return;
    const first=items[0],last=items[items.length-1];
    if(!fields.contains(document.activeElement)){e.preventDefault();first.focus();}
    else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
  const desktopViewport=window.matchMedia('(min-width: 821px)');
  const closeMobileLayers=()=>{
    if(!desktopViewport.matches)return;
    if(document.body.classList.contains('filters-open'))setFiltersOpen(false,{fromPop:true,noFocus:true});
    closeMobileMenu();
  };
  desktopViewport.addEventListener?.('change',closeMobileLayers);
  window.addEventListener('resize',closeMobileLayers,{passive:true});
  regionMapToggle?.addEventListener('click',()=>setRegionMapOpen(!regionMapPanel?.classList.contains('is-open')));
  $('#activeFilters')?.addEventListener('click',e=>{
    const b=e.target.closest('[data-clear-filter]');if(!b)return;
    const key=b.dataset.clearFilter;
    if(key==='search'){const el=$('#jobSearch');if(el)el.value='';}
    if(key==='age'){const el=$('#ageFilter');if(el)el.value='';}
    if(key==='city'&&city)city.value='';
    if(key==='category'&&category)category.value='';
    if(key==='region'){selectedRegion='';fillFilters();}
    renderJobs();
  });
  $('#regionMapPanel')?.addEventListener('click',e=>{
    const button=e.target.closest?.('[data-region-filter]');
    if(button){selectRegion(button.dataset.regionFilter);return;}
    const group=e.target.closest?.('.region-group');
    if(group)selectRegion(group.dataset.region);
  });
  // Тактильный отклик карты: подсветка области уже при касании, выбор — после отпускания.
  const regionMap=$('#belarusRegionMap');
  let pressedRegionGroup=null;
  function clearRegionPress(){if(pressedRegionGroup){pressedRegionGroup.classList.remove('is-pressed');pressedRegionGroup=null;}}
  regionMap?.addEventListener('pointerdown',e=>{
    const group=e.target.closest?.('.region-group');
    if(!group)return;
    clearRegionPress();
    pressedRegionGroup=group;
    group.classList.add('is-pressed');
  });
  document.addEventListener('pointerup',clearRegionPress,{passive:true});
  document.addEventListener('pointercancel',clearRegionPress,{passive:true});
  window.addEventListener('blur',clearRegionPress);
  $('#resetFilters')?.addEventListener('click',()=>{['#ageFilter','#jobSearch'].forEach(s=>{const el=$(s);if(el)el.value='';});if(city)city.value='';if(category)category.value='';selectedRegion='';fillFilters();renderJobs();});
  $('#emptyReset')?.addEventListener('click',()=>$('#resetFilters')?.click());
  renderJobs();

  // Modal primitives and vacancy details.
  let modalLastFocus=null, modalHistoryPushed=false;
  function modalFocusable(){
    return [...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null);
  }
  function openModal(html, extra='', title=''){
    modalLastFocus=document.activeElement;
    modalContent.innerHTML=html;
    modal.querySelector('.job-modal').className='job-modal '+extra;
    const topbarTitle=$('#modalTopbarTitle');
    if(topbarTitle){const kicker=modalContent.querySelector('.modal-kicker');topbarTitle.textContent=title||(kicker?kicker.textContent.trim():'Просмотр');}
    modal.hidden=false;document.body.classList.add('modal-open');
    if(!modalHistoryPushed&&window.matchMedia('(max-width: 820px)').matches){try{history.pushState({...history.state,prostartModal:true},'');modalHistoryPushed=true;}catch(_){}}
    modal.querySelector('.modal-close')?.focus({preventScroll:true});
  }
  function closeModal(fromPop=false){
    if(!modal||modal.hidden)return;
    modal.hidden=true;document.body.classList.remove('modal-open');modalContent.innerHTML='';
    if(modalHistoryPushed&&!fromPop){modalHistoryPushed=false;try{history.back();}catch(_){}}
    else modalHistoryPushed=false;
    if(modalLastFocus&&typeof modalLastFocus.focus==='function')modalLastFocus.focus({preventScroll:true});
    modalLastFocus=null;
  }
  $('#modalClose')?.addEventListener('click',()=>closeModal());
  modal?.addEventListener('click',e=>{if(e.target===modal)closeModal();});
  window.addEventListener('popstate',()=>{
    if(modal&&!modal.hidden&&modalHistoryPushed){modalHistoryPushed=false;closeModal(true);return;}
    if(document.body.classList.contains('filters-open')&&filterHistoryPushed){filterHistoryPushed=false;setFiltersOpen(false,{fromPop:true});}
  });
  document.addEventListener('keydown',e=>{
    if(!modal||modal.hidden)return;
    if(e.key==='Escape'){closeModal();return;}
    if(e.key==='Tab'){
      const items=modalFocusable();if(!items.length)return;
      const first=items[0],last=items[items.length-1];
      if(!modal.contains(document.activeElement)){e.preventDefault();first.focus();}
      else if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
  });
  function getApplications(){try{return JSON.parse(localStorage.getItem('prostartApplications')||'[]')}catch{return[]}}
  function saveApplication(item){const a=getApplications();if(!a.some(x=>x.id===item.id)){a.unshift({...item,date:new Date().toLocaleDateString('ru-RU')});localStorage.setItem('prostartApplications',JSON.stringify(a));}updateCount();}
  function updateCount(){const n=getApplications().length;$('#appsCount').textContent=n;}
  function openJob(id){
    const j=allJobs.find(x=>x.id===id); if(!j)return;
    const external=safeHref(j.sourceUrl||''), status=effectiveStatus(j);
    const internal=j.acceptsResponses===true||j.internal===true;
    const botUrl=botStartUrl(j);
    const reqs=(j.requirements||[]).filter(Boolean);
    const sourceNote=j.sourceName||j.sourceUrl?`<p class="modal-source">Источник: ${sourceRef(j)}${j.validUntil?` · актуально до ${esc(formatDate(j.validUntil))}`:''}${j.publishedAt?` · опубликовано ${esc(formatDate(j.publishedAt))}`:''}</p>`:'';
    const closedText=status==='filled'?'Набор по этой вакансии уже завершён.':'Объявление снято с публикации или срок его актуальности истёк.';
    const closedNote=status!=='open'?`<p class="modal-status-note">${closedText}${external!=='#'?` Проверить статус: ${sourceRef(j)}.`:''}</p>`:'';
    const gszNote=/^https:\/\/gsz\.gov\.by\//.test(j.gszUrl||'')?`<p><a href="${esc(j.gszUrl)}" target="_blank" rel="noopener noreferrer">Запись в банке вакансий ГСЗ ↗</a></p>`:'';
    let tail='';
    if(status!=='open'){
      tail=`<p class="modal-note modal-actions-note">${closedText}</p>${external!=='#'?`<div class="modal-actions"><a class="button button-primary" href="${esc(external)}" target="_blank" rel="noopener noreferrer">Открыть на ${esc(j.sourceName||'сайте источника')} <span>↗</span></a></div>`:''}`;
    }else if(internal){
      tail=`<form class="response-form" id="responseForm" data-vacancy="${esc(j.id)}">
        <h3>Откликнуться на вакансию</h3>
        <p class="modal-note">Отклик увидит только организация — на email и/или в Telegram. Укажи настоящий @username: она напишет тебе туда.</p>
        <label class="form-field"><span>Имя *</span><input autocomplete="name" maxlength="60" minlength="2" name="name" placeholder="Как к тебе обращаться" required=""/></label>
        <label class="form-field"><span>Твой Telegram (@username) *</span><input autocomplete="off" maxlength="40" name="telegram" pattern="@?[A-Za-z0-9_]{4,32}" placeholder="@username" required="" title="Имя пользователя Telegram: @username (4–32 латинские буквы, цифры или _)"/></label>
        <label class="form-field"><span>Сообщение *</span><textarea maxlength="800" minlength="5" name="message" placeholder="Пара слов о себе и почему тебе интересна эта вакансия" required="" rows="3"></textarea></label>
        <label aria-hidden="true" class="hp">Не заполняй это поле<input autocomplete="off" name="website" tabindex="-1" type="text"/></label>
        <label class="response-consent"><input name="consent" required="" type="checkbox"/> <span>Согласен(на) передать имя, @username и сообщение этой организации (на email и в Telegram), чтобы она могла ответить на отклик.</span></label>
        <div class="modal-actions"><button class="button button-primary" type="submit">Отправить отклик <span>→</span></button><button class="button button-outline" id="saveJob" type="button">Сохранить в «Мои отклики»</button></div>
      </form><p class="response-status" hidden="" id="responseStatus" role="status"></p>${botUrl?`<p class="modal-note modal-bot-note">Удобнее в Telegram? <a href="${esc(botUrl)}" target="_blank" rel="noopener noreferrer">Откликнуться через бота ПРОСТАРТ ↗</a> — бот по шагам спросит имя и сообщение (а @username возьмёт из профиля Telegram) и передаст отклик организации.</p>`:''}`;
    }else if(external!=='#'){
      const sourceLabel=esc(j.sourceName||'сайте источника');
      tail=`<p class="modal-note modal-actions-note">${botUrl?`Внешняя вакансия: через бота ПРОСТАРТ отклик сохранится у нас, уйдёт работодателю${j.contactEmail?` на email ${esc(j.contactEmail)}`:''} и куратору — он проконтролирует передачу. `:''}Кнопка «Откликнуться на ${sourceLabel}» открывает вакансию на сайте источника — отклик подаётся там. «Сохранить» просто добавит карточку в «Мои отклики» на этом устройстве.</p><div class="modal-actions"><a class="button button-primary" href="${esc(external)}" target="_blank" rel="noopener noreferrer">Откликнуться на ${sourceLabel} <span>↗</span></a>${botUrl?`<a class="button button-outline" href="${esc(botUrl)}" target="_blank" rel="noopener noreferrer">Откликнуться через бота <span>↗</span></a>`:''}<button class="button button-outline" id="saveJob" type="button">Сохранить</button></div>`;
    }else{
      tail=`<p class="modal-note modal-actions-note">Условия и возможность трудоустройства уточняются у работодателя.</p><div class="modal-actions"><button class="button button-primary" id="applyJob" type="button">Откликнуться <span>→</span></button></div>`;
    }
    openModal(`<button class="ask-ai ask-ai-corner" data-ask-ai="${esc(j.title)}" data-ai-cat="${esc(j.category||'')}" type="button">✨ Спросить у ИИ</button><div class="modal-kicker">${esc(j.category||'Вакансия')}</div><h2 id="modalTitle">${esc(j.title)}</h2><p class="modal-subtitle">${esc(j.employer)}</p><div class="modal-facts"><div><small>ГОРОД</small><b>${esc(j.city)}</b></div><div><small>ОПЛАТА</small><b>${esc(j.pay)}</b></div><div><small>ГРАФИК</small><b>${esc(j.schedule)}</b></div><div><small>ВОЗРАСТ</small><b>${esc(j.ageLabel||'Уточняется у работодателя')}</b></div></div><div class="ai-answer" hidden></div><h3>О предложении</h3><p>${esc(j.description||j.short)}</p>${reqs.length?`<h3>Что важно для участия</h3><ul>${reqs.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${gszNote}${sourceNote}${closedNote}${tail}`, 'vacancy-modal', j.category||'Вакансия');
    const save=()=>{saveApplication({id:j.id,title:j.title,employer:j.employer,city:j.city});closeModal();toast(j.sourceUrl?'Вакансия сохранена в «Мои отклики»':'Вакансия добавлена в «Мои отклики»');};
    $('#applyJob')?.addEventListener('click',save);
    $('#saveJob')?.addEventListener('click',save);
    const rf=$('#responseForm');
    rf?.addEventListener('submit',async e=>{
      e.preventDefault();
      const status=$('#responseStatus'), btn=rf.querySelector('[type=submit]'), fd=new FormData(rf);
      const body={vacancyId:rf.dataset.vacancy||j.id, name:String(fd.get('name')||'').trim(), telegram:String(fd.get('telegram')||'').trim(), message:String(fd.get('message')||'').trim(), consent:fd.get('consent')?'on':'', website:String(fd.get('website')||'')};
      const show=(text,cls)=>{if(!status)return;status.hidden=false;status.className='response-status '+(cls||'');status.textContent=text;};
      if(!body.consent){show('Нужно согласие на передачу контакта организации.','is-error');return;}
      if(btn)btn.disabled=true; if(status)status.hidden=true;
      try{
        const r=await fetch('api/responses',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
        const d=await r.json().catch(()=>({}));
        if(!r.ok)throw new Error(d.error||'Не удалось отправить отклик');
        rf.reset(); rf.hidden=true;
        const how=d.emailSent&&d.telegramDelivered?'на email и в Telegram':d.emailSent?'на email':d.telegramDelivered?'в Telegram':'';
        show(how?`Отклик отправлен! Организация получила его ${how} и напишет тебе в @username.`:'Отклик сохранён. Организация пока не указала email и не подключила Telegram — куратор ПРОСТАРТ передаст ей отклик и напишет тебе в Telegram.','is-success');
        toast('Отклик отправлен организации');
      }catch(err){
        show(err instanceof TypeError||/Unexpected|JSON/.test(err.message)?'Сервер недоступен. Попробуй позже.':err.message,'is-error');
      }finally{if(btn)btn.disabled=false;}
    });
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-job]');if(!b||e.target.closest('a'))return;openJob(b.dataset.job);});
  // Статус сохранённого отклика: вакансия ещё открыта, закрыта или уже удалена из каталога.
  function applicationStatus(id){
    const j=allJobs.find(x=>x.id===id)||detachmentJobs.find(x=>x.id===id);
    if(!j)return '<span class="application-status is-removed">Вакансия снята с публикации</span>';
    if(detachmentJobs.includes(j))return '<span class="application-status is-open">Перечень студотрядов 2026</span>';
    const s=effectiveStatus(j);
    if(s==='filled')return '<span class="application-status is-closed">Набор завершён</span>';
    if(s==='expired'||s==='archived')return '<span class="application-status is-closed">Объявление неактуально</span>';
    return '<span class="application-status is-open">Актуально</span>';
  }
  // Кнопка отклика через бота в «Моих откликах»: только для актуальной вакансии каталога
  // (заявка организации sub-… или внешняя вакансия ГСЗ из фида), которую бот сможет найти.
  function applicationBotUrl(item){
    const j=allJobs.find(x=>x.id===item.id);
    if(!j||!isJobOpen(j)||!isTeenSuitable(j))return '';
    return botStartUrl(j);
  }
  function renderApplications(){
    const a=getApplications(),list=$('#applicationsList');if(!list)return;
    list.innerHTML=a.map(x=>{
      const botUrl=applicationBotUrl(x);
      return `<article class="application-item"><div><b>${esc(x.title)}</b><p>${esc(x.employer)} · ${esc(x.city)} · ${esc(x.date)}</p>${applicationStatus(x.id)}</div><div class="application-actions">${botUrl?`<a class="button button-primary application-bot" href="${esc(botUrl)}" target="_blank" rel="noopener noreferrer">Откликнуться через бота <span>↗</span></a>`:''}<button class="text-button" data-remove-app="${esc(x.id)}" type="button">Удалить</button></div></article>`;
    }).join('');
    $('#applicationsEmpty').hidden=!!a.length;
    $('#applicationsCount').textContent=`${a.length} ${plural(a.length,['отклик','отклика','откликов'])}`;
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-remove-app]');if(!b)return;localStorage.setItem('prostartApplications',JSON.stringify(getApplications().filter(x=>x.id!==b.dataset.removeApp)));renderApplications();updateCount();});
  updateCount();
  function toast(message){const el=$('#toastRegion');if(!el)return;el.textContent=message;el.classList.add('visible');setTimeout(()=>el.classList.remove('visible'),2600);}

  // Detachment profiles open a dedicated, scrollable modal with profile-specific vacancies.
  const profileGrid=$('#detachmentGrid');
  if(profileGrid) profileGrid.innerHTML=profiles.map(p=>`<button class="detachment-card accent-${esc(p.accent||'green')}" data-profile="${esc(p.id)}" data-count="${esc(p.count)}" type="button"><span class="detachment-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[p.icon]||icons.users}</svg></span><span class="detachment-copy"><b>${esc(p.title)}</b><span>${esc(p.subtitle||'')}</span><small>${esc(p.description||'')}</small><span class="small-link">Смотреть вакансии <b>→</b></span></span></button>`).join('');
  function openProfile(id){const p=profiles.find(x=>x.id===id);if(!p)return;const list=detachmentJobs.filter(v=>v.profile===id);
    const cards=list.length?list.map(v=>`<article class="det-vacancy"><div class="det-vacancy-top"><span>СТУДЕНЧЕСКИЙ ОТРЯД · 2026</span><span>${esc(v.places||'')} мест</span><button class="ask-ai" data-ask-ai="${esc(v.work)}" data-ai-cat="Студенческие отряды" type="button">✨ Спросить у ИИ</button></div><h3>${esc(v.work)}</h3><div class="ai-answer" hidden></div><p class="det-vacancy-org">${esc(v.organization)}</p><div class="det-vacancy-facts"><div><small>МИНИМАЛЬНЫЙ ВОЗРАСТ</small><b>${esc(v.minimumAge||'Уточняется организацией')}</b></div><div><small>СРОК РАБОТЫ</small><b>${esc(v.duration||v.period||'Уточняется организацией')}</b></div></div><div class="det-vacancy-footer"><span>Период: ${esc(v.period||'уточняется')}</span><button class="button button-primary" data-det-apply="${esc(v.id)}" type="button">Откликнуться <span>→</span></button></div></article>`).join(''):`<div class="profile-empty"><div class="empty-mark">✦</div><h3>Набор по этому направлению пока не опубликован</h3><p>Следи за обновлениями штаба БРСМ и колледжа.</p></div>`;
    openModal(`<div class="profile-modal-head"><span class="profile-modal-icon"><svg viewBox="0 0 24 24">${icons[p.icon]||icons.users}</svg></span><div><div class="modal-kicker">НАПРАВЛЕНИЕ ${esc(p.count||'')}</div><h2 id="modalTitle">${esc(p.title)}</h2><p>${esc(p.description||'')}</p></div></div><div class="profile-modal-toolbar"><b>Вакансии направления</b><span>${list.length} ${plural(list.length,['предложение','предложения','предложений'])}</span></div><div class="det-vacancy-list">${cards}</div><p class="profile-source-note">Перечень рабочих мест сформирован по документу Гомельского горисполкома на 2026 год. Возрастной допуск и точную продолжительность смены необходимо подтвердить у принимающей организации.</p>`, 'detachment-modal', p.title);
  }
  profileGrid?.addEventListener('click',e=>{const b=e.target.closest('[data-profile]');if(b)openProfile(b.dataset.profile);});
  document.addEventListener('click',e=>{const b=e.target.closest('[data-det-apply]');if(!b)return;const v=detachmentJobs.find(x=>x.id===b.dataset.detApply);if(!v)return;openModal(`<div class="modal-kicker">ОТКЛИК НА ВАКАНСИЮ</div><h2 id="modalTitle">${esc(v.work)}</h2><p class="modal-subtitle">${esc(v.organization)}</p><p>Чтобы подать заявку, обратись к ответственному за студенческие отряды в своём учреждении образования. Здесь можно сохранить интерес к вакансии.</p><div class="modal-actions"><button class="button button-primary" id="saveDetApplication" type="button">Сохранить отклик <span>→</span></button></div>`, 'vacancy-modal', 'Отклик');$('#saveDetApplication').addEventListener('click',()=>{saveApplication({id:v.id,title:v.work,employer:v.organization,city:'Гомель'});closeModal();toast('Интерес к вакансии сохранён');});});

  // Activity photo gallery. Add each new photo with its squad, institution and city caption.
  // Фотогалерея: данные приходят с сервера (api/public); без сервера показывается data/seed-content.js.
  function renderActivityGallery(items){
    const box=$('#activityGallery');if(!box)return;
    box.innerHTML=(items||[]).map(item=>`<article class="activity-card">
      <div class="activity-photo"><img src="${esc(item.image)}" alt="${esc(item.kind)} ${esc(item.name)}, ${esc(item.school)}" loading="lazy"/></div>
      <div class="activity-card-copy"><span class="activity-kind">${esc(item.kind)}</span><h3>${esc(item.name)}</h3><p>${esc(item.school)}</p><small class="activity-city-label">${esc(item.city)}</small>${item.source?`<a class="content-source" href="${esc(safeHref(item.source))}" target="_blank" rel="noopener noreferrer">Источник ↗</a>`:''}</div>
    </article>`).join('');
  }

  // Волонтёрские отряды (данные — с сервера или из data/seed-content.js).
  function renderVolunteerSquads(items){
    const box=$('#volunteerList');if(!box)return;
    box.innerHTML=(items||[]).map(v=>{
      const actions=(v.actions||[]).map(a=>`<div class="vol-action"><span>${esc(a.tag||'')}</span><h3>${esc(a.title)}</h3><p>${esc(a.text||'')}${a.link?` <a href="${esc(safeHref(a.link))}" target="_blank" rel="noopener noreferrer">${esc(a.linkText||'Источник ↗')}</a>`:''}</p></div>`).join('');
      const photos=(v.photos||[]).length?`<div class="vol-photos">${v.photos.map(p=>`<img src="${esc(p)}" alt="${esc(v.title)}" loading="lazy"/>`).join('')}</div>`:'<div class="merch-placeholder">ФОТО ОТРЯДА СКОРО ПОЯВЯТСЯ</div>';
      return `<article class="ggmk-volunteer vol-squad">
        <div class="vol-squad-body"><div class="vol-squad-head"><span class="volunteer-emblem">${esc(v.abbr)}</span><span class="eyebrow">${esc(v.city)}</span></div><h2>${esc(v.title)}</h2><p class="vol-school">${esc(v.school)}</p>
        ${v.count?`<p class="volunteer-number">${esc(v.count)} <span>${plural(Number(v.count),['волонтёр','волонтёра','волонтёров'])}</span></p>`:''}
        ${v.description?`<p>${esc(v.description)}</p>`:''}
        ${v.source?`<a class="content-source" href="${esc(safeHref(v.source))}" target="_blank" rel="noopener noreferrer">Источник ↗</a>`:''}
        ${actions?`<div class="vol-actions">${actions}</div>`:''}
        ${photos}</div>
      </article>`;
    }).join('');
  }
  // Актуальные наборы: только проверенные объявления организаций, без смешивания с вакансиями.
  function renderVolunteerCampaigns(items){
    const box=$('#volunteerCampaignList');if(!box)return;
    const campaigns=Array.isArray(items)?items:[];
    if(!campaigns.length){
      box.innerHTML='<div class="empty-state"><div class="empty-mark">♡</div><h3>Наборов пока нет</h3><p>Новые объявления появятся здесь после публикации модератором.</p></div>';
      return;
    }
    box.innerHTML=campaigns.map(c=>{
      const benefits=Array.isArray(c.benefits)?c.benefits:[];
      const phone=String(c.phone||'').replace(/\D/g,'');
      const source=safeHref(c.source);
      return `<article class="campaign-card">
        <div class="campaign-poster"><button type="button" aria-label="Увеличить плакат: ${esc(c.title)}"><img src="${esc(c.image)}" alt="Плакат: ${esc(c.title)}. ${esc(c.organization)}" loading="lazy"/></button><span>Нажми на плакат, чтобы увеличить</span></div>
        <div class="campaign-body"><span class="eyebrow">НАБОР ВОЛОНТЁРОВ</span><h2>${esc(c.title)}</h2><p class="campaign-organization">${esc(c.organization)}</p><span class="campaign-city">${esc(c.city)}</span><p class="campaign-description">${esc(c.description)}</p>
        ${benefits.length?`<h3>Что даёт участие</h3><ul class="campaign-benefits">${benefits.map(b=>`<li>${esc(b)}</li>`).join('')}</ul>`:''}
        <div class="campaign-actions">${phone?`<a class="button button-primary" href="tel:+${phone}">Позвонить: ${esc(c.phone)}</a>`:''}${source!=='#'?`<a class="content-source" href="${esc(source)}" target="_blank" rel="noopener noreferrer">Официальное объявление ↗</a>`:''}</div>
        <p class="campaign-note">Условия участия уточняй у организатора по официальному источнику.</p></div>
      </article>`;
    }).join('');
  }
  // «Спросить у ИИ»: короткое пояснение профессии. Ответ готовит сервер (ключ ИИ на сайте не хранится).
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-ask-ai]');if(!b||b.disabled)return;
    const root=b.closest('.det-vacancy,.job-modal'),panel=root&&root.querySelector('.ai-answer');if(!panel)return;
    if(!panel.hidden&&panel.dataset.state==='done'){panel.hidden=true;return;}
    panel.hidden=false;panel.dataset.state='loading';panel.className='ai-answer';panel.textContent='ИИ думает…';b.disabled=true;
    try{
      const r=await fetch('api/ai/explain',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:b.dataset.askAi,category:b.dataset.aiCat||''})});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||'ИИ сейчас недоступен');
      panel.replaceChildren(...String(d.text).split(/\n+/).filter(Boolean).map(t=>{const p=document.createElement('p');p.textContent=t;return p;}));
      const n=document.createElement('small');n.className='ai-note';n.textContent=d.source==='manual'?'Пояснение проверено модератором. Условия работы уточняй у организатора.':'Пояснение подготовлено ИИ и может содержать неточности. Условия работы уточняй у организатора.';panel.append(n);
      panel.dataset.state='done';
    }catch(err){panel.className='ai-answer ai-error';panel.dataset.state='error';panel.textContent=err instanceof TypeError?'Не удалось связаться с сервером. Попробуй позже.':err.message;}
    finally{b.disabled=false;}
  });

  // Нормативная база: список документов (с сервера или из data/seed-content.js).
  function fileAttrs(u){return /^data:/.test(u)?`href="#" data-src="${esc(u)}"`:`href="${esc(u)}"`;}
  function renderDocuments(items){
    const box=$('#documentList');if(!box)return;
    box.innerHTML=(items||[]).map(d=>{
      const scan=d.preview?(d.file?`<a class="scan-link" ${fileAttrs(d.file)} target="_blank" rel="noopener noreferrer" aria-label="Открыть PDF"><img class="scan-image" src="${esc(d.preview)}" alt="Скан: ${esc(d.title)}" loading="lazy"/></a>`:`<img class="scan-image" src="${esc(d.preview)}" alt="" loading="lazy"/>`):'<div class="scan-placeholder">PDF</div>';
      const btns=[d.file?`<a class="button button-primary" ${fileAttrs(d.file)} target="_blank" rel="noopener noreferrer">Открыть PDF ↗</a><a class="button button-outline" ${fileAttrs(d.file)} download data-name="${esc((d.title||'document').slice(0,60))}.pdf">Скачать</a>`:'',
        d.link?`<a class="button ${d.file?'button-outline':'button-primary'}" href="${esc(safeHref(d.link))}" target="_blank" rel="noopener noreferrer">${esc(d.linkText||'Источник ↗')}</a>`:''].join('');
      return `<article class="document-card"><div class="document-scan">${scan}</div><div>${d.label?`<span class="eyebrow">${esc(d.label)}</span>`:''}<h2>${esc(d.title)}</h2>${d.description?`<p>${esc(d.description)}</p>`:''}<div class="document-actions">${btns}</div></div></article>`;
    }).join('');
  }
  $('#documentList')?.addEventListener('click',e=>{
    const a=e.target.closest('a[data-src]');if(!a)return;e.preventDefault();
    fetch(a.dataset.src).then(r=>r.blob()).then(b=>{const u=URL.createObjectURL(b);if(a.hasAttribute('download')){const t=document.createElement('a');t.href=u;t.download=a.dataset.name||'document.pdf';t.click();}else window.open(u,'_blank');});
  });
  // NEWS_FEED_START
  let newsItems = [], newsFilter = 'all';
  function buildNewsItems(news, campaigns, gallery) {
    const localCampaigns=(campaigns||[]).slice(0,1).map(c=>({id:'campaign-'+c.id,kind:'site',title:c.title,summary:[c.organization,c.city].filter(Boolean).join(' · '),sourceName:'ПРОСТАРТ · Актуальный набор',dateLabel:'',route:'volunteer-campaigns'}));
    const external=(news||[]).slice(0,3).map(n=>({...n,kind:'news',external:true}));
    const photos=(gallery||[]).slice(0,2).map(g=>({id:'gallery-'+g.id,kind:'site',title:g.name,summary:[g.school,g.city].filter(Boolean).join(' · '),sourceName:'ПРОСТАРТ · Фотогалерея',dateLabel:'',route:'activity'}));
    return [...localCampaigns,...external,...photos].slice(0,6);
  }
  function newsCardsHtml(items, filter='all') {
    const filtered=(items||[]).filter(x=>filter==='all'||x.kind===filter);
    if(!filtered.length)return '<p class="news-empty">В этой подборке пока ничего нет.</p>';
    return filtered.map(x=>{
      if(x.external&&safeHref(x.url)==='#')return '';
      const route=/^[a-z][a-z0-9-]*$/.test(x.route||'')?x.route:'';
      if(!x.external&&!route)return '';
      const attrs=x.external?`href="${esc(safeHref(x.url))}" target="_blank" rel="noopener noreferrer"`:`href="#${route}" data-nav="${route}"`;
      return `<article class="news-card"><span class="news-card-kind">${esc(x.sourceName)}</span><h3><a ${attrs}>${esc(x.title)}</a></h3><p>${esc(x.summary)}</p>${x.publishedAt?`<time datetime="${esc(x.publishedAt)}">${esc(x.dateLabel)}</time>`:''}</article>`;
    }).join('');
  }
  function renderNewsFeed(){
    const list=$('#newsList');if(!list)return;
    list.innerHTML=newsCardsHtml(newsItems,newsFilter);
    document.querySelectorAll('[data-news-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.newsFilter===newsFilter)));
  }
  // NEWS_FEED_END
  const initialNewsDetails=document.querySelector('#newsRail details');
  if(initialNewsDetails)initialNewsDetails.open=!window.matchMedia('(max-width:1180px)').matches;
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-news-filter]');if(!button)return;
    const filter=button.dataset.newsFilter;if(!['all','site','news'].includes(filter))return;
    newsFilter=filter;renderNewsFeed();
  });

  function loadContent(){
    const seed=window.SEED_CONTENT||{gallery:[],volunteers:[],volunteerCampaigns:[]};
    fetch('api/public',{headers:{Accept:'application/json'}})
      .then(r=>{if(!r.ok||!(r.headers.get('content-type')||'').includes('json'))throw new Error('no api');return r.json();})
      .then(d=>{
        if(d.botUsername&&/^[A-Za-z0-9_]{4,32}$/.test(d.botUsername))tgBotUsername=d.botUsername;
        // Демо-бэкенд статической версии может не прислать наборы волонтёров — берём их из seed-контента.
        const campaigns=Array.isArray(d.volunteerCampaigns)?d.volunteerCampaigns:(seed.volunteerCampaigns||[]);
        renderActivityGallery(d.gallery);renderVolunteerSquads(d.volunteers);renderVolunteerCampaigns(campaigns);renderDocuments(d.documents);
        newsItems=buildNewsItems(window.PROSTART_NEWS,campaigns,d.gallery);renderNewsFeed();
        const add=(d.vacancies||[]).filter(v=>isJobOpen(v)&&isTeenSuitable(v)&&!allJobs.some(x=>x.id===v.id));
        if(add.length){allJobs.push(...add);jobs.push(...add);fillFilters();renderJobs();}
        renderApplications();
      })
      .catch(()=>{
        renderActivityGallery(seed.gallery);renderVolunteerSquads(seed.volunteers);renderVolunteerCampaigns(seed.volunteerCampaigns);renderDocuments(seed.documents);
        newsItems=buildNewsItems(window.PROSTART_NEWS,seed.volunteerCampaigns,seed.gallery);renderNewsFeed();
      });
  }
  loadContent();

  // Лайтбокс: увеличение фото по клику (галерея, фото волонтёров и плакаты наборов).
  const lightbox=$('#lightbox');
  function openLightbox(src,alt,caption){
    if(!lightbox)return;
    $('#lightboxImage').src=src;$('#lightboxImage').alt=alt||'';
    $('#lightboxCaption').textContent=caption||alt||'';
    lightbox.hidden=false;document.body.classList.add('modal-open');
    $('#lightboxClose')?.focus();
  }
  function closeLightbox(){if(!lightbox)return;lightbox.hidden=true;document.body.classList.remove('modal-open');$('#lightboxImage').src='';}
  let lightboxTouchUntil=0;
  $('#lightboxClose')?.addEventListener('click',closeLightbox);
  lightbox?.addEventListener('click',e=>{if(e.target===lightbox&&Date.now()>=lightboxTouchUntil)closeLightbox();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&lightbox&&!lightbox.hidden)closeLightbox();});
  function lightboxFrom(target){
    const trigger=target?.closest?.('.activity-photo img, .vol-photos img, .campaign-poster img, .campaign-poster button');
    const img=trigger?.tagName==='IMG'?trigger:trigger?.querySelector('img');
    if(!img)return;
    const card=img.closest('.activity-card');
    const caption=card?`${card.querySelector('h3')?.textContent||''} — ${card.querySelector('.activity-card-copy p')?.textContent||''}`:img.alt;
    openLightbox(img.currentSrc||img.src,img.alt,caption);
  }
  document.addEventListener('click',e=>lightboxFrom(e.target));
  // Касание по фото: iOS/WebKit не всегда шлёт click по <img>, поэтому открываем по touchend без прокрутки.
  let lightboxTouch=null;
  document.addEventListener('touchstart',e=>{const t=e.touches[0];lightboxTouch=t?{x:t.clientX,y:t.clientY}:null;},{passive:true});
  document.addEventListener('touchend',e=>{
    const start=lightboxTouch,t=e.changedTouches[0];lightboxTouch=null;
    if(!start||!t||Math.hypot(t.clientX-start.x,t.clientY-start.y)>12)return;
    if(lightbox&&!lightbox.hidden)return;
    // Синтетический click после touchend может прийти уже по открытому оверлею и сразу закрыть его.
    const target=e.target;
    const trigger=target?.closest?.('.activity-photo img, .vol-photos img, .campaign-poster img, .campaign-poster button');
    if(trigger||target?.tagName==='IMG'){lightboxTouchUntil=Date.now()+600;lightboxFrom(target);}
  },{passive:true});

  // Rights accordion.
  const rights=$('#rightsList');if(rights&&data.rightsTopics){rights.innerHTML=data.rightsTopics.map((r,i)=>`<details class="rights-topic"><summary><span>${String(i+1).padStart(2,'0')}</span><b>${esc(r.title)}</b></summary><p>${esc(r.text)}</p></details>`).join('');}
  // Версия для слабовидящих: крупный шрифт, усиленный контраст, подчёркнутые ссылки.
  const a11yBtn=$('#a11yToggle');
  function setA11y(on){
    document.documentElement.dataset.a11y=on?'1':'';
    if(!on)delete document.documentElement.dataset.a11y;
    a11yBtn?.setAttribute('aria-pressed',String(on));
    try{localStorage.setItem('prostartA11y',on?'1':'0');}catch(_){}
    document.dispatchEvent(new CustomEvent('prostart:a11y',{detail:{enabled:on}}));
  }
  a11yBtn?.addEventListener('click',()=>setA11y(document.documentElement.dataset.a11y!=='1'));
  try{if(localStorage.getItem('prostartA11y')==='1')setA11y(true);}catch(_){}

  // Переключение языка интерфейса РУ/БЕЛ: переводим статические текстовые узлы по словарю data/i18n.js.
  const langBtn=$('#langToggle');
  function applyLang(lang){
    const be=lang==='be', dict=window.I18N_BE||{};
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement&&['SCRIPT','STYLE'].includes(n.parentElement.tagName)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
    const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
    for(const n of nodes){
      if(n.prostartOrig===undefined)n.prostartOrig=n.nodeValue;
      const orig=n.prostartOrig, trimmed=orig.trim();
      if(!trimmed)continue;
      if(be){
        const t=dict[trimmed];
        if(t)n.nodeValue=orig.replace(trimmed,t);
      }else n.nodeValue=orig;
    }
    document.documentElement.lang=be?'be':'ru';
    if(langBtn){langBtn.textContent=be?'РУ':'БЕЛ';langBtn.setAttribute('aria-label',be?'Пераключыць на рускую':'Переключить на белорусский');}
    if(a11yBtn){const title=be?(dict['Крупный текст, высокий контраст и отключение анимации']||'Крупный текст, высокий контраст и отключение анимации'):'Крупный текст, высокий контраст и отключение анимации';a11yBtn.title=title;a11yBtn.setAttribute('aria-label',title);}
    try{localStorage.setItem('prostartLang',lang);}catch(_){}
    document.dispatchEvent(new CustomEvent('prostart:lang',{detail:{lang}}));
  }
  langBtn?.addEventListener('click',()=>applyLang(document.documentElement.lang==='be'?'ru':'be'));
  try{if(localStorage.getItem('prostartLang')==='be')applyLang('be');}catch(_){}

  // Theme persistence.
  const theme=$('#themeToggle');const savedTheme=localStorage.getItem('prostartTheme');if(savedTheme==='dark')document.documentElement.dataset.theme='dark';theme?.addEventListener('click',()=>{const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';if(!dark)delete document.documentElement.dataset.theme;localStorage.setItem('prostartTheme',dark?'dark':'light');});
  // Форма организации: заявка уходит на сервер и ждёт проверки модератора в админ-панели.
  const form=$('#opportunityForm'), partnerResult=$('#partnerSubmitResult');
  $('#partnerBotCopy')?.addEventListener('click',async()=>{
    const link=$('#partnerBotLink')?.getAttribute('href')||'';
    if(!link||link==='#')return;
    try{await navigator.clipboard.writeText(link);toast('Ссылка скопирована');}
    catch{toast('Не удалось скопировать — выдели ссылку вручную');}
  });
  form?.addEventListener('submit',async e=>{
    e.preventDefault();const btn=form.querySelector('[type=submit]');if(btn)btn.disabled=true;
    if(partnerResult)partnerResult.hidden=true;
    try{
      const r=await fetch('api/submissions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form).entries()))});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw new Error(d.error||'Не удалось отправить заявку');
      form.reset();toast('Спасибо! Предложение отправлено на проверку модератору.');
      // Ссылка на бота с токеном заявки: открыв её, организация подключает свой чат к откликам.
      const link=safeHref(d.replyLink||'');
      if(partnerResult&&link!=='#'){
        const a=$('#partnerBotLink'), text=$('#partnerBotLinkText'), prof=$('#partnerBotProfile');
        if(a)a.href=link;
        if(text)text.textContent=link;
        const m=/^https:\/\/t\.me\/([A-Za-z0-9_]+)\?/.exec(link);
        if(m&&prof){prof.textContent='@'+m[1];prof.href='https://t.me/'+m[1];}
        partnerResult.hidden=false;
        partnerResult.scrollIntoView({behavior:'smooth',block:'nearest'});
      }
    }catch(err){toast(err instanceof TypeError||/Unexpected|JSON/.test(err.message)?'Сервер недоступен. Попробуй позже.':err.message);}
    finally{if(btn)btn.disabled=false;}
  });
})();
