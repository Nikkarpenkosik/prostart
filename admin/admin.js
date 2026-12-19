(() => {
  'use strict';
  /* Все данные выводятся через textContent / DOM — без innerHTML, чтобы текст из заявок не мог выполнить код. */
  const $ = (s, r = document) => r.querySelector(s);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  try { const t = localStorage.getItem('prostartTheme') || localStorage.getItem('theme'); if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t; } catch { /* ignore */ }

  let csrf = '', state = null, tab = 'subs', subFilter = 'pending', me = null, mustChange = false;

  async function api(path, { method = 'GET', body } = {}) {
    let r;
    try {
      r = await fetch('../api/admin' + path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch { throw new Error('Сервер недоступен. Проверь, что сайт запущен.'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || 'Ошибка запроса'); e.status = r.status; e.code = d.code; throw e; }
    return d;
  }
  let toastTimer;
  function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : ''); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3600); }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Ссылка скопирована'); }
    catch { window.prompt('Скопируй ссылку:', text); }
  }
  async function run(btn, fn) {
    if (btn) btn.disabled = true;
    try { await fn(); } catch (e) {
      if (e.status === 401) return showLogin();
      if (e.code === 'must_change') { mustChange = true; tab = 'pw'; return render(); }
      toast(e.message, true);
    } finally { if (btn) btn.disabled = false; }
  }
  const imgSrc = u => (/^(data:|https?:)/.test(u) ? u : '../' + u);
  const fmtDate = iso => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  /* ---------- изображения: единый размер 1200×900 (4:3), обрезка по центру ---------- */
  const PHOTO_W = 1200, PHOTO_H = 900; // все загружаемые фото приводятся к этому размеру
  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Нужен файл JPG, PNG или WebP'));
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('Не удалось прочитать файл'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Не удалось открыть изображение'));
        img.onload = () => {
          // Центральная обрезка до пропорции 4:3, затем масштаб до 1200×900.
          const targetRatio = PHOTO_W / PHOTO_H, srcRatio = img.width / img.height;
          let sw = img.width, sh = img.height, sx = 0, sy = 0;
          if (srcRatio > targetRatio) { sw = Math.round(img.height * targetRatio); sx = Math.round((img.width - sw) / 2); }
          else { sh = Math.round(img.width / targetRatio); sy = Math.round((img.height - sh) / 2); }
          const c = document.createElement('canvas'); c.width = PHOTO_W; c.height = PHOTO_H;
          const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, PHOTO_W, PHOTO_H);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, PHOTO_W, PHOTO_H);
          resolve(c.toDataURL('image/jpeg', 0.86));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  // Плакаты сохраняют исходные пропорции; уменьшаем только слишком большие изображения.
  function posterToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Нужен файл JPG, PNG или WebP'));
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('Не удалось прочитать файл'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Не удалось открыть изображение'));
        img.onload = () => {
          const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement('canvas'); c.width = width; c.height = height;
          c.getContext('2d').drawImage(img, 0, 0, width, height);
          resolve(c.toDataURL('image/jpeg', 0.88));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function pdfToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (file.type !== 'application/pdf') return reject(new Error('Нужен файл в формате PDF'));
      if (file.size > 8 * 1024 * 1024) return reject(new Error('PDF больше 8 МБ'));
      const fr = new FileReader(); fr.onerror = () => reject(new Error('Не удалось прочитать файл')); fr.onload = () => resolve(fr.result); fr.readAsDataURL(file);
    });
  }
  async function uploadPdf(file) { return (await api('/upload-doc', { method: 'POST', body: { dataUrl: await pdfToDataUrl(file) } })).url; }
  async function uploadFile(file) { const dataUrl = await fileToDataUrl(file); return (await api('/upload', { method: 'POST', body: { dataUrl } })).url; }
  async function uploadPoster(file) { const dataUrl = await posterToDataUrl(file); return (await api('/upload', { method: 'POST', body: { dataUrl } })).url; }

  /* ---------- вход / выход ---------- */
  function showLogin() { csrf = ''; $('#appView').hidden = true; $('#loginView').hidden = false; $('#loginPass').value = ''; $('#loginName').focus(); }
  async function showApp() {
    $('#loginView').hidden = true; $('#appView').hidden = false; $('#userName').textContent = me;
    if (mustChange) { tab = 'pw'; return render(); }
    await reload();
  }
  async function reload() { state = await api('/state'); render(); }

  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault(); $('#loginError').textContent = '';
    run(e.submitter, async () => {
      try {
        const d = await api('/login', { method: 'POST', body: { login: $('#loginName').value, password: $('#loginPass').value } });
        csrf = d.csrf; me = d.login; mustChange = d.mustChange; await showApp();
      } catch (err) { $('#loginError').textContent = err.message; throw Object.assign(new Error(err.message), { status: 0 }); }
    });
  });
  $('#logoutBtn').addEventListener('click', () => run(null, async () => { await api('/logout', { method: 'POST' }); showLogin(); }));

  /* ---------- каркас ---------- */
  function render() {
    const pending = state ? state.submissions.filter(s => s.status === 'pending').length : 0;
    const tabs = mustChange ? [['pw', 'Пароль']] : [['subs', 'Заявки на вакансии'], ['gallery', 'Фотогалерея отрядов'], ['vol', 'Волонтёрские отряды'], ['campaigns', 'Актуальные наборы'], ['docs', 'Нормативная база'], ['ai', 'Пояснения ИИ'], ['pw', 'Пароль']];
    const nav = $('#tabs'); nav.replaceChildren(...tabs.map(([id, label]) => h('button', { class: 'tab' + (tab === id ? ' active' : ''), type: 'button', onclick: () => { tab = id; render(); } }, label, id === 'subs' && pending ? h('span', { class: 'badge' }, pending) : null)));
    const panel = $('#panel'); panel.replaceChildren();
    if (tab === 'subs') renderSubs(panel); else if (tab === 'gallery') renderGallery(panel); else if (tab === 'vol') renderSquads(panel); else if (tab === 'campaigns') renderCampaigns(panel); else if (tab === 'docs') renderDocs(panel); else if (tab === 'ai') renderAi(panel); else renderPassword(panel);
  }

  /* ---------- заявки ---------- */
  const STATUS = { pending: 'ОЖИДАЕТ ПРОВЕРКИ', approved: 'ОПУБЛИКОВАНО', rejected: 'ОТКЛОНЕНО' };
  function renderSubs(panel) {
    const all = state.submissions, counts = { pending: 0, approved: 0, rejected: 0 }; all.forEach(s => counts[s.status]++);
    panel.append(h('div', { class: 'head' }, h('div', {}, h('div', { class: 'kicker' }, 'МОДЕРАЦИЯ'), h('h2', {}, 'Заявки от организаций'), h('p', { class: 'muted' }, 'Одобренные предложения сразу появляются в каталоге на главной странице.'))));
    panel.append(h('div', { class: 'chips' }, [['pending', 'Ожидают'], ['approved', 'Опубликованы'], ['rejected', 'Отклонены'], ['all', 'Все']].map(([k, l]) =>
      h('button', { class: 'chip' + (subFilter === k ? ' active' : ''), type: 'button', onclick: () => { subFilter = k; render(); } }, `${l} · ${k === 'all' ? all.length : counts[k]}`))));
    const externalResponses = ((state && state.responses) || []).filter(r => r && !r.submissionId && r.vacancyId);
    if (externalResponses.length) {
      const shown = externalResponses.slice(0, 50);
      panel.append(h('article', { class: 'card' },
        h('div', { class: 'meta' }, h('span', { class: 'tag approved' }, 'ОТКЛИКИ НА ВНЕШНИЕ ВАКАНСИИ'), h('span', {}, `через бота · ${externalResponses.length}`)),
        h('h3', {}, 'Передать работодателю: отклики на вакансии ГСЗ и других источников'),
        h('p', { class: 'muted' }, 'Подросток откликнулся через Telegram-бота. Имя, @username и сообщение сохранены — передай отклик работодателю и напиши подростку в Telegram.'),
        h('div', { class: 'response-box' }, h('ul', { class: 'response-list' }, shown.map(r => {
          const src = /^https?:\/\//i.test(r.gszUrl || r.sourceUrl || '') ? (r.gszUrl || r.sourceUrl) : '';
          return h('li', {},
            h('div', { class: 'response-who' }, h('b', {}, r.name), ' · ', h('a', { href: 'https://t.me/' + r.telegram, target: '_blank', rel: 'noopener noreferrer' }, '@' + r.telegram), ' · ', h('span', { class: 'muted' }, fmtDate(r.createdAt))),
            h('p', {}, h('b', {}, r.vacancyTitle || r.title || 'Вакансия'), r.employer ? ' — ' + r.employer : '', r.city ? ' · ' + r.city : '', r.sourceName ? ' (' + r.sourceName + ')' : ''),
            h('p', {}, r.message),
            src ? h('p', {}, h('a', { href: src, target: '_blank', rel: 'noopener noreferrer' }, 'Открыть вакансию на сайте источника ↗')) : null);
        }), externalResponses.length > shown.length ? h('li', { class: 'muted' }, `…и ещё ${externalResponses.length - shown.length} более ранних`) : null))
      ));
    }
    const list = all.filter(s => subFilter === 'all' || s.status === subFilter);
    if (!list.length) return panel.append(h('div', { class: 'empty' }, 'Здесь пока пусто.'));
    list.forEach(s => panel.append(subCard(s)));
  }
  function subCard(s) {
    const isVac = s.offerType === 'vacancy';
    let gszOk = false; try { const u = new URL(s.gszUrl); gszOk = u.protocol === 'https:' && u.hostname === 'gsz.gov.by'; } catch { /* нет ссылки */ }
    const note = h('input', { maxlength: '300', placeholder: 'Комментарий (необязательно)', value: s.note || '' });
    const check = h('input', { type: 'checkbox', checked: s.checked });
    const botName = (state && state.botUsername) || 'prostartbrsmbot';
    const botLink = s.replyToken ? `https://t.me/${botName}?start=r_${s.replyToken}` : '';
    const responses = ((state && state.responses) || []).filter(r => r && r.submissionId === s.id);
    const shownResponses = responses.slice(0, 30);
    const decide = (btn, status) => run(btn, async () => { await api(`/submissions/${s.id}/decision`, { method: 'POST', body: { status, note: note.value, checked: check.checked } }); toast(status === 'approved' ? 'Опубликовано' : status === 'rejected' ? 'Отклонено' : 'Снято с публикации'); await reload(); });
    return h('article', { class: 'card ' + s.status },
      h('div', { class: 'meta' }, h('span', { class: 'tag ' + s.status }, STATUS[s.status]), h('span', { class: 'tag' }, isVac ? 'ВАКАНСИЯ' : 'ПРОГРАММА / ИНИЦИАТИВА'), h('span', {}, fmtDate(s.createdAt))),
      h('h3', {}, s.title),
      h('div', { class: 'meta' }, h('span', {}, '🏢 ' + s.employer), h('span', {}, '📍 ' + s.city), h('span', {}, '🏷 ' + s.catalogCategory + (s.sphere ? ' · ' + s.sphere : '')), h('span', {}, '💰 ' + s.pay), s.schedule ? h('span', {}, '🕒 ' + s.schedule) : null),
      h('p', { class: 'desc' }, s.description),
      s.gszUrl ? h('p', {}, 'Ссылка ГСЗ: ', h('a', { href: s.gszUrl, target: '_blank', rel: 'noopener noreferrer' }, s.gszUrl)) : null,
      s.telegram ? h('p', {}, 'Telegram организации: ', h('a', { href: 'https://t.me/' + s.telegram, target: '_blank', rel: 'noopener noreferrer' }, '@' + s.telegram)) : h('p', { class: 'muted' }, 'Telegram организации не указан.'),
      h('div', { class: 'field', style: 'margin-top:10px' },
        h('label', { style: 'display:block;margin-bottom:6px' }, 'Email организации для откликов'),
        h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
          h('input', { maxlength: '120', placeholder: 'hr@organization.by', type: 'email', value: s.email || '', id: 'email-' + s.id }),
          h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: e => run(e.currentTarget, async () => {
            const input = $('#email-' + s.id);
            const d = await api('/submissions/' + s.id + '/contact', { method: 'POST', body: { email: (input && input.value || '').trim() } });
            toast(d.email ? 'Email сохранён: ' + d.email : 'Email удалён — отклики пойдут только в Telegram или куратору');
            await reload();
          }) }, 'Сохранить email')),
        h('p', { class: 'muted', style: 'font-size:12px;margin-top:4px' }, s.email ? 'Письма об откликах приходят на этот адрес.' : 'Email не указан: письма не отправляются, отклик передаёт куратор (или чат бота).')),
      isVac && !gszOk ? h('p', { class: 'warn' }, 'Нет рабочей ссылки на gsz.gov.by — проверь вакансию вручную.') : null,
      botLink ? h('div', { class: 'bot-link' },
        h('p', {}, s.chatId ? `🤖 Бот подключён к чату ${s.chatId}${s.chatUsername ? ' (@' + s.chatUsername + ')' : ''}${s.chatLinkedAt ? ' · ' + fmtDate(s.chatLinkedAt) : ''} — отклики приходят в этот чат.` : '🤖 Бот пока не подключён. Отправь организации ссылку — после перехода и команды /start отклики пойдут в её чат.'),
        h('p', { class: 'bot-link-url' }, h('a', { href: botLink, target: '_blank', rel: 'noopener noreferrer' }, botLink)),
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => copyText(botLink) }, 'Скопировать ссылку')) : null,
      h('div', { class: 'response-box' },
        h('h4', {}, `Отклики подростков${responses.length ? ' · ' + responses.length : ''}`),
        shownResponses.length
          ? h('ul', { class: 'response-list' }, shownResponses.map(r => h('li', {},
            h('div', { class: 'response-who' }, h('b', {}, r.name), ' · ', h('a', { href: 'https://t.me/' + r.telegram, target: '_blank', rel: 'noopener noreferrer' }, '@' + r.telegram), ' · ', h('span', { class: 'muted' }, fmtDate(r.createdAt))),
            h('p', {}, r.message))), responses.length > shownResponses.length ? h('li', { class: 'muted' }, `…и ещё ${responses.length - shownResponses.length} более ранних`) : null)
          : h('p', { class: 'muted' }, 'Откликов с сайта пока нет.')),
      s.status !== 'approved' ? h('div', {},
        isVac ? h('label', { class: 'check' }, check, 'Я открыл запись в банке вакансий ГСЗ и сверил название, организацию и условия') : null,
        h('div', { class: 'field', style: 'margin-top:10px' }, note)) : null,
      s.reviewedBy ? h('p', { class: 'muted', style: 'font-size:12px;margin-top:8px' }, `Решение: ${s.reviewedBy}, ${fmtDate(s.reviewedAt)}${s.note ? ' — ' + s.note : ''}`) : null,
      h('div', { class: 'actions' },
        s.status !== 'approved' ? h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: e => decide(e.currentTarget, 'approved') }, 'Одобрить и опубликовать') : h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: e => decide(e.currentTarget, 'pending') }, 'Снять с публикации'),
        s.status !== 'rejected' ? h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: e => decide(e.currentTarget, 'rejected') }, 'Отклонить') : null,
        h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: e => { if (confirm('Удалить заявку навсегда?')) run(e.currentTarget, async () => { await api('/submissions/' + s.id, { method: 'DELETE' }); await reload(); }); } }, 'Удалить')));
  }

  /* ---------- фотогалерея ---------- */
  function renderGallery(panel) {
    const holder = h('div');
    panel.append(h('div', { class: 'head' }, h('div', {}, h('div', { class: 'kicker' }, 'СТРАНИЦА «ДЕЯТЕЛЬНОСТЬ»'), h('h2', {}, 'Фотогалерея отрядов'), h('p', { class: 'muted' }, 'Фото, название, учреждение и город — так они показываются на сайте.')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { holder.replaceChildren(galleryForm(null, () => holder.replaceChildren())); } }, '+ Добавить фото')), holder);
    if (!state.gallery.length) return panel.append(h('div', { class: 'empty' }, 'Фотографий пока нет.'));
    const grid = h('div', { class: 'gal-grid' });
    state.gallery.forEach((g, i) => {
      const slot = h('div', { class: 'gal-item' });
      const view = () => {
        slot.replaceChildren(h('img', { src: imgSrc(g.image), alt: g.name, loading: 'lazy' }),
          h('div', { class: 'gal-body' }, h('small', {}, g.kind), h('h3', {}, g.name), h('p', {}, g.school), h('p', {}, g.city)),
          h('div', { class: 'gal-tools' },
            h('button', { class: 'btn btn-outline btn-sm', type: 'button', disabled: i === 0, onclick: e => run(e.currentTarget, async () => { await api(`/gallery/${g.id}/move`, { method: 'POST', body: { dir: 'up' } }); await reload(); }) }, '←'),
            h('button', { class: 'btn btn-outline btn-sm', type: 'button', disabled: i === state.gallery.length - 1, onclick: e => run(e.currentTarget, async () => { await api(`/gallery/${g.id}/move`, { method: 'POST', body: { dir: 'down' } }); await reload(); }) }, '→'),
            h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => { holder.replaceChildren(galleryForm(g, () => holder.replaceChildren())); holder.scrollIntoView({ behavior: 'smooth' }); } }, 'Изменить'),
            h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: e => { if (confirm(`Удалить «${g.name}» из галереи?`)) run(e.currentTarget, async () => { await api('/gallery/' + g.id, { method: 'DELETE' }); toast('Удалено'); await reload(); }); } }, 'Удалить')));
      };
      view(); grid.append(slot);
    });
    panel.append(grid);
  }
  function galleryForm(item, close) {
    let uploaded = '';
    const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
    const prev = h('img', { class: 'preview', alt: '', src: item ? imgSrc(item.image) : null, hidden: !item });
    file.addEventListener('change', () => { const f = file.files[0]; if (f) fileToDataUrl(f).then(u => { prev.src = u; prev.hidden = false; }).catch(e => toast(e.message, true)); });
    const kind = h('input', { value: item ? item.kind : 'Студенческий отряд', list: 'kinds', maxlength: '60', required: true });
    const name = h('input', { value: item ? item.name : '', maxlength: '80', required: true, placeholder: '«Звезда»' });
    const school = h('input', { value: item ? item.school : 'Гомельский государственный машиностроительный колледж', maxlength: '120', required: true });
    const city = h('input', { value: item ? item.city : 'Гомель', maxlength: '60', required: true });
    const form = h('form', { class: 'card form' }, h('h3', {}, item ? 'Изменить фото' : 'Новое фото'),
      h('datalist', { id: 'kinds' }, h('option', { value: 'Студенческий отряд' }), h('option', { value: 'Студенческий производственный отряд' })),
      h('div', { class: 'field' }, h('span', {}, item ? 'Заменить фото (необязательно)' : 'Фотография (JPG, PNG, WebP)'), file), prev,
      h('p', { class: 'muted' }, 'При загрузке фото автоматически обрезается по центру и приводится к единому размеру 1200×900 (4:3).'),
      h('div', { class: 'grid2' }, field('Тип отряда', kind), field('Название отряда', name), field('Учреждение образования', school), field('Город', city)),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Сохранить'), h('button', { class: 'btn btn-outline', type: 'button', onclick: close }, 'Отмена')));
    form.addEventListener('submit', e => { e.preventDefault(); run(e.submitter, async () => {
      if (!item && !file.files[0]) throw new Error('Выбери фотографию');
      const body = { kind: kind.value, name: name.value, school: school.value, city: city.value, image: item ? item.image : '' };
      if (file.files[0]) body.image = await uploadFile(file.files[0]);
      await api(item ? '/gallery/' + item.id : '/gallery', { method: item ? 'PUT' : 'POST', body }); toast('Сохранено'); await reload();
    }); });
    return form;
  }
  const field = (label, input, cls) => h('label', { class: 'field ' + (cls || '') }, h('span', {}, label), input);

  /* ---------- волонтёрские отряды ---------- */
  function renderSquads(panel) {
    const holder = h('div');
    panel.append(h('div', { class: 'head' }, h('div', {}, h('div', { class: 'kicker' }, 'ВКЛАДКА «ВОЛОНТЁРСТВО»'), h('h2', {}, 'Волонтёрские отряды'), h('p', { class: 'muted' }, 'Карточки отрядов в том порядке, в котором они показываются на сайте.')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => holder.replaceChildren(squadForm(null, () => holder.replaceChildren())) }, '+ Добавить отряд')), holder);
    if (!state.volunteers.length) return panel.append(h('div', { class: 'empty' }, 'Отрядов пока нет.'));
    state.volunteers.forEach((v, i) => panel.append(h('article', { class: 'card' },
      h('div', { class: 'meta' }, h('span', { class: 'tag' }, v.abbr), h('span', {}, '📍 ' + v.city), v.count ? h('span', {}, `👥 ${v.count}`) : null, h('span', {}, `🖼 фото: ${(v.photos || []).length}`), h('span', {}, `акций: ${(v.actions || []).length}`)),
      h('h3', {}, v.title), h('p', { class: 'muted' }, v.school),
      h('div', { class: 'actions' },
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', disabled: i === 0, onclick: e => run(e.currentTarget, async () => { await api(`/volunteers/${v.id}/move`, { method: 'POST', body: { dir: 'up' } }); await reload(); }) }, '↑ Выше'),
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', disabled: i === state.volunteers.length - 1, onclick: e => run(e.currentTarget, async () => { await api(`/volunteers/${v.id}/move`, { method: 'POST', body: { dir: 'down' } }); await reload(); }) }, '↓ Ниже'),
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => { holder.replaceChildren(squadForm(v, () => holder.replaceChildren())); holder.scrollIntoView({ behavior: 'smooth' }); } }, 'Изменить'),
        h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: e => { if (confirm(`Удалить отряд «${v.title}»?`)) run(e.currentTarget, async () => { await api('/volunteers/' + v.id, { method: 'DELETE' }); toast('Удалено'); await reload(); }); } }, 'Удалить')))));
  }
  function squadForm(v, close) {
    const abbr = h('input', { value: v ? v.abbr : '', maxlength: '12', required: true, placeholder: 'ГГМК' });
    const city = h('input', { value: v ? v.city : 'Гомель', maxlength: '60', required: true });
    const title = h('input', { value: v ? v.title : '', maxlength: '120', required: true, placeholder: 'Волонтёрский отряд «Доброе сердце»' });
    const school = h('input', { value: v ? v.school : '', maxlength: '120', required: true, placeholder: 'Название учреждения образования' });
    const count = h('input', { type: 'number', min: '0', max: '100000', value: v && v.count ? v.count : '' });
    const desc = h('textarea', { maxlength: '600' }); desc.value = v ? v.description : '';
    let photos = v ? [...(v.photos || [])] : [];
    const photoBox = h('div', { class: 'photos' });
    const drawPhotos = () => photoBox.replaceChildren(...photos.map((p, i) => h('div', { class: 'photo' }, h('img', { src: imgSrc(p), alt: '' }), h('button', { type: 'button', title: 'Убрать', onclick: () => { photos.splice(i, 1); drawPhotos(); } }, '×'))));
    drawPhotos();
    const pick = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true });
    pick.addEventListener('change', () => run(null, async () => {
      for (const f of [...pick.files]) { if (photos.length >= 8) { toast('Не больше 8 фото', true); break; } photos.push(await uploadFile(f)); drawPhotos(); }
      pick.value = '';
    }));
    const actBox = h('div', { class: 'form' }); let acts = v ? v.actions.map(a => ({ ...a })) : [];
    const drawActs = () => actBox.replaceChildren(...acts.map((a, i) => {
      const bind = (k, ph, max) => h('input', { value: a[k] || '', placeholder: ph, maxlength: String(max), oninput: e => { a[k] = e.target.value; } });
      return h('div', { class: 'act-row' }, bind('tag', 'Метка (АКЦИЯ)', 40), bind('title', 'Название акции', 120), bind('text', 'Описание', 300),
        h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => { acts.splice(i, 1); drawActs(); } }, 'Убрать'),
        h('div', { class: 'full grid2' }, bind('link', 'Ссылка на публикацию (необязательно)', 300), bind('linkText', 'Текст ссылки', 60)));
    }));
    drawActs();
    const form = h('form', { class: 'card form' }, h('h3', {}, v ? 'Изменить отряд' : 'Новый волонтёрский отряд'),
      h('div', { class: 'grid2' }, field('Аббревиатура учреждения', abbr), field('Город', city), field('Название отряда', title), field('Учреждение образования', school), field('Число волонтёров (необязательно)', count)),
      field('Описание', desc),
      h('div', { class: 'field' }, h('span', {}, 'Фотографии отряда (до 8)'), photoBox, pick, h('p', { class: 'muted' }, 'Каждое фото автоматически приводится к единому размеру 1200×900 (4:3).')),
      h('div', { class: 'field' }, h('span', {}, 'Акции и инициативы'), actBox, h('div', { class: 'actions' }, h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => { if (acts.length < 8) { acts.push({}); drawActs(); } } }, '+ Добавить акцию'))),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Сохранить'), h('button', { class: 'btn btn-outline', type: 'button', onclick: close }, 'Отмена')));
    form.addEventListener('submit', e => { e.preventDefault(); run(e.submitter, async () => {
      const body = { abbr: abbr.value, city: city.value, title: title.value, school: school.value, count: count.value, description: desc.value, photos, actions: acts.filter(a => (a.title || '').trim()) };
      await api(v ? '/volunteers/' + v.id : '/volunteers', { method: v ? 'PUT' : 'POST', body }); toast('Сохранено'); await reload();
    }); });
    return form;
  }

  /* ---------- актуальные наборы волонтёров ---------- */
  function renderCampaigns(panel) {
    const holder = h('div');
    panel.append(h('div', { class: 'head' }, h('div', {}, h('div', { class: 'kicker' }, 'ВОЛОНТЁРСТВО · АКТУАЛЬНЫЕ НАБОРЫ'), h('h2', {}, 'Актуальные наборы'), h('p', { class: 'muted' }, 'Публикуй только подтверждённые сведения. Обязательна ссылка на официальное объявление организации.')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => holder.replaceChildren(campaignForm(null, () => holder.replaceChildren())) }, '+ Добавить набор')), holder);
    const items = state.volunteerCampaigns || [];
    if (!items.length) return panel.append(h('div', { class: 'empty' }, 'Актуальных наборов пока нет.'));
    items.forEach(c => panel.append(h('article', { class: 'card' },
      h('div', { class: 'meta' }, h('span', { class: 'tag' }, 'НАБОР ВОЛОНТЁРОВ'), h('span', {}, '📍 ' + c.city)),
      h('h3', {}, c.title), h('p', { class: 'muted' }, c.organization),
      h('p', {}, h('a', { href: c.source, target: '_blank', rel: 'noopener noreferrer' }, 'Открыть первоисточник ↗')),
      h('div', { class: 'actions' },
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => { holder.replaceChildren(campaignForm(c, () => holder.replaceChildren())); holder.scrollIntoView({ behavior: 'smooth' }); } }, 'Изменить'),
        h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: e => { if (confirm(`Удалить набор «${c.title}»? Рассылка не будет отправлена.`)) run(e.currentTarget, async () => { await api('/volunteer-campaigns/' + c.id, { method: 'DELETE' }); toast('Набор удалён'); await reload(); }); } }, 'Удалить')))));
  }
  function campaignForm(item, close) {
    const title = h('input', { value: item ? item.title : '', maxlength: '160', required: true, placeholder: 'Название из официального объявления' });
    const organization = h('input', { value: item ? item.organization : '', maxlength: '160', required: true, placeholder: 'Полное название организации' });
    const city = h('input', { value: item ? item.city : 'Гомельская область', maxlength: '60', required: true });
    const desc = h('textarea', { maxlength: '1200', required: true }); desc.value = item ? item.description : '';
    const benefits = h('textarea', { maxlength: '1085', placeholder: 'Одна возможность участия на строку' }); benefits.value = item ? (item.benefits || []).join('\n') : '';
    const phone = h('input', { type: 'tel', value: item ? item.phone : '', maxlength: '40', placeholder: '+375 (__) ___-__-__' });
    const source = h('input', { type: 'url', value: item ? item.source : '', maxlength: '300', required: true, placeholder: 'https://…' });
    const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', required: !item });
    const prev = h('img', { class: 'preview', alt: 'Предпросмотр плаката', src: item ? imgSrc(item.image) : null, hidden: !item, style: 'width:auto;max-width:280px;max-height:420px;object-fit:contain' });
    file.addEventListener('change', () => { const f = file.files[0]; if (f) posterToDataUrl(f).then(u => { prev.src = u; prev.hidden = false; }).catch(e => toast(e.message, true)); });
    const form = h('form', { class: 'card form' }, h('h3', {}, item ? 'Изменить набор' : 'Новый актуальный набор'),
      h('p', { class: 'muted' }, item ? 'Редактирование не создаёт повторную рассылку.' : 'После публикации подписчики бота получат одно уведомление со ссылкой на страницу наборов.'),
      h('div', { class: 'grid2' }, field('Название набора *', title), field('Организация *', organization), field('Город / регион *', city), field('Телефон организатора', phone)),
      field('Описание по первоисточнику *', desc),
      field('Возможности участия — до 6 строк', benefits),
      field('Ссылка на официальное объявление *', source),
      h('div', { class: 'field' }, h('span', {}, item ? 'Заменить плакат (необязательно)' : 'Плакат (JPG, PNG, WebP) *'), file, prev,
        h('p', { class: 'muted' }, 'Плакат сохраняет исходные пропорции и не обрезается до 4:3. Уменьшаются только изображения с длинной стороной больше 1600 пикселей.')),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'submit' }, item ? 'Сохранить изменения' : 'Опубликовать и уведомить'), h('button', { class: 'btn btn-outline', type: 'button', onclick: close }, 'Отмена')));
    form.addEventListener('submit', e => { e.preventDefault(); run(e.submitter, async () => {
      if (!item && !file.files[0]) throw new Error('Выбери плакат');
      const body = { title: title.value, organization: organization.value, city: city.value, description: desc.value,
        benefits: benefits.value.split(/\r?\n/).map(x => x.trim()).filter(Boolean), phone: phone.value, source: source.value, image: item ? item.image : '' };
      if (file.files[0]) body.image = await uploadPoster(file.files[0]);
      await api(item ? '/volunteer-campaigns/' + item.id : '/volunteer-campaigns', { method: item ? 'PUT' : 'POST', body });
      toast(item ? 'Изменения сохранены без повторной рассылки' : 'Набор опубликован, рассылка запущена'); await reload();
    }); });
    return form;
  }

  /* ---------- нормативная база ---------- */
  function renderDocs(panel) {
    const holder = h('div');
    panel.append(h('div', { class: 'head' }, h('div', {}, h('div', { class: 'kicker' }, 'ВКЛАДКА «НОРМАТИВНАЯ БАЗА»'), h('h2', {}, 'Документы'), h('p', { class: 'muted' }, 'Постановления, указы и ссылки на законодательство в том порядке, в котором они показываются на сайте.')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => holder.replaceChildren(docForm(null, () => holder.replaceChildren())) }, '+ Добавить документ')), holder);
    if (!state.documents.length) return panel.append(h('div', { class: 'empty' }, 'Документов пока нет.'));
    state.documents.forEach((d, i) => panel.append(h('article', { class: 'card' },
      h('div', { class: 'meta' }, d.label ? h('span', { class: 'tag' }, d.label) : null, d.file ? h('span', {}, '📄 PDF загружен') : null, d.preview ? h('span', {}, '🖼 есть превью') : null, d.link ? h('span', {}, '🔗 есть ссылка') : null),
      h('h3', {}, d.title), d.description ? h('p', { class: 'muted' }, d.description.length > 160 ? d.description.slice(0, 157) + '…' : d.description) : null,
      h('div', { class: 'actions' },
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', disabled: i === 0, onclick: e => run(e.currentTarget, async () => { await api(`/documents/${d.id}/move`, { method: 'POST', body: { dir: 'up' } }); await reload(); }) }, '↑ Выше'),
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', disabled: i === state.documents.length - 1, onclick: e => run(e.currentTarget, async () => { await api(`/documents/${d.id}/move`, { method: 'POST', body: { dir: 'down' } }); await reload(); }) }, '↓ Ниже'),
        h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => { holder.replaceChildren(docForm(d, () => holder.replaceChildren())); holder.scrollIntoView({ behavior: 'smooth' }); } }, 'Изменить'),
        h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: e => { if (confirm(`Удалить документ «${d.title}»?`)) run(e.currentTarget, async () => { await api('/documents/' + d.id, { method: 'DELETE' }); toast('Удалено'); await reload(); }); } }, 'Удалить')))));
  }
  function docForm(d, close) {
    let file = d ? d.file : '', preview = d ? d.preview : '';
    const label = h('input', { value: d ? d.label : '', maxlength: '60', placeholder: 'ПОСТАНОВЛЕНИЕ' });
    const title = h('input', { value: d ? d.title : '', maxlength: '200', required: true, placeholder: 'Постановление Министерства образования … от … № …' });
    const desc = h('textarea', { maxlength: '700' }); desc.value = d ? d.description : '';
    const link = h('input', { type: 'url', value: d ? d.link : '', maxlength: '300', placeholder: 'https://… (необязательно)' });
    const linkText = h('input', { value: d ? d.linkText : '', maxlength: '40', placeholder: 'Текст на сайте ↗' });
    const fileState = h('p', { class: 'muted' }, file ? 'PDF уже загружен. Выбери новый файл, чтобы заменить.' : 'PDF не загружен.');
    const pdfInput = h('input', { type: 'file', accept: 'application/pdf' });
    pdfInput.addEventListener('change', () => run(null, async () => { if (!pdfInput.files[0]) return; file = await uploadPdf(pdfInput.files[0]); fileState.textContent = '✓ PDF загружен: ' + pdfInput.files[0].name; toast('PDF загружен'); }));
    const prevImg = h('img', { class: 'preview', alt: '', src: preview ? imgSrc(preview) : null, hidden: !preview });
    const prevInput = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
    prevInput.addEventListener('change', () => run(null, async () => { if (!prevInput.files[0]) return; preview = await uploadFile(prevInput.files[0]); prevImg.src = imgSrc(preview); prevImg.hidden = false; toast('Превью загружено'); }));
    const form = h('form', { class: 'card form' }, h('h3', {}, d ? 'Изменить документ' : 'Новый документ'),
      h('div', { class: 'grid2' }, field('Метка над названием', label), field('Название документа', title)),
      field('Описание', desc),
      h('div', { class: 'field' }, h('span', {}, 'PDF-файл (до 8 МБ)'), pdfInput, fileState),
      h('div', { class: 'field' }, h('span', {}, 'Превью — картинка первой страницы (необязательно)'), prevInput, prevImg),
      h('div', { class: 'grid2' }, field('Ссылка на текст документа (необязательно)', link), field('Подпись кнопки со ссылкой', linkText)),
      h('p', { class: 'muted' }, 'Нужен хотя бы PDF или ссылка.'),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Сохранить'), h('button', { class: 'btn btn-outline', type: 'button', onclick: close }, 'Отмена')));
    form.addEventListener('submit', e => { e.preventDefault(); run(e.submitter, async () => {
      await api(d ? '/documents/' + d.id : '/documents', { method: d ? 'PUT' : 'POST', body: { label: label.value, title: title.value, description: desc.value, file, preview, link: link.value, linkText: linkText.value } });
      toast('Сохранено'); await reload();
    }); });
    return form;
  }

  /* ---------- пояснения ИИ ---------- */
  function renderAi(panel) {
    const holder = h('div');
    panel.append(h('div', { class: 'head' }, h('div', {}, h('div', { class: 'kicker' }, 'КНОПКА «СПРОСИТЬ У ИИ»'), h('h2', {}, 'Пояснения профессий'),
      h('p', { class: 'muted' }, 'Когда подросток впервые спрашивает про работу, ИИ пишет пояснение, и оно сохраняется здесь. Исправь неточный текст: после правки он помечается как «проверено модератором».')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => holder.replaceChildren(aiForm()) }, '+ Добавить вручную')), holder);
    panel.append(h('p', { class: state.aiEnabled ? 'muted' : 'warn' }, state.aiEnabled ? '✓ ИИ подключён: новые вопросы обрабатываются автоматически.' : 'ИИ не подключён (на сервере нет ключа DEEPSEEK_API_KEY). Работают только пояснения из этого списка.'));
    if (!state.explanations.length) return panel.append(h('div', { class: 'empty' }, 'Пояснений пока нет. Они появятся, когда посетители начнут нажимать «Спросить у ИИ».'));
    state.explanations.forEach(x => {
      const ta = h('textarea', { maxlength: '1200', style: 'min-height:100px' }); ta.value = x.text;
      panel.append(h('article', { class: 'card ' + (x.source === 'manual' ? 'approved' : 'pending') },
        h('div', { class: 'meta' }, h('span', { class: 'tag ' + (x.source === 'manual' ? 'approved' : 'pending') }, x.source === 'manual' ? 'ПРОВЕРЕНО МОДЕРАТОРОМ' : 'СОЗДАНО ИИ'), h('span', {}, fmtDate(x.createdAt))),
        h('h3', {}, x.title), h('div', { class: 'field', style: 'margin-top:10px' }, ta),
        h('div', { class: 'actions' },
          h('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: e => run(e.currentTarget, async () => { await api('/explanations/' + x.id, { method: 'PUT', body: { text: ta.value } }); toast('Сохранено'); await reload(); }) }, 'Сохранить правку'),
          h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: e => { if (confirm('Удалить пояснение? ИИ создаст новое при следующем вопросе.')) run(e.currentTarget, async () => { await api('/explanations/' + x.id, { method: 'DELETE' }); await reload(); }); } }, 'Удалить'))));
    });
  }
  function aiForm() {
    const title = h('input', { maxlength: '100', required: true, placeholder: 'Например, Разнорабочий' }); const text = h('textarea', { maxlength: '1200', required: true });
    const form = h('form', { class: 'card form' }, h('h3', {}, 'Новое пояснение'), field('Название работы (как в вакансии)', title), field('Пояснение (3–4 предложения простым языком)', text),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Сохранить')));
    form.addEventListener('submit', e => { e.preventDefault(); run(e.submitter, async () => { await api('/explanations', { method: 'POST', body: { title: title.value, text: text.value } }); toast('Сохранено'); await reload(); }); });
    return form;
  }

  /* ---------- пароль ---------- */
  function renderPassword(panel) {
    const cur = h('input', { type: 'password', autocomplete: 'current-password', required: true, maxlength: '128' });
    const n1 = h('input', { type: 'password', autocomplete: 'new-password', required: true, maxlength: '128' });
    const n2 = h('input', { type: 'password', autocomplete: 'new-password', required: true, maxlength: '128' });
    const form = h('form', { class: 'card form', style: 'max-width:480px' }, h('h3', {}, 'Смена пароля'),
      mustChange ? h('p', { class: 'warn' }, 'Это первый вход. Задай свой пароль, чтобы продолжить.') : null,
      h('p', { class: 'muted' }, 'Не короче 10 символов, буквы и цифры.'), field('Текущий пароль', cur), field('Новый пароль', n1), field('Повтори новый пароль', n2),
      h('div', { class: 'actions' }, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Сменить пароль')));
    form.addEventListener('submit', e => { e.preventDefault(); run(e.submitter, async () => {
      if (n1.value !== n2.value) throw new Error('Новые пароли не совпадают');
      await api('/password', { method: 'POST', body: { current: cur.value, next: n1.value } });
      toast('Пароль изменён'); mustChange = false; tab = 'subs'; form.reset(); await reload();
    }); });
    panel.append(h('div', { class: 'head' }, h('div', {}, h('div', { class: 'kicker' }, 'АККАУНТ'), h('h2', {}, 'Безопасность'))), form);
  }

  /* ---------- старт ---------- */
  (async () => {
    try { const d = await api('/me'); csrf = d.csrf; me = d.login; mustChange = d.mustChange; await showApp(); }
    catch (e) { showLogin(); if (e.status !== 401) $('#loginError').textContent = e.message; }
  })();
})();
