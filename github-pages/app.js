(() => {
  const config = window.LANDING_CONFIG || {};
  const metricsId = String(config.metrikaId || '').trim();
  const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_placement'];
  const initialQuery = window.__CT_INITIAL_QUERY || {};
  const storedUtm = {};
  const query = new URLSearchParams(window.location.search);
  const cookieSettingsRequested = Boolean(initialQuery.cookieSettings) || query.get('cookie-settings') === '1';
  const yclid = /^\d{1,30}$/.test(initialQuery.yclid || query.get('yclid') || '') ? (initialQuery.yclid || query.get('yclid')) : '';
  function safeCampaignValue(raw) {
    const value = String(raw || '').trim().slice(0, 250);
    const digitCount = (value.match(/\d/g) || []).length;
    if (!value || /[\r\n\u0000-\u001f]/.test(value) || /[^\s@]+@[^\s@]+\.[^\s@]+/.test(value) || digitCount >= 10) return '';
    return value;
  }
  for (const key of utmKeys) {
    const raw = initialQuery.utm?.[key] || query.get(key);
    const value = safeCampaignValue(raw);
    if (raw && value) storedUtm[key] = value;
  }
  delete window.__CT_INITIAL_QUERY;
  function restoreCampaignUrlForAnalytics() {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.search = '';
    for (const key of utmKeys) if (storedUtm[key]) cleanUrl.searchParams.set(key, storedUtm[key]);
    if (yclid) cleanUrl.searchParams.set('yclid', yclid);
    window.history.replaceState(window.history.state, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  }
  if (window.location.search) {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.search = '';
    window.history.replaceState(window.history.state, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  }

  const consentKey = 'ct_cookie_consent_v1';
  function apiUrl(endpoint) {
    const base = String(config.leadApiUrl || '').trim();
    if (!base) return `/api/${endpoint}`;
    const url = new URL(base);
    url.searchParams.set('endpoint', endpoint);
    return url.toString();
  }
  let preferences = null;
  try { preferences = JSON.parse(localStorage.getItem(consentKey) || 'null'); } catch (_) {}
  let apiConfig = { leadsEnabled: false, analyticsEnabled: false };
  const apiConfigReady = fetch(apiUrl('config'), { headers: { Accept: 'application/json' } })
    .then((response) => response.ok ? response.json() : null)
    .then((data) => { if (data) apiConfig = data; return apiConfig; })
    .catch(() => apiConfig);
  let metrikaStarted = false;
  function startMetrika() {
    if (metrikaStarted || !preferences?.analytics || !apiConfig.analyticsEnabled || !metricsId || !/^\d+$/.test(metricsId)) return;
    restoreCampaignUrlForAnalytics();
    metrikaStarted = true;
    window[`disableYaCounter${metricsId}`] = false;
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      for (const script of document.scripts) {
        if (script.src && script.src.includes('mc.yandex.ru/metrika/tag.js')) return;
      }
      k = e.createElement(t); a = e.getElementsByTagName(t)[0]; k.async = 1; k.src = r; a.parentNode.insertBefore(k, a);
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');
    window.ym(Number(metricsId), 'init', { clickmap: false, trackLinks: false, accurateTrackBounce: true, webvisor: false });
    reachGoal('landing_view');
  }
  function reachGoal(name, params) {
    if (preferences?.analytics && typeof window.ym === 'function' && metricsId) window.ym(Number(metricsId), 'reachGoal', name, params || {});
  }
  const cookieBanner = document.querySelector('#cookie-banner');
  const cookieSettings = document.querySelector('#cookie-settings');
  const cookieBackdrop = document.querySelector('#cookie-backdrop');
  const analyticsAccept = document.querySelector('#cookie-accept');
  const analyticsToggle = cookieSettings?.querySelector('[name="analytics"]');
  function syncAnalyticsControls() {
    const unavailableBanner = document.querySelector('#analytics-unavailable-banner');
    const unavailableSettings = document.querySelector('#analytics-unavailable-settings');
    if (apiConfig.analyticsEnabled) {
      if (analyticsAccept) analyticsAccept.hidden = false;
      if (analyticsToggle) analyticsToggle.disabled = false;
      if (unavailableBanner) unavailableBanner.hidden = true;
      if (unavailableSettings) unavailableSettings.hidden = true;
    } else {
      if (analyticsAccept) analyticsAccept.hidden = true;
      if (analyticsToggle) { analyticsToggle.disabled = true; analyticsToggle.checked = Boolean(preferences?.analytics); }
      if (unavailableBanner) unavailableBanner.hidden = false;
      if (unavailableSettings) unavailableSettings.hidden = false;
    }
  }
  apiConfigReady.then(() => {
    syncAnalyticsControls();
    document.querySelectorAll('[data-lead-form]').forEach((form) => {
      const submit = form.querySelector('[type="submit"]');
      const status = form.querySelector('.form-status');
      if (submit) submit.disabled = !apiConfig.leadsEnabled;
      if (status && !apiConfig.leadsEnabled) status.textContent = 'Приём заявок через форму пока не подключён. Позвоните по номеру +7 (495) 220-55-16.';
      else if (status) status.textContent = '';
    });
    if (!preferences && apiConfig.analyticsEnabled && cookieBanner) {
      cookieBanner.hidden = false;
      document.body.classList.add('cookie-open');
    }
    if (preferences?.analytics && apiConfig.analyticsEnabled) startMetrika();
  });
  function persistConsent(analytics) {
    const allowAnalytics = Boolean(analytics && apiConfig.analyticsEnabled);
    const stopLoadedCounter = !analytics && metrikaStarted;
    preferences = { necessary: true, analytics: allowAnalytics, updatedAt: new Date().toISOString() };
    try { localStorage.setItem(consentKey, JSON.stringify(preferences)); } catch (_) {}
    cookieBanner?.setAttribute('hidden', '');
    cookieSettings?.setAttribute('hidden', '');
    cookieBackdrop?.setAttribute('hidden', '');
    document.body.classList.remove('cookie-open');
    if (preferences.analytics && apiConfig.analyticsEnabled) startMetrika();
    else if (metricsId) window[`disableYaCounter${metricsId}`] = true;
    if (stopLoadedCounter) window.location.reload();
  }
  function openCookieSettings() {
    if (cookieSettings) {
      const toggle = cookieSettings.querySelector('[name="analytics"]');
      if (toggle) toggle.checked = Boolean(preferences?.analytics);
      cookieSettings.hidden = false;
      cookieBackdrop.hidden = false;
      document.body.classList.add('cookie-open');
      cookieSettings.querySelector('button')?.focus();
    }
  }
  if (cookieSettingsRequested) openCookieSettings();
  if (preferences?.analytics) apiConfigReady.then(startMetrika);
  document.querySelector('#cookie-accept')?.addEventListener('click', () => persistConsent(true));
  document.querySelector('#cookie-reject')?.addEventListener('click', () => persistConsent(false));
  document.querySelector('#cookie-manage')?.addEventListener('click', openCookieSettings);
  document.querySelector('#cookie-save')?.addEventListener('click', () => persistConsent(Boolean(cookieSettings?.querySelector('[name="analytics"]')?.checked)));
  document.querySelector('#cookie-close')?.addEventListener('click', () => {
    cookieSettings.hidden = true; cookieBackdrop.hidden = true; document.body.classList.remove('cookie-open');
  });
  document.addEventListener('keydown', (event) => {
    if (!cookieSettings || cookieSettings.hidden) return;
    if (event.key === 'Escape') { document.querySelector('#cookie-close')?.click(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...cookieSettings.querySelectorAll('button:not([disabled]), input:not([disabled])')];
    const first = focusable[0]; const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  cookieBackdrop?.addEventListener('click', () => { cookieSettings.hidden = true; cookieBackdrop.hidden = true; document.body.classList.remove('cookie-open'); });
  document.querySelectorAll('[data-cookie-settings]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); openCookieSettings(); }));

  document.querySelectorAll('[data-phone]').forEach((link) => {
    link.addEventListener('click', () => reachGoal('click_phone', { placement: link.closest('footer') ? 'footer' : (link.closest('.mobile-action-bar') ? 'mobile_bar' : 'page') }));
  });
  document.querySelectorAll('[data-cta]').forEach((link) => {
    link.addEventListener('click', () => {
      reachGoal('click_cta', { label: link.dataset.cta || link.textContent.trim() });
    });
  });

  const menuButton = document.querySelector('.menu-toggle');
  const mobileNav = document.querySelector('#mobile-nav');
  if (menuButton && mobileNav) {
    menuButton.addEventListener('click', () => {
      const expanded = menuButton.getAttribute('aria-expanded') === 'true';
      menuButton.setAttribute('aria-expanded', String(!expanded));
      menuButton.setAttribute('aria-label', expanded ? 'Открыть меню' : 'Закрыть меню');
      mobileNav.hidden = expanded;
    });
    mobileNav.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.setAttribute('aria-label', 'Открыть меню');
      mobileNav.hidden = true;
    }));
  }

  const search = document.querySelector('#model-search');
  const leadForm = document.querySelector('[data-lead-form]');
  const modelField = leadForm?.querySelector('[name="model"]');
  const seriesField = leadForm?.querySelector('[name="series"]');
  function setLeadContext(model, series) {
    const context = document.querySelector('#lead-context');
    if (model) {
      if (modelField) modelField.value = model;
      if (seriesField) seriesField.value = series || (/^(ZR|ZP|ZB)/i.test(model) ? model.slice(0, 2).toUpperCase() : '');
      if (context) context.textContent = `Заявка по модели ${model}. Оставьте телефон, чтобы уточнить цену и наличие.`;
    } else if (series) {
      if (modelField) modelField.value = '';
      if (seriesField) seriesField.value = series;
      if (context) context.textContent = `Заявка по серии Copeland ${series}. Укажите модель, если она известна, и оставьте телефон.`;
    } else {
      if (modelField) modelField.value = '';
      if (seriesField) seriesField.value = '';
      if (context) context.textContent = 'Оставьте телефон — модель и фото можно добавить по желанию.';
    }
  }
  document.querySelectorAll('a[href="#selection"]').forEach((link) => link.addEventListener('click', () => {
    const specific = link.hasAttribute('data-model-request') || link.hasAttribute('data-series') || link.hasAttribute('data-search-request');
    if (!specific) setLeadContext('');
    const source = link.dataset.cta || (link.closest('.mobile-nav') ? 'mobile_nav' : 'link');
    reachGoal('open_lead_form', { source });
  }));
  const cards = [...document.querySelectorAll('.model-card')];
  const emptyResults = document.querySelector('#empty-results');
  function filterModels(value) {
    const normalized = value.trim().toLocaleLowerCase('ru');
    let visible = 0;
    cards.forEach((card) => {
      const match = !normalized || `${card.dataset.model} ${card.dataset.series}`.toLocaleLowerCase('ru').includes(normalized);
      card.hidden = !match;
      if (match) visible += 1;
    });
    if (emptyResults) emptyResults.hidden = visible > 0;
  }
  let lastSearchEvent = '';
  let searchEventTimer;
  if (search) search.addEventListener('input', () => {
    filterModels(search.value);
    const term = search.value.trim();
    window.clearTimeout(searchEventTimer);
    searchEventTimer = window.setTimeout(() => {
      if (term && term !== lastSearchEvent) { reachGoal('search_model', { query_length: Math.min(term.length, 60) }); lastSearchEvent = term; }
    }, 500);
  });
  document.querySelectorAll('[data-series-filter]').forEach((link) => link.addEventListener('click', () => {
    if (search) {
      search.value = link.dataset.seriesFilter;
      filterModels(search.value);
      reachGoal('select_series', { series: link.dataset.seriesFilter });
    }
  }));

  document.querySelectorAll('a[data-series]').forEach((link) => link.addEventListener('click', () => {
    setLeadContext('', link.dataset.series);
    reachGoal('select_series', { series: link.dataset.series });
  }));
  document.querySelectorAll('[data-model-request]').forEach((link) => link.addEventListener('click', () => {
    const model = link.dataset.modelRequest;
    setLeadContext(model);
    reachGoal('select_model', { model });
  }));
  document.querySelector('[data-search-request]')?.addEventListener('click', () => {
    const value = search?.value.trim() || '';
    const normalized = value.slice(0, 100);
    setLeadContext(normalized);
    if (normalized) reachGoal('select_model', { model: normalized });
    window.setTimeout(() => modelField?.focus({ preventScroll: true }), 450);
  });
  document.querySelectorAll('[data-select-focus]').forEach((link) => link.addEventListener('click', () => {
    window.setTimeout(() => document.querySelector('.selection-form [name="model"]')?.focus({ preventScroll: true }), 450);
  }));

  function setInlineError(id, message) {
    const element = document.getElementById(id);
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
  }

  const fileInput = document.querySelector('#selection-file');
  if (fileInput) {
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      const label = document.querySelector('#selection-file-name');
      if (label) label.textContent = file ? `${file.name} · ${formatBytes(file.size)}` : 'JPG, PNG, PDF, DOCX или XLSX до 1,5 МБ';
      setInlineError('file-error', '');
      if (file) reachGoal('upload_file', { extension: file.name.split('.').pop().toLowerCase(), size: file.size });
    });
  }

  document.querySelectorAll('[data-lead-form]').forEach((form) => {
    let started = false;
    const markStarted = () => {
      if (started) return;
      started = true;
      reachGoal('form_start', { form: 'lead' });
    };
    form.querySelector('[name="phone"]')?.addEventListener('input', () => setInlineError('phone-error', ''));
    form.querySelector('[name="consent"]')?.addEventListener('change', () => setInlineError('consent-error', ''));
    form.addEventListener('focusin', markStarted, { once: true });
    form.addEventListener('input', markStarted, { once: true });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const status = form.querySelector('.form-status');
      const submit = form.querySelector('[type="submit"]');
      await apiConfigReady;
      if (!apiConfig.leadsEnabled) {
        if (status) status.textContent = 'Приём заявок через форму пока не подключён. Позвоните по номеру +7 (495) 220-55-16.';
        return;
      }
      reachGoal('form_submit_attempt', { form: 'lead' });
      const reportError = (reason) => reachGoal('form_error', { form: 'lead', reason });
      if (status) { status.textContent = ''; status.classList.remove('is-success'); }
      setInlineError('phone-error', '');
      setInlineError('consent-error', '');
      setInlineError('file-error', '');

      const phoneValue = (form.querySelector('[name="phone"]')?.value || '').trim();
      const digits = phoneValue.replace(/\D/g, '');
      const consent = form.querySelector('[name="consent"]')?.checked;
      const trap = form.querySelector('[name="website"]')?.value;
      const file = form.querySelector('[name="attachment"]')?.files?.[0] || null;
      if (trap) return;
      if (digits.length < 10 || digits.length > 15) {
        setInlineError('phone-error', 'Укажите номер из 10–15 цифр.');
        reportError('invalid_phone');
        form.querySelector('[name="phone"]')?.focus();
        return;
      }
      if (!consent) {
        setInlineError('consent-error', 'Чтобы отправить запрос, подтвердите согласие.');
        reportError('consent_required');
        form.querySelector('[name="consent"]')?.focus();
        return;
      }
      if (file && file.size > 1.5 * 1024 * 1024) {
        setInlineError('file-error', 'Файл больше 1,5 МБ. Выберите файл меньшего размера.');
        reportError('file_too_large');
        return;
      }
      if (file && !isAllowedFile(file)) {
        setInlineError('file-error', 'Формат не поддерживается. Выберите JPG, PNG, WebP, PDF, DOCX или XLSX.');
        reportError('invalid_file_type');
        return;
      }

      const payload = {};
      new FormData(form).forEach((value, key) => {
        if (key !== 'attachment' && key !== 'consent' && key !== 'website') payload[key] = String(value).trim();
      });
      payload.consent = Boolean(consent);
      payload.website = form.querySelector('[name="website"]')?.value || '';
      payload.utm = { ...storedUtm };
      payload.page = `${window.location.origin}${window.location.pathname}`;
      payload.formType = 'lead';

      if (submit) { submit.disabled = true; submit.dataset.originalText = submit.textContent; submit.textContent = 'Отправляем…'; }
      try {
        if (file) payload.attachment = await fileToPayload(file);
        const response = await fetch(apiUrl('lead'), {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => ({}));
        if (result.code === 'spam') return;
        if (!response.ok || result.ok !== true) {
          const error = new Error(result.message || (apiConfig.leadsEnabled ? 'Не удалось отправить запрос. Позвоните нам или попробуйте ещё раз.' : 'Приём заявок на этой странице пока не подключён. Позвоните нам по номеру +7 (495) 220-55-16.'));
          error.code = result.code || 'server_rejected';
          throw error;
        }
        if (status) { status.textContent = 'Спасибо! Ваша заявка отправлена. Мы свяжемся с вами.'; status.classList.add('is-success'); }
        reachGoal('form_success', { form: payload.formType });
        form.reset();
        setLeadContext('');
        const label = document.querySelector('#selection-file-name');
        if (label) label.textContent = 'JPG, PNG, PDF, DOCX или XLSX до 1,5 МБ';
      } catch (error) {
        const networkFailure = error instanceof TypeError;
        reportError(error.code || (networkFailure ? 'network_error' : 'server_error'));
        if (status) status.textContent = networkFailure
          ? 'Не удалось отправить заявку. Попробуйте ещё раз или свяжитесь с нами по телефону +7 (495) 220-55-16.'
          : (error.message || 'Не удалось отправить заявку. Попробуйте ещё раз или свяжитесь с нами по телефону +7 (495) 220-55-16.');
      } finally {
        if (submit) { submit.disabled = false; submit.textContent = submit.dataset.originalText || 'Отправить'; }
      }
    });
  });

  const year = document.querySelector('#current-year');
  if (year) year.textContent = String(new Date().getFullYear());
  const phoneInput = document.querySelector('[data-lead-form] [name="phone"]');
  phoneInput?.addEventListener('input', () => {
    const raw = phoneInput.value;
    const digits = raw.replace(/\D/g, '');
    if (!digits || (!/^[78]/.test(digits) && raw.trim().startsWith('+'))) return;
    let local = digits;
    if (local[0] === '8' || local[0] === '7') local = local.slice(1);
    local = local.slice(0, 10);
    let formatted = '+7';
    if (local.length) formatted += ` (${local.slice(0, 3)}`;
    if (local.length >= 3) formatted += ')';
    if (local.length > 3) formatted += ` ${local.slice(3, 6)}`;
    if (local.length > 6) formatted += `-${local.slice(6, 8)}`;
    if (local.length > 8) formatted += `-${local.slice(8, 10)}`;
    phoneInput.value = formatted;
  });
  function formatBytes(bytes) { return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} КБ` : `${(bytes / 1024 / 1024).toFixed(1)} МБ`; }
  function isAllowedFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    return ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'doc', 'docx', 'xls', 'xlsx'].includes(ext);
  }
  function fileToPayload(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, type: file.type || 'application/octet-stream', base64: String(reader.result).split(',')[1] || '' });
      reader.onerror = () => reject(new Error('Не удалось прочитать файл. Попробуйте выбрать его ещё раз.'));
      reader.readAsDataURL(file);
    });
  }
})();
