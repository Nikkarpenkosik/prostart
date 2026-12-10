# Volunteer Campaigns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a verified Red Cross volunteer recruitment page, volunteer dropdown navigation, admin management and Telegram notifications.

**Architecture:** Store campaigns in a dedicated `volunteerCampaigns` JSON collection, expose them through the existing public/admin APIs and render them in the existing SPA. Reuse the current upload, admin-form and Telegram-broadcast patterns without merging volunteering into paid vacancies.

**Tech Stack:** Node.js 18+, vanilla JavaScript, HTML/CSS, JSON storage, Node built-in test assertions, Pillow for local poster conversion.

## Global Constraints

- Preserve existing pages, cards and navigation behaviour.
- Use only facts and the poster from `https://redcross-gomel.by/news/hotite-delat-mir-dobree-i-bezopasnee/`.
- Do not publish the unconfirmed Telegram contact from the forwarded screenshot.
- No runtime dependencies, API keys, bot tokens, `.env`, `users.json` or `tg-bot.json` in Git.
- New campaigns trigger one broadcast; edits and deletion trigger none.
- Posters retain their aspect ratio and are not cropped to 4:3.

---

### Task 1: Campaign collection, validation and API

**Files:**
- Modify: `server.js`
- Modify: `data/seed-content.js`
- Modify: `server-data/db.json`
- Test: `tests/telegram-integration.test.js`

**Interfaces:**
- Produces: `validateCampaign(body, existing)` and public `volunteerCampaigns` array.
- Produces: admin `POST /api/admin/volunteer-campaigns`, `PUT/DELETE /api/admin/volunteer-campaigns/:id`.
- Consumes: existing `checkImageUrl`, `clean`, `cleanUrl`, `save`, `dropUnused`, `tg.broadcast`.

- [ ] **Step 1: Write the failing integration test**

Add an authenticated POST with `title`, `organization`, `city`, `description`, `benefits`, `phone`, `source` and `image`. Assert HTTP 201, a public `volunteerCampaigns` record, and a broadcast containing `/#volunteer-campaigns`. Assert PUT preserves the object and does not increase broadcast count; DELETE returns HTTP 200.

```js
const created = await request('POST', '/api/admin/volunteer-campaigns', campaign, session);
assert.equal(created.status, 201);
assert.equal(created.body.phone, '+375 (23) 256-85-71');
const publicData = await request('GET', '/api/public');
assert.ok(publicData.body.volunteerCampaigns.some(x => x.id === created.body.id));
assert.match(events().filter(x => x.type === 'broadcast').at(-1).text, /#volunteer-campaigns/);
```

- [ ] **Step 2: Run the test and verify RED**

Run: `node tests/telegram-integration.test.js`
Expected: FAIL with HTTP 404 because the campaign endpoint does not exist.

- [ ] **Step 3: Implement the minimal collection and validator**

Initialize missing collections from `seed.volunteerCampaigns || []`. Validate title (160), organization (160), city (60), description (1200), up to six benefits (180 each), phone (40), HTTPS/HTTP source and local image. Require title, organization, city, description, source and image; permit an empty phone.

```js
function validateCampaign(b, existing) {
  const image = b.image ? checkImageUrl(b.image, 'Плакат') : (existing && existing.image);
  if (!image) throw new HttpError(400, 'Плакат: обязательное поле');
  const benefits = Array.isArray(b.benefits) ? b.benefits : [];
  if (benefits.length > 6) throw new HttpError(400, 'Не больше 6 пунктов');
  const phone = clean(b.phone, 40, { label: 'Телефон' });
  if (phone && !/^\+?[0-9][0-9\s()\-]{5,39}$/.test(phone)) throw new HttpError(400, 'Телефон: некорректный формат');
  const source = cleanUrl(b.source, 'Источник');
  if (!source) throw new HttpError(400, 'Источник: обязательное поле');
  return {
    id: existing ? existing.id : newId(),
    title: clean(b.title, 160, { required: true, label: 'Название' }),
    organization: clean(b.organization, 160, { required: true, label: 'Организация' }),
    city: clean(b.city, 60, { required: true, label: 'Город' }),
    description: clean(b.description, 1200, { required: true, label: 'Описание', multiline: true }),
    benefits: benefits.map(x => clean(x, 180, { required: true, label: 'Пункт' })).filter(Boolean),
    phone, source, image,
    createdAt: existing ? existing.createdAt : new Date().toISOString()
  };
}
```

- [ ] **Step 4: Add API routes and one POST broadcast**

Return campaigns in `/api/public` and `/api/admin/state`. Add CRUD beside the volunteer-squad routes. After POST call:

```js
tg.broadcast(`📣 Новый набор волонтёров!\n\n${item.title}\n${item.organization} · ${item.city}\n\nПодробнее: ${process.env.SITE_URL || 'http://127.0.0.1:3000'}/#volunteer-campaigns`);
```

- [ ] **Step 5: Run integration test and verify GREEN**

Run: `node tests/telegram-integration.test.js`
Expected: PASS, including campaign CRUD and exactly one campaign broadcast.

### Task 2: Navigation, public rendering and content

**Files:**
- Modify: `index.html`
- Modify: `app.js`
- Modify: `styles.css`
- Modify: `data/i18n.js`
- Create: `assets/volunteers/redcross-emergency-response.webp`
- Test: `tests/content-rendering.test.js`

**Interfaces:**
- Consumes: public `volunteerCampaigns` records from Task 1.
- Produces: `renderVolunteerCampaigns(items)` and page ID `volunteer-campaigns`.

- [ ] **Step 1: Write the failing renderer test**

Extract the renderer in the existing VM test and pass a campaign fixture. Assert an escaped title, `tel:+375232568571`, an HTTPS source with `target="_blank" rel="noopener noreferrer"`, three benefit items and the local poster.

```js
assert.match(html, /href="tel:\+375232568571"/);
assert.match(html, /href="https:\/\/redcross-gomel\.by\/news\/hotite-delat-mir-dobree-i-bezopasnee\/"/);
assert.equal((html.match(/<li>/g) || []).length, 3);
```

- [ ] **Step 2: Run renderer test and verify RED**

Run: `node tests/content-rendering.test.js`
Expected: FAIL because `renderVolunteerCampaigns` is missing.

- [ ] **Step 3: Implement dropdown and campaign page**

Replace the plain volunteer button with `volunteerMenu` and `volunteerMenuToggle`, reusing `nav-dropdown` markup. Add page `volunteer-campaigns`, track `volunteerPages`, close both menus on navigation/outside click and restore focus on Escape. Add Belarusian static-interface translations.

- [ ] **Step 4: Implement safe rendering and responsive styles**

Use `esc`, `safeHref` and digits-only `tel:` construction. Render an empty state when no campaigns exist. Use a two-column card with a vertical poster and one column below 680 px. Extend the lightbox selector to `.campaign-poster img` without changing existing photo behaviour.

- [ ] **Step 5: Download the official poster locally**

Fetch `https://redcross-gomel.by/wp-content/uploads/2026/11/5188567914209027201-808x1024.jpg`, convert it to WebP without cropping, and assert Pillow opens the result at 808×1024 or larger proportional dimensions.

- [ ] **Step 6: Add the verified campaign to seed and current database**

Use the exact official source URL and these benefits: join a friendly community; gain emergency-response knowledge and experience; understand that personal help matters. Do not add an unverified deadline, age requirement, member count or Telegram application contact.

- [ ] **Step 7: Run renderer and syntax tests**

Run: `node --check app.js && node tests/content-rendering.test.js`
Expected: PASS.

### Task 3: Admin campaign management and poster upload

**Files:**
- Modify: `admin/admin.js`
- Test: `tests/telegram-integration.test.js`

**Interfaces:**
- Consumes: campaign CRUD routes from Task 1.
- Produces: admin tab `campaigns` and aspect-ratio-preserving `posterToDataUrl(file)`.

- [ ] **Step 1: Add the admin tab and CRUD forms**

Add `campaigns` between volunteer squads and documents. Render organization, city, title and actions for edit/delete. Form fields map one-to-one to `validateCampaign`; the benefits textarea splits on newlines and removes empty lines.

- [ ] **Step 2: Preserve poster proportions**

Implement `posterToDataUrl(file)` with the same JPEG/PNG/WebP checks as `fileToDataUrl`, but scale only when the longest side exceeds 1600 px. Do not draw onto a 1200×900 canvas. Upload through the existing authenticated `/api/admin/upload` endpoint.

- [ ] **Step 3: Check admin JavaScript and API again**

Run: `node --check admin/admin.js && npm test`
Expected: all existing and campaign tests PASS.

### Task 4: Browser verification and delivery

**Files:**
- Modify only files implicated by a reproduced verification failure.

- [ ] **Step 1: Start the temporary preview**

Run: `TG_TOKEN='' npm run dev -- --host 127.0.0.1 --port 3000`
Expected: server listens on port 3000; real Telegram is not contacted during verification.

- [ ] **Step 2: Verify desktop interactions**

Open `/#volunteer-campaigns`; assert one Red Cross card, loaded poster with `naturalWidth > 0`, correct phone/source links and three benefits. Open/close both dropdowns, select pages, close with Escape and verify lightbox open/close.

- [ ] **Step 3: Verify mobile and existing pages**

Emulate 390 px width. Assert `document.documentElement.scrollWidth <= innerWidth`, a single-column campaign card and usable dropdown items. Check existing `/#volunteer`, `/#activity` and `/#home` still render.

- [ ] **Step 4: Run final automated checks and secret scan**

Run: `npm test && node --check app.js && node --check admin/admin.js && node --check server.js`
Assert database campaign facts match the official source and no staged file matches API-key, Telegram-token or private-key patterns.

- [ ] **Step 5: Stop preview, commit and push**

Stop the temporary server and confirm port 3000 is closed. Commit all feature files and push `main` to `origin`; compare `git ls-remote origin refs/heads/main` with local `HEAD` and confirm `git status --short --branch` is clean.
