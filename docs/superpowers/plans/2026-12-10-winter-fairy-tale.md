# Winter Fairy Tale Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an illustrated winter theme, controllable snow, a verified mixed news feed and a substantially stronger low-vision mode without changing site data workflows.

**Architecture:** Keep editorial links in `data/news.js`, derive local feed items from the existing public/seed payload, and render everything through escaped vanilla-JS templates. Put decorative animation in isolated `winter.js`/`winter.css`; explicit preferences and accessibility signals start and stop one animation loop.

**Tech Stack:** Node.js 18+, browser JavaScript, HTML, CSS, SVG, Canvas 2D, Node built-in tests, existing InAppBrowser verification.

## Global Constraints

- Preserve all existing pages, routes, admin CRUD, Telegram behaviour and content.
- No new runtime dependencies or remote asset execution.
- External news is a curated, dated selection, not a claim of automatic live updates.
- No invented dates for gallery/campaign items.
- Snow never intercepts input and stops for reduced motion, low-vision mode and hidden tabs.
- The low-vision mode removes decorative motion and increases small text and controls, not just `body`.
- Tests use mock Telegram only; never send real broadcasts.

---

### Task 1: Verified mixed feed

**Files:**
- Create: `data/news.js`
- Create: `tests/news-feed.test.js`
- Modify: `index.html`
- Modify: `app.js`
- Modify: `data/i18n.js`

**Interfaces:**
- Consumes: `window.SEED_CONTENT.gallery`, `volunteerCampaigns`, `/api/public` responses and `window.PROSTART_NEWS`.
- Produces: `buildNewsItems(news, campaigns, gallery)`, `newsCardsHtml(items, filter)`, `renderNewsFeed()` and filter values `all|site|news`.

- [ ] **Step 1: Write the failing feed test**

Extract the feed block from `app.js` in a VM with the existing `$`, `esc` and `safeHref` test doubles. Use one campaign, two gallery entries, three dated external entries and a malicious title/URL. Assert six items maximum, three external items in `news`, three local items in `site`, no executable script, no unsafe external URL, safe `noopener noreferrer`, internal routes and no fabricated local date.

```js
const items = context.buildNewsItems(external, campaigns, gallery);
assert.equal(items.length, 6);
assert.equal((context.newsCardsHtml(items, 'news').match(/class="news-card"/g) || []).length, 3);
assert.equal((context.newsCardsHtml(items, 'site').match(/class="news-card"/g) || []).length, 3);
assert.match(context.newsCardsHtml(items, 'all'), /data-nav="volunteer-campaigns"/);
assert.ok(!context.newsCardsHtml(items, 'all').includes('<script>'));
assert.ok(!context.newsCardsHtml(items, 'all').includes('href="javascript:'));
```

- [ ] **Step 2: Run RED**

Run: `node tests/news-feed.test.js`
Expected: FAIL because the feed functions do not exist.

- [ ] **Step 3: Add the three verified external entries**

Create `data/news.js` with `window.PROSTART_NEWS = [...]` in newest-first order. Use these exact sources and dates:

```js
window.PROSTART_NEWS = [
  { id:'grgmu-winter-2026', title:'Волонтёры ГрГМУ готовят добрые дела к Новому году', summary:'Поздравительные открытки, утренники и поддержка детей и пожилых людей.', publishedAt:'2026-12-07', dateLabel:'7 декабря 2026', sourceName:'БелТА', url:'https://belta.by/society/view/chto-gotovjat-k-novomu-godu-volontery-grgmu-i-pochemu-dobrovolchestvo-vazhno-dlja-buduschih-vrachej-814368-2026/' },
  { id:'brest-school-volunteers-2026', title:'Школьники Брестской области — о привычке делать добро', summary:'Истории волонтёров из Ивацевичей и Кобрина о помощи людям и участии в акциях.', publishedAt:'2026-12-04', dateLabel:'4 декабря 2026', sourceName:'БелТА', url:'https://belta.by/regions/view/zarjazhajus-ot-pomoschi-drugim-shkolniki-iz-brestskoj-oblasti-rasskazali-kak-ih-izmenilo-volonterstvo-814037-2026/' },
  { id:'mogilev-forum-2026', title:'Форум «Время выбрало нас!» объединил волонтёров в Могилеве', summary:'Награждение добровольцев, практические занятия и выездные добрые дела.', publishedAt:'2026-12-03', dateLabel:'3 декабря 2026', sourceName:'БелТА', url:'https://belta.by/regions/view/forum-volonterov-vremja-vybralo-nas-objedinil-v-mogileve-luchshih-dobrovoltsev-regiona-813807-2026/' }
];
```

- [ ] **Step 4: Implement escaped feed building and filtering**

Add a clearly delimited feed block before `loadContent()`:

```js
let newsItems = [], newsFilter = 'all';
function buildNewsItems(news, campaigns, gallery) {
  const localCampaigns=(campaigns||[]).slice(0,1).map(c=>({id:'campaign-'+c.id,kind:'site',title:c.title,summary:[c.organization,c.city].filter(Boolean).join(' · '),sourceName:'ПРОСТАРТ · Актуальный набор',dateLabel:'',route:'volunteer-campaigns',url:'#volunteer-campaigns'}));
  const external=(news||[]).slice(0,3).map(n=>({...n,kind:'news',external:true}));
  const photos=(gallery||[]).slice(0,2).map(g=>({id:'gallery-'+g.id,kind:'site',title:g.name,summary:[g.school,g.city].filter(Boolean).join(' · '),sourceName:'ПРОСТАРТ · Фотогалерея',dateLabel:'',route:'activity',url:'#activity'}));
  return [...localCampaigns,...external,...photos].slice(0,6);
}
function newsCardsHtml(items, filter='all') {
  const filtered=(items||[]).filter(x=>filter==='all'||x.kind===filter);
  if(!filtered.length)return '<p class="news-empty">В этой подборке пока ничего нет.</p>';
  return filtered.map(x=>{
    if(x.external&&safeHref(x.url)==='#')return '';
    const external=!!x.external;
    const href=external?safeHref(x.url):'#';
    const attrs=external?`href="${esc(href)}" target="_blank" rel="noopener noreferrer"`:`href="${esc(x.url)}" data-nav="${esc(x.route)}"`;
    return `<article class="news-card"><span class="news-card-kind">${esc(x.sourceName)}</span><h3><a ${attrs}>${esc(x.title)}</a></h3><p>${esc(x.summary)}</p>${x.publishedAt?`<time datetime="${esc(x.publishedAt)}">${esc(x.dateLabel)}</time>`:''}</article>`;
  }).join('');
}
```

`renderNewsFeed()` writes `newsCardsHtml(newsItems,newsFilter)` into `#newsList` and updates each `[data-news-filter]` `aria-pressed`. A delegated click listener accepts only `all`, `site`, `news`. Both API and seed branches of `loadContent()` assign `newsItems=buildNewsItems(window.PROSTART_NEWS,d.volunteerCampaigns,d.gallery)` (or seed equivalents) and call `renderNewsFeed()`.

- [ ] **Step 5: Add the home-page rail and translations**

Load `data/news.js` before `app.js`. Wrap `finder-section` and the following rail in `.home-workspace`; keep `safety-band` outside it:

```html
<aside class="news-rail" id="newsRail" aria-labelledby="newsRailTitle">
<details open><summary><span><small>ДОБРЫЕ НОВОСТИ</small><b id="newsRailTitle">В фокусе</b></span><span aria-hidden="true">↗</span></summary>
<p class="news-rail-note">Материалы сайта и проверенные публикации со ссылками на источники.</p>
<div class="news-filters" aria-label="Фильтр ленты"><button type="button" data-news-filter="all" aria-pressed="true">Все</button><button type="button" data-news-filter="site" aria-pressed="false">На сайте</button><button type="button" data-news-filter="news" aria-pressed="false">Новости</button></div>
<div class="news-list" id="newsList" aria-live="polite"></div></details></aside>
```

Add Belarusian translations for all static strings above. Dynamic Russian source titles remain Russian, consistent with the existing dictionary.

- [ ] **Step 6: Verify and commit**

Run: `node --check app.js && node tests/news-feed.test.js && npm test`
Expected: all PASS.
Commit only Task 1 files with `git commit -m "Add verified mixed news feed"`; do not stage unrelated campaign files.

### Task 2: Illustrated winter theme and controllable snow

**Files:**
- Create: `assets/winter-forest.svg`
- Create: `winter.css`
- Create: `winter.js`
- Create: `tests/winter-behavior.test.js`
- Modify: `index.html`
- Modify: `app.js`
- Modify: `data/i18n.js`
- Modify: `package.json`

**Interfaces:**
- Consumes: `html[data-a11y="1"]`, `prefers-reduced-motion`, `document.hidden`, `localStorage.prostartSnow`.
- Produces: `snowAllowed(a11y,reduced,hidden,preference)`, `snowCount(width)`, button `#snowToggle`, canvas `#winterSnow`, event `prostart:a11y`.

- [ ] **Step 1: Write failing pure behaviour tests**

Extract the pure helper section from `winter.js` and assert:

```js
assert.equal(context.snowAllowed(false,false,false,'1'),true);
assert.equal(context.snowAllowed(true,false,false,'1'),false);
assert.equal(context.snowAllowed(false,true,false,'1'),false);
assert.equal(context.snowAllowed(false,false,true,'1'),false);
assert.equal(context.snowAllowed(false,false,false,'0'),false);
assert.equal(context.snowCount(390),24);
assert.equal(context.snowCount(1440),36);
```

- [ ] **Step 2: Run RED**

Run: `node tests/winter-behavior.test.js`
Expected: FAIL because `winter.js` does not exist.

- [ ] **Step 3: Add the local illustration and theme**

Create a 1600×900 SVG with a pale sky, three layers of snow hills, varied green fir silhouettes, sparse red berries and a small red/green Belarusian ornament strip. No text, scripts, foreign objects or remote references. `winter.css` places it behind `.page-shell`, defines the ice/green/berry/gold palette, the `.home-workspace` grid (`minmax(0,1fr) 300px` above 1180 px), sticky rail, responsive one-column layout, cards, filter states, decorative snowflakes and low-vision overrides from Task 3. Add `@media (prefers-reduced-motion:reduce)` disabling decorative animation.

Load `winter.css` after `styles.css`, `winter.js` after `app.js`, and add the decorative canvas and three `aria-hidden="true"` floating shapes. Put `#snowToggle` beside the existing theme/language buttons with a snowflake SVG and visible text «Снег». Add the Belarusian translation «Снег» and the on/off accessible labels to `data/i18n.js`.

- [ ] **Step 4: Implement one safe animation loop**

Use these exact pure helpers in a delimited section:

```js
function snowAllowed(a11y,reduced,hidden,preference){return !a11y&&!reduced&&!hidden&&preference!=='0';}
function snowCount(width){return width<680?24:36;}
```

The controller reads `matchMedia('(prefers-reduced-motion: reduce)')`, caps DPR at 2, sizes canvas to the viewport, creates `snowCount(innerWidth)` particles and calls `requestAnimationFrame` only if none is pending. `tick()` clears and redraws flakes, then requests the next frame only while `snowAllowed(...)` remains true. `stopSnow()` cancels the pending ID, resets it to 0 and clears the canvas. `visibilitychange`, media-query changes, resize and `prostart:a11y` refresh the controller. `#snowToggle` stores `0`/`1`, updates `aria-pressed` and its accessible label, and is disabled when motion is reduced or low-vision mode is active. Catch localStorage errors. Missing canvas/context must leave all other site functions intact.

In `setA11y(on)`, after saving the preference dispatch:

```js
document.dispatchEvent(new CustomEvent('prostart:a11y',{detail:{enabled:on}}));
```

- [ ] **Step 5: Verify and commit**

Add both new tests to `package.json` `test` before the integration test.
Run: `node --check winter.js && node tests/winter-behavior.test.js && npm test`
Expected: PASS; snow helper rejects every disabled condition.
Commit Task 2 files only with `git commit -m "Add illustrated winter theme and snowfall"`.

### Task 3: Strong low-vision mode and interaction polish

**Files:**
- Modify: `winter.css`
- Modify: `index.html`
- Modify: `app.js`
- Modify: `data/i18n.js`

**Interfaces:**
- Consumes: existing `setA11y(on)` and persistent `prostartA11y`.
- Produces: explicit high-contrast/large-text overrides and a mobile-native rail.

- [ ] **Step 1: Add explicit accessibility CSS**

At the end of `winter.css`, override prior fixed pixel sizes under `html[data-a11y="1"]`: body 20 px; `p`, `li`, `label`, inputs and buttons at least 18 px; `.source-note`, `.eyebrow`, `.news-card-kind`, `time` at least 16 px; nav and filters 18 px; interactive min-height 52 px; focus outline 3 px. Set `--muted:#25332b`, `--line:#445249`, surfaces to solid white, underline links, use 2 px card borders, hide `.winter-decoration`/`#winterSnow`, set all decorative animation/transition to none and `scroll-behavior:auto`. Add `overflow-wrap:anywhere` to long card/source text. Below 680 px all workspace and campaign grids are one column and the news rail is not sticky.

- [ ] **Step 2: Make mobile rail disclosure deterministic**

On initial load only, if `matchMedia('(max-width:1180px)').matches`, remove `open` from `#newsRail details`; otherwise set it. Do not override subsequent manual open/close actions on resize. Update the low-vision button title to «Крупный текст, высокий контраст и отключение анимации» and add its Belarusian text-node translations where applicable.

- [ ] **Step 3: Verify syntax and regressions**

Run: `npm test && node --check app.js && node --check winter.js && node --check admin/admin.js && node --check server.js && git diff --check`
Expected: all PASS and no diff errors.
Commit Task 3 files with `git commit -m "Strengthen low vision mode and responsive feed"`.

### Task 4: Browser verification and delivery

**Files:**
- Modify only files implicated by a reproduced failure.

- [ ] **Step 1: Finish campaign browser checks**

Start `TG_TOKEN='' DEEPSEEK_API_KEY='' npm run dev -- --host 127.0.0.1 --port 3000`. On `/#volunteer-campaigns`, assert one card, image `naturalWidth=808`, `naturalHeight=1024`, three benefits, `tel:+375232568571`, the exact HTTPS source, lightbox open/close, both dropdowns and Escape focus restoration.

- [ ] **Step 2: Verify winter controls and feed**

Assert six initial cards; `news` shows three external dated links, `site` shows local campaign/gallery links, `all` restores six. Exercise internal navigation and native disclosure. Toggle snow and reload to verify persistence. Assert canvas has no animation while low-vision or reduced motion is active and no duplicate loop after repeated visibility/preference changes.

- [ ] **Step 3: Verify layouts and old scenarios**

At 1440 px check the right rail, at 820 px and 390 px check one-column layout and `document.documentElement.scrollWidth<=innerWidth`. Enable low-vision, measure body/small/control computed sizes and contrast colours, navigate all pages and ensure the setting persists. Check `home`, `activity`, `volunteer`, organization form, lightbox and admin login without real credentials or broadcasts.

- [ ] **Step 4: Final checks, stop and publish**

Run full `npm test`, syntax checks, `git diff --check`, inspect `git diff` and staged secret patterns. Stop the preview and verify port 3000 is closed. Commit any remaining campaign/docs/test files with `git commit -m "Add volunteer campaigns and complete verification"`, push `origin main`, compare `git ls-remote origin refs/heads/main` to `HEAD`, and require a clean `git status --short --branch`.
