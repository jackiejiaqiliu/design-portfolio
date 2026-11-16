/* Microsoft Clarity only. One controller survives same-document page transitions. */
(() => {
  'use strict';
  const trackingHost = ['jiaqiliu.design', 'www.jiaqiliu.design'].includes(location.hostname);
  const localNotice = ['localhost', '127.0.0.1'].includes(location.hostname) && /^\/privacy\/(?:index\.html)?$/.test(location.pathname);
  if (window.portfolioClarity || (!trackingHost && !localNotice)) return;
  const PROJECT_ID = 'zef7rv22v0';
  const consentKey = 'portfolio-clarity-consent-v1';
  const countryKey = 'portfolio-clarity-country-v1';
  const lifetime = 180 * 24 * 60 * 60 * 1000;
  const assetRoot = new URL('../', document.currentScript.src);
  // Microsoft's documented consent regions. Review this policy as laws change.
  const consentRegions = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH'.split(' '));
  const countryCodes = new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' '));
  const privacySignal = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';
  let choice = read('localStorage', consentKey, lifetime)?.value;
  if (!['granted', 'denied'].includes(choice)) choice = null;
  let started = false, paused = false, panel, policy;
  let requiresConsent = true;

  // This root survives body replacement and masks content before the remote tag runs.
  document.documentElement.setAttribute('data-clarity-mask', 'true');

  function read(storageName, key, maxAge) {
    try {
      const value = JSON.parse(window[storageName].getItem(key));
      const age = Date.now() - value?.time;
      return Number.isFinite(age) && age >= 0 && age < maxAge ? value : null;
    } catch { return null; }
  }

  function isNotice() { return /^\/privacy\/(?:index\.html)?$/.test(location.pathname); }

  async function determinePolicy() {
    if (!trackingHost || privacySignal || isNotice()) return;
    const cached = read('sessionStorage', countryKey, 15 * 60 * 1000);
    let country = countryCodes.has(cached?.country) ? cached.country : null;
    if (!country) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      try {
        // Plain-text endpoint returns only an ISO country code, not coordinates or an IP.
        const response = await fetch('https://get.geojs.io/v1/ip/country', {
          credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal
        });
        if (response.ok) {
          const result = (await response.text()).trim().toUpperCase();
          if (countryCodes.has(result)) country = result;
        }
        if (country) {
          try { sessionStorage.setItem(countryKey, JSON.stringify({ country, time: Date.now() })); } catch { /* No cache required. */ }
        }
      } catch { /* Unknown location always requires explicit consent. */ }
      finally { clearTimeout(timer); }
    }
    requiresConsent = !country || consentRegions.has(country);
  }

  function start() {
    if (!trackingHost || started || privacySignal || choice === 'denied' || isNotice() || (requiresConsent && choice !== 'granted')) return;
    started = true;
    // Official Clarity queue; no custom visitor IDs or duplicate manual page-view events.
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    window.clarity('consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' });
    if (!document.querySelector('script[src="https://www.clarity.ms/tag/' + PROJECT_ID + '"]')) {
      const script = document.createElement('script');
      script.id = 'portfolio-clarity-tag'; script.type = 'text/javascript'; script.async = true;
      script.src = 'https://www.clarity.ms/tag/' + PROJECT_ID;
      const first = document.getElementsByTagName('script')[0];
      if (first) first.parentNode.insertBefore(script, first);
      else document.head.append(script);
    }
  }

  function clearCookies() {
    for (const name of ['_clck', '_clsk']) {
      for (const domain of ['', location.hostname, '.' + location.hostname, '.jiaqiliu.design']) {
        document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax' + (domain ? '; Domain=' + domain : '');
      }
    }
  }

  function choose(value) {
    choice = value;
    try { localStorage.setItem(consentKey, JSON.stringify({ value, time: Date.now() })); } catch { /* In-memory decision still works. */ }
    panel.hidden = !isNotice();
    updateSelection();
    if (value === 'denied') {
      if (started) window.clarity('consentv2', { analytics_Storage: 'denied', ad_Storage: 'denied' });
      clearCookies();
      // Denied consent alone can leave Clarity's cookieless mode active: unload it too.
      if (started) location.reload();
    } else start();
    const status = panel.querySelector('.clarity-consent-status');
    status.textContent = privacySignal ? 'Recording is off in your browser.'
      : choice === 'granted' ? 'Allowed.' : 'Clarity is off.';
  }

  function updateSelection() {
    panel.querySelectorAll('[data-clarity-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.clarityChoice === choice));
    });
  }

  function mountPanel() {
    if (!panel) {
      const stylesheet = document.createElement('link'); stylesheet.rel = 'stylesheet';
      stylesheet.href = new URL('css/clarity.css', assetRoot).href; document.head.append(stylesheet);
      panel = document.createElement('section'); panel.id = 'clarity-consent';
      panel.setAttribute('aria-label', 'Microsoft Clarity consent');
      panel.innerHTML = `<p>Help improve this portfolio?</p>
        <p class="clarity-consent-status" aria-live="polite">Microsoft Clarity uses analytics and session replay to help me understand how visitors use this site. <a href="${new URL('privacy/', location.origin).href}">Privacy notice</a>.</p>
        <div><button type="button" data-clarity-choice="denied">Reject</button><button type="button" data-clarity-choice="granted">Accept</button></div>`;
      panel.querySelectorAll('[data-clarity-choice]').forEach(button => {
        button.addEventListener('click', () => choose(button.dataset.clarityChoice));
        if (privacySignal && button.dataset.clarityChoice === 'granted') button.disabled = true;
      });
    }
    const target = isNotice() ? document.querySelector('#clarity-preferences') : document.body;
    if (target) target.append(panel);
    panel.className = isNotice() ? 'clarity-consent-inline' : '';
    panel.querySelector('p').textContent = isNotice()
      ? 'Do you consent to analytics and session replay?' : 'Help improve this portfolio?';
    updateSelection();
    panel.hidden = !isNotice() && (!requiresConsent || !!choice || privacySignal);
    if (isNotice()) panel.querySelector('.clarity-consent-status').textContent = privacySignal
      ? 'Recording is off in your browser.' : 'Update your choice.';
  }

  function disclosureLink() {
    if (document.querySelector('a[data-clarity-notice]') || isNotice()) return;
    const link = document.createElement('a'); link.href = '/privacy/';
    link.setAttribute('data-clarity-notice', ''); link.textContent = 'Privacy notice';
    link.style.cssText = 'font:inherit;font-size:12px;text-decoration:underline;margin-left:12px;';
    const copyright = document.querySelector('.footer-copyright');
    if (copyright) copyright.append(link);
    else {
      const scene = document.querySelector('.carousel-scene:last-child');
      if (scene) {
        link.style.cssText = 'position:absolute;bottom:20px;left:var(--site-header-side,20px);font-size:12px;color:#dad5cb;z-index:11;';
        scene.append(link);
      }
    }
  }

  async function ready() {
    if (!policy) policy = determinePolicy();
    await policy;
    disclosureLink();
    if (isNotice() || (requiresConsent && !choice && !privacySignal)) mountPanel();
    // Keep a currently visible prompt attached when the page-transition system replaces body.
    else if (panel) { document.body.append(panel); panel.hidden = true; }
    start();
    if (paused && started && !isNotice() && choice !== 'denied' && !privacySignal) {
      window.clarity('resume');
      paused = false;
    }
  }
  // Pause before the history/DOM change, so the privacy page is not captured.
  document.addEventListener('portfolio:before-enter', event => {
    if (started && !paused && /^\/privacy\/(?:index\.html)?$/.test(event.detail?.pathname)) {
      window.clarity('pause');
      paused = true;
    }
  });
  window.portfolioClarity = Object.freeze({ projectId: PROJECT_ID });
  document.addEventListener('portfolio:page-ready', ready);
  window.addEventListener('pageshow', event => { if (event.persisted) ready(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();
})();
