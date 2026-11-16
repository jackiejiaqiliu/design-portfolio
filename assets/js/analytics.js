/* One analytics/consent controller for direct loads and portfolio page transitions. */
(() => {
  'use strict';
  if (window.portfolioAnalytics) return;

  const MEASUREMENT_ID = 'G-W0VEH361EK';
  // Public Web Analytics site token supplied from Cloudflare's manual setup.
  const CLOUDFLARE_SITE_TOKEN = '1cf37d11998b47378799934e824d6a5c';
  const production = ['jiaqiliu.design', 'www.jiaqiliu.design'].includes(location.hostname);
  if (!production) return; // Includes jiaqiliu.com, GitHub previews and localhost.
  const storageKey = 'portfolio-analytics-consent-v1';
  const consentLifetime = 180 * 24 * 60 * 60 * 1000;
  const assetRoot = new URL('../', document.currentScript.src);
  let consent = readConsent();
  let initialized = false;
  let lastPage = '';
  const externalReferrer = safeURL(document.referrer);
  let previousPage = externalReferrer && new URL(externalReferrer).origin !== location.origin
    ? new URL(externalReferrer).origin + '/' : externalReferrer;
  let controls;

  // Basic consent mode: no Google script or cookieless pings before opt-in.
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  gtag('consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  });

  function safeURL(value) {
    try {
      const url = new URL(value);
      return /^https?:$/.test(url.protocol) ? url.origin + url.pathname : '';
    } catch { return ''; }
  }

  function pageURL() {
    const url = new URL(location.href);
    // Keep campaign attribution, but never forward arbitrary queries or fragments.
    const allowed = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term'];
    const query = new URLSearchParams();
    for (const key of allowed) {
      const value = url.searchParams.get(key);
      if (value && !value.includes('@')) query.set(key, value.slice(0, 100));
    }
    return url.origin + url.pathname + (query.size ? '?' + query : '');
  }

  function readConsent() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return saved && ['granted', 'denied'].includes(saved.value) &&
        Date.now() - saved.time < consentLifetime ? saved.value : null;
    } catch { return null; }
  }

  function allowed() { return production && consent === 'granted'; }

  function start() {
    if (!allowed() || initialized) return;
    initialized = true;
    window['ga-disable-' + MEASUREMENT_ID] = false;
    gtag('consent', 'update', { analytics_storage: 'granted' });
    gtag('js', new Date());
    gtag('config', MEASUREMENT_ID, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: pageURL(), page_referrer: previousPage
    });
    if (!document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
      const script = document.createElement('script');
      script.id = 'portfolio-google-tag';
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
      document.head.append(script);
    }
    // Use the official module beacon once. Its built-in SPA tracking owns Cloudflare views.
    if (!document.querySelector('script[src*="cloudflareinsights.com/beacon"]')) {
      const script = document.createElement('script');
      script.id = 'portfolio-cloudflare-beacon';
      script.type = 'module';
      script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
      script.setAttribute('data-cf-beacon', JSON.stringify({ token: CLOUDFLARE_SITE_TOKEN }));
      document.head.append(script);
    }
  }

  function trackPage() {
    if (!allowed()) return;
    start();
    const page = safeURL(location.href);
    // Hash anchors, prefetches and repeated ready events are not new page views.
    if (page === lastPage) return;
    const title = document.querySelector('.project1 > h2, .category-intro > h2')?.textContent.trim() || document.title;
    gtag('set', { page_location: pageURL(), page_title: title, page_referrer: previousPage });
    gtag('event', 'page_view', {
      send_to: MEASUREMENT_ID, page_location: pageURL(),
      page_title: title, page_referrer: previousPage
    });
    if (document.querySelector('.project-wrapper')) {
      const category = document.querySelector('.project-back-link')?.getAttribute('href') || '';
      const categoryPath = category ? new URL(category, location.href).pathname : '';
      track('project_open', { project_path: location.pathname, category_path: categoryPath });
    }
    previousPage = page;
    lastPage = page;
  }

  function track(name, parameters) {
    if (allowed() && initialized) gtag('event', name, { send_to: MEASUREMENT_ID, ...parameters });
  }

  function clearAnalyticsCookies() {
    for (const part of document.cookie.split(';')) {
      const name = part.split('=')[0].trim();
      if (!/^_ga(?:_|$)|^_gid$|^_gat(?:_|$)/.test(name)) continue;
      for (const domain of ['', location.hostname, '.' + location.hostname, '.jiaqiliu.design']) {
        document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax' + (domain ? '; Domain=' + domain : '');
      }
    }
  }

  function choose(value) {
    const revoke = initialized && value === 'denied';
    consent = value;
    try { localStorage.setItem(storageKey, JSON.stringify({ value, time: Date.now() })); } catch { /* Session choice still works. */ }
    controls.querySelector('.analytics-panel').hidden = true;
    controls.querySelector('.analytics-settings').focus({ preventScroll: true });
    if (value === 'granted') trackPage();
    else {
      window['ga-disable-' + MEASUREMENT_ID] = true;
      if (initialized) gtag('consent', 'update', { analytics_storage: 'denied' });
      clearAnalyticsCookies();
      // Reload to unload both providers' existing event/history listeners after withdrawal.
      if (revoke) location.reload();
    }
  }

  function mountControls() {
    if (!controls) {
      const stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet'; stylesheet.href = new URL('css/analytics.css', assetRoot).href;
      document.head.append(stylesheet);
      controls = document.createElement('aside');
      controls.id = 'portfolio-analytics-controls';
      controls.setAttribute('aria-label', 'Analytics preferences');
      controls.innerHTML = `
        <button type="button" class="analytics-settings" aria-controls="portfolio-analytics-panel" aria-expanded="false">Privacy</button>
        <section class="analytics-panel" id="portfolio-analytics-panel" aria-labelledby="portfolio-analytics-title" hidden>
          <h2 id="portfolio-analytics-title">Optional analytics</h2>
          <p>With your permission, I use Google Analytics (cookies) and Cloudflare Web Analytics (no cookies) to understand popular pages, referring websites, approximate location, device types and page performance. This setup does not use advertising or collect visitor contact details.</p>
          <p>Both tools stay off until you allow analytics. Your choice is saved on this device for 180 days. You can change it here at any time; withdrawing consent reloads the page to stop both tools.</p>
          <p><a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google privacy</a> · <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">Cloudflare privacy</a></p>
          <div class="analytics-actions"><button type="button" data-consent="denied">Decline</button><button type="button" data-consent="granted">Allow analytics</button></div>
        </section>`;
      const button = controls.querySelector('.analytics-settings');
      const panel = controls.querySelector('.analytics-panel');
      button.addEventListener('click', () => {
        panel.hidden = !panel.hidden;
        button.setAttribute('aria-expanded', String(!panel.hidden));
      });
      controls.querySelectorAll('[data-consent]').forEach(button => button.addEventListener('click', () => {
        choose(button.dataset.consent);
        controls.querySelector('.analytics-settings').setAttribute('aria-expanded', 'false');
      }));
      controls.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          panel.hidden = true; button.setAttribute('aria-expanded', 'false'); button.focus();
        }
      });
      if (consent === null) { panel.hidden = false; button.setAttribute('aria-expanded', 'true'); }
    }
    document.body.append(controls);
  }

  function ready() { mountControls(); trackPage(); }
  document.addEventListener('portfolio:page-ready', ready);
  // bfcache restores are real revisits; hash-only and dot navigation are not.
  window.addEventListener('pageshow', event => { if (event.persisted) { lastPage = ''; ready(); } });
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element) || event.button !== 0 || !allowed()) return;
    const link = event.target.closest('a[href]');
    if (!link || link.closest('#portfolio-analytics-controls,.page-transition-snapshot')) return;
    const url = new URL(link.href, location.href);
    if (['mailto:', 'tel:'].includes(url.protocol)) {
      track('contact_click', { contact_method: url.protocol === 'mailto:' ? 'email' : 'phone' });
    } else if (link.matches('.project-card') && url.origin === location.origin) {
      track('project_click', { project_path: url.pathname });
    } else if (link.matches('.live-site-button') && /^https?:$/.test(url.protocol)) {
      track('live_site_click', { project_path: location.pathname, destination_domain: url.hostname });
    }
    // Outbound click and file_download are owned by Enhanced Measurement only.
  }, true);

  window.portfolioAnalytics = Object.freeze({ measurementId: MEASUREMENT_ID });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();
})();
