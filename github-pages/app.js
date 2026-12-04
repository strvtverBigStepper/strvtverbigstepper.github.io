(() => {
  const config = window.LANDING_CONFIG || {};
  const metricsId = String(config.metrikaId || '').trim();
  const analyticsEnabled = false;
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
  if (window.location.search) {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.search = '';
    window.history.replaceState(window.history.state, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  }

  const consentKey = 'ct_cookie_consent_v1';
  let preferences = null;
  try { preferences = JSON.parse(localStorage.getItem(consentKey) || 'null'); } catch (_) {}
  let metrikaStarted = false;

  function restoreCampaignUrlForAnalytics() {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.search = '';
    for (const key of utmKeys) if (storedUtm[key]) cleanUrl.searchParams.set(key, storedUtm[key]);
    if (yclid) cleanUrl.searchParams.set('yclid', yclid);
    window.history.replaceState(window.history.state, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  }

  function startMetrika() {
    if (!analyticsEnabled || metrikaStarted || !preferences?.analytics || !metricsId || !/^\d+$/.test(metricsId)) return;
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
    if (analyticsEnabled && preferences?.analytics && typeof window.ym === 'function' && metricsId) {
      window.ym(Number(metricsId), 'reachGoal', name, params || {});
    }
  }

  const cookieBanner = document.querySelector('#cookie-banner');
  const cookieSettings = document.querySelector('#cookie-settings');
  const cookieBackdrop = document.querySelector('#cookie-backdrop');
  const analyticsAccept = document.querySelector('#cookie-accept');
  const analyticsToggle = cookieSettings?.querySelector('[name="analytics"]');

  function syncAnalyticsControls() {
    const unavailableBanner = document.querySelector('#analytics-unavailable-banner');
    const unavailableSettings = document.querySelector('#analytics-unavailable-settings');
    if (analyticsEnabled) {
      if (analyticsAccept) analyticsAccept.hidden = false;
      if (analyticsToggle) analyticsToggle.disabled = false;
      if (unavailableBanner) unavailableBanner.hidden = true;
      if (unavailableSettings) unavailableSettings.hidden = true;
    } else {
      if (analyticsAccept) analyticsAccept.hidden = true;
      if (analyticsToggle) { analyticsToggle.disabled = true; analyticsToggle.checked = false; }
      if (unavailableBanner) unavailableBanner.hidden = false;
      if (unavailableSettings) unavailableSettings.hidden = false;
    }
  }
  syncAnalyticsControls();
  if (!preferences && analyticsEnabled && cookieBanner) {
    cookieBanner.hidden = false;
    document.body.classList.add('cookie-open');
  }
  if (preferences?.analytics) startMetrika();

  function persistConsent(analytics) {
    const allowAnalytics = Boolean(analytics && analyticsEnabled);
    const stopLoadedCounter = !analytics && metrikaStarted;
    preferences = { necessary: true, analytics: allowAnalytics, updatedAt: new Date().toISOString() };
    try { localStorage.setItem(consentKey, JSON.stringify(preferences)); } catch (_) {}
    cookieBanner?.setAttribute('hidden', '');
    cookieSettings?.setAttribute('hidden', '');
    cookieBackdrop?.setAttribute('hidden', '');
    document.body.classList.remove('cookie-open');
    if (preferences.analytics && analyticsEnabled) startMetrika();
    else if (metricsId) window[`disableYaCounter${metricsId}`] = true;
    if (stopLoadedCounter) window.location.reload();
  }

  function openCookieSettings() {
    if (cookieSettings) {
      const toggle = cookieSettings.querySelector('[name="analytics"]');
      if (toggle) toggle.checked = Boolean(preferences?.analytics && analyticsEnabled);
      cookieSettings.hidden = false;
      cookieBackdrop.hidden = false;
      document.body.classList.add('cookie-open');
      cookieSettings.querySelector('button')?.focus();
    }
  }

  if (cookieSettingsRequested) openCookieSettings();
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
  document.querySelectorAll('[data-cookie-settings]').forEach((link) => link.addEventListener('click', (event) => {
    event.preventDefault(); openCookieSettings();
  }));

  document.querySelectorAll('[data-phone]').forEach((link) => {
    link.addEventListener('click', () => reachGoal('click_phone', {
      placement: link.closest('footer') ? 'footer' : (link.closest('.mobile-action-bar') ? 'mobile_bar' : 'page')
    }));
  });
  document.querySelectorAll('[data-cta]').forEach((link) => {
    link.addEventListener('click', () => reachGoal('click_cta', { label: link.dataset.cta || link.textContent.trim() }));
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
      if (term && term !== lastSearchEvent) {
        reachGoal('search_model', { query_length: Math.min(term.length, 60) });
        lastSearchEvent = term;
      }
    }, 500);
  });
  document.querySelectorAll('[data-series-filter]').forEach((link) => link.addEventListener('click', () => {
    if (search) {
      search.value = link.dataset.seriesFilter;
      filterModels(search.value);
      reachGoal('select_series', { series: link.dataset.seriesFilter });
    }
  }));
  document.querySelectorAll('a[href="#selection"]').forEach((link) => link.addEventListener('click', () => {
    reachGoal('open_official_contact', { source: link.dataset.cta || link.textContent.trim() });
  }));
  document.querySelectorAll('a[href="https://compressortrade.ru/contacts.html"]').forEach((link) => link.addEventListener('click', () => {
    const destination = new URL('https://compressortrade.ru/contacts.html');
    for (const key of utmKeys) if (storedUtm[key]) destination.searchParams.set(key, storedUtm[key]);
    if (yclid) destination.searchParams.set('yclid', yclid);
    link.href = destination.toString();
  }));

  const year = document.querySelector('#current-year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
