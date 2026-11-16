const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'assets/js/analytics.js'), 'utf8');

class Element extends EventTarget {
  constructor(name = 'div') { super(); this.name = name; this.attributes = {}; this.children = []; this.dataset = {}; this.style = {}; this.hidden = false; }
  setAttribute(k, v) { this.attributes[k] = v; }
  getAttribute(k) { return this.attributes[k] ?? null; }
  append(node) {
    if (node.parentNode) node.parentNode.children = node.parentNode.children.filter(n => n !== node);
    this.children.push(node); node.parentNode = this;
  }
  insertBefore(node) { this.append(node); }
  set innerHTML(value) {
    this.html = value;
    this.heading = new Element('p');
    this.status = new Element('p');
    this.buttons = ['denied', 'granted'].map(value => { const b = new Element('button'); b.dataset.clarityChoice = value; return b; });
  }
  querySelector(s) { return s === '.clarity-consent-status' ? this.status : s === 'p' ? this.heading : null; }
  querySelectorAll(s) { return s === '[data-clarity-choice]' ? this.buttons : []; }
}
const flush = () => new Promise(resolve => setImmediate(resolve));

async function fixture({ host = 'jiaqiliu.design', country = 'US', choice, oldChoice, expired, gpc = false, dnt, url = '/', fail = false, cache, storageBlocked = false } = {}) {
  const window = new EventTarget(), document = new EventTarget();
  const local = new Map(), session = new Map(), fetches = [], cookieWrites = [], order = [];
  if (choice) local.set('portfolio-clarity-consent-v1', JSON.stringify({ value: choice, time: expired ? 0 : Date.now() }));
  if (oldChoice) local.set('portfolio-analytics-consent-v1', JSON.stringify({ value: oldChoice, time: Date.now() }));
  if (cache) session.set('portfolio-clarity-country-v1', JSON.stringify({ country: cache, time: Date.now() }));
  const storage = map => ({ getItem: k => { if (storageBlocked) throw Error('blocked'); return map.get(k) || null; }, setItem: (k, v) => { if (storageBlocked) throw Error('blocked'); map.set(k, v); } });
  const localStorage = storage(local), sessionStorage = storage(session);
  Object.assign(window, { localStorage, sessionStorage });
  const location = new URL('https://' + host + url); let reloaded = false; location.reload = () => { reloaded = true; };
  document.documentElement = new Element('html');
  document.documentElement.setAttribute = (k, v) => { document.documentElement.attributes[k] = v; order.push('mask'); };
  document.head = new Element('head'); document.body = new Element('body');
  const append = document.head.append.bind(document.head);
  document.head.append = node => { if (node.src) order.push('script'); append(node); };
  const entry = new Element('script'); entry.src = 'https://' + host + '/assets/js/page-transitions.js'; document.head.append(entry); order.length = 0;
  document.currentScript = { src: 'https://' + host + '/assets/js/analytics.js' }; document.readyState = 'complete';
  document.createElement = name => new Element(name);
  document.getElementsByTagName = name => name === 'script' ? document.head.children.filter(n => n.name === 'script') : [];
  const copyright = new Element('span'), preferences = new Element('div');
  document.querySelector = selector => {
    if (selector.startsWith('script[src=')) return document.head.children.find(n => n.src === 'https://www.clarity.ms/tag/zef7rv22v0');
    if (selector === '.footer-copyright') return copyright;
    if (selector === '#clarity-preferences') return preferences;
    if (selector === 'a[data-clarity-notice]') return copyright.children.find(n => 'data-clarity-notice' in n.attributes);
    return null;
  };
  Object.defineProperty(document, 'cookie', { get: () => '', set: v => cookieWrites.push(v) });
  const fetch = async (url, options) => { fetches.push({ url, options }); if (fail) throw Error('lookup failed'); return { ok: true, text: async () => country }; };
  const context = vm.createContext({ window, document, location, navigator: { globalPrivacyControl: gpc, doNotTrack: dnt },
    localStorage, sessionStorage, URL, fetch, AbortController, setTimeout, clearTimeout, Date, console });
  vm.runInContext(source, context); await flush();
  const panel = () => [...document.body.children, ...preferences.children].find(n => n.id === 'clarity-consent');
  const choose = async value => { panel().buttons.find(b => b.dataset.clarityChoice === value).dispatchEvent(new Event('click')); await flush(); };
  const ready = async pathname => { if (pathname) location.pathname = pathname; document.dispatchEvent(new Event('portfolio:page-ready')); await flush(); };
  const tags = () => document.head.children.filter(n => n.src?.startsWith('https://www.clarity.ms/tag/'));
  const calls = () => Array.from(window.clarity?.q || [], a => Array.from(a));
  return { window, document, context, location, local, session, fetches, cookieWrites, order, copyright, panel, choose, ready, tags, calls, reloaded: () => reloaded };
}

test('all portfolio entry points share one controller; obsolete trackers/UI are removed', () => {
  const pages = fs.readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory() && e.name !== 'privacy')
    .map(e => path.join(root, e.name, 'index.html')).filter(p => fs.existsSync(p));
  pages.push(path.join(root, 'index.html')); assert.equal(pages.length, 30);
  for (const p of pages) assert.equal((fs.readFileSync(p, 'utf8').match(/src="[^"]*page-transitions\.js"/g) || []).length, 1, p);
  assert(!/gtag|dataLayer|googletagmanager|cloudflareinsights|data-cf-beacon|portfolio-analytics-controls|analytics-settings/.test(source));
  assert(!fs.existsSync(path.join(root, 'assets/css/analytics.css')));
  assert(!fs.existsSync(path.join(root, 'tests/analytics.test.cjs')));
  assert(!fs.existsSync(path.join(root, 'docs/analytics.md')));
});

test('permitted country auto-loads one official asynchronous tag, with masking first and ads denied', async () => {
  const f = await fixture(); assert.equal(f.tags().length, 1); assert.equal(f.tags()[0].async, true); assert.equal(f.panel(), undefined);
  assert.equal(f.document.documentElement.attributes['data-clarity-mask'], 'true'); assert.deepEqual(f.order.slice(0, 2), ['mask', 'script']);
  assert.equal(f.calls()[0][0], 'consentv2'); assert.equal(f.calls()[0][1].analytics_Storage, 'granted'); assert.equal(f.calls()[0][1].ad_Storage, 'denied');
  assert.equal(f.fetches[0].url, 'https://get.geojs.io/v1/ip/country'); assert.equal(f.fetches[0].options.credentials, 'omit');
  assert.equal(f.fetches[0].options.referrerPolicy, 'no-referrer');
});

test('EEA, UK, Swiss and unknown countries never load Clarity before acceptance', async () => {
  for (const country of ['DE', 'IT', 'NO', 'GB', 'CH', 'ZZ', '']) {
    const f = await fixture({ country }); assert.equal(f.tags().length, 0, country); assert.equal(f.window.clarity, undefined);
    assert.equal(f.panel().hidden, false); await f.choose('granted'); assert.equal(f.tags().length, 1);
    assert.equal(JSON.parse(f.local.get('portfolio-clarity-consent-v1')).value, 'granted');
  }
  const fail = await fixture({ fail: true }); assert.equal(fail.tags().length, 0); assert.equal(fail.panel().hidden, false);
});

test('decline persists, hides the prompt, and keeps tracking off on later routes', async () => {
  const f = await fixture({ country: 'FR' }); await f.choose('denied'); await f.ready('/aucta/');
  assert.equal(f.tags().length, 0); assert.equal(f.panel().hidden, true);
  const saved = await fixture({ choice: 'denied' }); assert.equal(saved.fetches.length, 1); assert.equal(saved.tags().length, 0); assert.equal(saved.panel(), undefined);
});

test('only Clarity-specific, unexpired choices authorize recording', async () => {
  const saved = await fixture({ choice: 'granted' }); assert.equal(saved.tags().length, 1); assert.equal(saved.fetches.length, 1);
  for (const options of [{ oldChoice: 'granted' }, { choice: 'granted', expired: true }]) {
    const f = await fixture({ ...options, country: 'DE' }); assert.equal(f.tags().length, 0); assert.equal(f.panel().hidden, false);
  }
});

test('navigation and repeated ready/initialization preserve a single tag, with no manual page views', async () => {
  const f = await fixture(); f.document.body = new Element('body'); await f.ready('/ux/'); await f.ready('/aucta/'); await f.ready('/ux/');
  vm.runInContext(source, f.context); await flush();
  assert.equal(f.tags().length, 1); assert.equal(f.fetches.length, 1); assert.equal(f.calls().length, 1);
  assert.equal(f.document.documentElement.attributes['data-clarity-mask'], 'true');
  const pending = await fixture({ country: 'IT' }); pending.document.body = new Element('body'); await pending.ready('/aucta/'); assert.equal(pending.panel().hidden, false);
});

test('privacy signals block both Clarity and the lookup; .com/previews remain untouched', async () => {
  for (const privacy of [{ gpc: true }, { dnt: '1' }]) {
    const f = await fixture({ ...privacy, choice: 'granted' }); assert.equal(f.tags().length, 0); assert.equal(f.fetches.length, 0);
  }
  for (const host of ['jiaqiliu.com', 'www.jiaqiliu.com', 'localhost', 'jackiejiaqiliu.github.io']) {
    const f = await fixture({ host }); assert.equal(f.tags().length, 0); assert.equal(f.fetches.length, 0); assert.equal(f.window.portfolioClarity, undefined);
  }
  assert.equal((await fixture({ host: 'www.jiaqiliu.design' })).tags().length, 1);
});

test('privacy notice is unrecorded and offers consent withdrawal without a floating button', async () => {
  const f = await fixture({ url: '/privacy/', choice: 'granted' }); assert.equal(f.tags().length, 0); assert.equal(f.fetches.length, 0);
  assert.equal(f.panel().className, 'clarity-consent-inline'); await f.choose('denied'); assert.equal(f.tags().length, 0);
  assert(f.cookieWrites.some(v => v.startsWith('_clck='))); assert(f.cookieWrites.some(v => v.startsWith('_clsk=')));
  const running = await fixture(); await running.ready('/privacy/'); await running.choose('denied'); assert(running.reloaded());
  assert.equal(running.calls().at(-1)[1].analytics_Storage, 'denied');
});

test('country cache stores only the code; blocked storage still requires/accepts consent safely', async () => {
  const cached = await fixture({ cache: 'DE' }); assert.equal(cached.fetches.length, 0); assert.equal(cached.tags().length, 0);
  const fresh = await fixture(); assert.deepEqual(Object.keys(JSON.parse(fresh.session.get('portfolio-clarity-country-v1'))).sort(), ['country', 'time']);
  const blocked = await fixture({ country: 'GB', storageBlocked: true }); assert.equal(blocked.tags().length, 0);
  await blocked.choose('granted'); assert.equal(blocked.tags().length, 1);
});

 test('notice links appear in every region, including saved choices and transitions', async () => {
  const us = await fixture(); assert.equal(us.copyright.children.length, 1);
  await us.ready('/aucta/'); assert.equal(us.copyright.children.length, 1);
  for (const choice of [undefined, 'granted', 'denied']) {
    const eu = await fixture({ country: 'DE', choice });
    assert.equal(eu.copyright.children.length, 1);
    await eu.ready('/aucta/'); assert.equal(eu.copyright.children.length, 1);
  }
  const unknown = await fixture({ fail: true }); assert.equal(unknown.copyright.children.length, 1);
});

test('every page has a static copyright and privacy link, including the homepage', () => {
  const pages = [path.join(root, 'index.html'), ...fs.readdirSync(root, {withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>path.join(root,e.name,'index.html')).filter(p=>fs.existsSync(p))];
  for (const p of pages) {
    const html=fs.readFileSync(p,'utf8');
    assert.equal((html.match(/data-clarity-notice/g)||[]).length,1,p);
    assert(html.includes('© 2026 Jiaqi Liu. All rights reserved.'),p);
  }
});

test('preference buttons reflect the saved choice and update after rejection', async () => {
  const f = await fixture({ url: '/privacy/', choice: 'granted' });
  const selected = value => f.panel().buttons.find(b => b.dataset.clarityChoice === value).getAttribute('aria-pressed');
  assert.equal(selected('granted'), 'true'); assert.equal(selected('denied'), 'false');
  await f.choose('denied');
  assert.equal(selected('denied'), 'true'); assert.equal(selected('granted'), 'false');
  const saved = await fixture({ url: '/privacy/', choice: 'denied' });
  assert.equal(saved.panel().buttons[0].getAttribute('aria-pressed'), 'true');
});

test('privacy transitions pause before route changes and resume only outside the notice', async () => {
  const f = await fixture();
  const enter = new Event('portfolio:before-enter'); enter.detail = { pathname: '/privacy/' };
  f.document.dispatchEvent(enter);
  assert.equal(f.calls().at(-1)[0], 'pause');
  await f.ready('/privacy/'); assert.equal(f.calls().at(-1)[0], 'pause');
  await f.ready('/ux/'); assert.equal(f.calls().at(-1)[0], 'resume');
  assert.equal(f.tags().length, 1);
  const direct = await fixture({ url: '/privacy/', choice: 'granted' });
  assert.equal(direct.tags().length, 0);
  await direct.ready('/ux/'); assert.equal(direct.tags().length, 1);
});

test('local privacy previews show working preferences without initializing tracking', async () => {
  const f = await fixture({ host: '127.0.0.1', url: '/privacy/' });
  assert.equal(f.panel().hidden, false);
  await f.choose('granted'); assert.equal(f.tags().length, 0);
  await f.ready('/ux/'); assert.equal(f.tags().length, 0); assert.equal(f.fetches.length, 0);
});
