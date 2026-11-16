// Dependency-free controller tests. Network receipt is a separate browser/dashboard check.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'assets/js/analytics.js'), 'utf8');

class Element extends EventTarget {
  constructor(name = 'div', classes = '') {
    super(); this.name = name; this.classes = classes; this.attributes = {};
    this.children = []; this.dataset = {}; this.hidden = false; this.textContent = '';
  }
  setAttribute(k, v) { this.attributes[k] = v; }
  getAttribute(k) { return this.attributes[k] ?? null; }
  append(node) {
    if (node.parent) node.parent.children = node.parent.children.filter(n => n !== node);
    this.children.push(node); node.parent = this;
  }
  focus() {}
  matches(selector) { return selector.split(',').some(s => this.classes.split(' ').includes(s.trim().slice(1))); }
  closest(selector) { return this.matches(selector) || (selector === 'a[href]' && this.href) ? this : null; }
  set innerHTML(value) {
    this.html = value;
    // Consent controls are a fixture; the tests exercise real controller listeners.
    const button = new Element('button', 'analytics-settings');
    const panel = new Element('section', 'analytics-panel');
    const choices = ['denied', 'granted'].map(value => {
      const choice = new Element('button'); choice.dataset.consent = value; return choice;
    });
    this.fixture = { '.analytics-settings': button, '.analytics-panel': panel, '[data-consent]': choices };
  }
  querySelector(s) { return this.fixture?.[s] || null; }
  querySelectorAll(s) { return this.fixture?.[s] || []; }
}

function fixture({ host = 'jiaqiliu.design', consent, url = '/', expired = false } = {}) {
  const document = new EventTarget(), window = new EventTarget();
  const storage = new Map();
  if (consent) storage.set('portfolio-analytics-consent-v1', JSON.stringify({ value: consent, time: expired ? 0 : Date.now() }));
  const location = new URL('https://' + host + url); location.reload = () => { state.reloaded = true; };
  const head = new Element('head'), body = new Element('body');
  const state = { project: false, reloaded: false, title: 'Portfolio', category: '../ux/' };
  document.currentScript = { src: 'https://' + host + '/assets/js/analytics.js' };
  document.readyState = 'complete'; document.referrer = 'https://example.org/article/?private=secret';
  document.head = head; document.body = body; document.title = 'Portfolio';
  let cookie = '_ga=test; _ga_W0VEH361EK=test; required=keep'; const cookieWrites = [];
  Object.defineProperty(document, 'cookie', { get: () => cookie, set: v => cookieWrites.push(v) });
  document.createElement = name => new Element(name);
  document.querySelector = selector => {
    if (selector.startsWith('script[')) return head.children.find(c =>
      (selector.includes('googletagmanager') && c.src?.includes('googletagmanager.com/gtag/js')) ||
      (selector.includes('cloudflareinsights') && c.src?.includes('cloudflareinsights.com/beacon')));
    if (selector === '.project-wrapper') return state.project ? {} : null;
    if (selector.startsWith('.project1 > h2')) return { textContent: state.title };
    if (selector === '.project-back-link') return { getAttribute: () => state.category };
    return null;
  };
  const context = vm.createContext({ window, document, location, URL, URLSearchParams, Element, Event,
    localStorage: { getItem: k => storage.get(k) || null, setItem: (k, v) => storage.set(k, v) },
    Date, console });
  // Browser global bindings are also window properties.
  Object.defineProperty(context, 'gtag', { get: () => window.gtag });
  vm.runInContext(source, context);
  const controls = () => body.children.at(-1);
  const events = name => Array.from(window.dataLayer || [], a => Array.from(a)).filter(a => a[0] === 'event' && (!name || a[1] === name));
  const choose = value => controls().querySelectorAll('[data-consent]').find(b => b.dataset.consent === value).dispatchEvent(new Event('click'));
  const ready = (pathname, title = 'Project') => {
    if (pathname) location.pathname = pathname;
    state.title = title; document.title = title;
    document.dispatchEvent(new Event('portfolio:page-ready'));
  };
  const click = (href, classes = '') => {
    const link = new Element('a', classes); link.href = href;
    const event = new Event('click'); Object.defineProperties(event, { target: { value: link }, button: { value: 0 } });
    document.dispatchEvent(event);
  };
  return { window, document, head, body, state, location, context, storage, cookieWrites, controls, events, choose, ready, click };
}

test('every static page uses the shared entry point exactly once', () => {
  const pages = fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory())
    .map(d => path.join(root, d.name, 'index.html')).filter(p => fs.existsSync(p));
  pages.push(path.join(root, 'index.html')); assert(pages.length >= 30);
  for (const file of pages) {
    const html = fs.readFileSync(file, 'utf8');
    assert.equal((html.match(/<script\b[^>]*src="[^"]*page-transitions\.js"/g) || []).length, 1, file);
    assert(!/googletagmanager|cloudflareinsights|GTM-WBZFQ9T9/.test(html), 'Duplicated inline analytics in ' + file);
  }
});

test('no network tags, events or cookies before consent or after declining', () => {
  for (const consent of [undefined, 'denied']) {
    const f = fixture({ consent });
    assert.equal(f.events().length, 0); assert(!f.head.children.some(s => s.src));
    f.choose('denied'); f.ready('/aucta/'); assert.equal(f.events().length, 0);
    assert(!f.head.children.some(s => s.src));
  }
});

test('opt-in loads one official tag and sends one page view, including repeat ready/load attempts', () => {
  const f = fixture({ url: '/?utm_source=linkedin&email=private@example.com#pd' });
  f.choose('granted'); f.ready(); f.choose('granted'); vm.runInContext(source, f.context);
  assert.equal(f.head.children.filter(s => s.src).length, 2);
  const beacon = f.head.children.filter(s => s.src?.includes('cloudflareinsights.com/beacon'));
  assert.equal(beacon.length, 1); assert.equal(beacon[0].type, 'module');
  assert.equal(JSON.parse(beacon[0].getAttribute('data-cf-beacon')).token, '1cf37d11998b47378799934e824d6a5c');
  assert.equal(f.head.children.find(s => s.src).src, 'https://www.googletagmanager.com/gtag/js?id=G-W0VEH361EK');
  assert.equal(f.events('page_view').length, 1);
  const page = f.events('page_view')[0][2];
  assert.equal(page.page_location, 'https://jiaqiliu.design/?utm_source=linkedin');
  assert.equal(page.page_referrer, 'https://example.org/');
  const config = f.window.dataLayer.map(a => Array.from(a)).find(a => a[0] === 'config');
  assert.equal(config[2].send_page_view, false);
});

test('completed navigation, back/forward and hashes count correctly; consent UI survives body replacement', () => {
  const f = fixture({ consent: 'granted' });
  f.ready('/ux/', 'Web Design'); f.state.project = true;
  f.document.body = new Element('body'); f.ready('/aucta/', 'AUCTA');
  f.ready('/aucta/', 'AUCTA'); f.location.hash = '#gallery'; f.ready();
  f.state.project = false; f.ready('/ux/', 'Web Design');
  assert.deepEqual(f.events('page_view').map(e => new URL(e[2].page_location).pathname), ['/', '/ux/', '/aucta/', '/ux/']);
  assert.equal(f.events('page_view')[2][2].page_title, 'AUCTA');
  assert.equal(f.events('page_view')[2][2].page_referrer, 'https://jiaqiliu.design/ux/');
  assert.equal(f.events('project_open').length, 1);
  assert.equal(f.document.body.children.length, 1);
});

test('expired consent is not reused; local preview and .com never initialize Google', () => {
  const expired = fixture({ consent: 'granted', expired: true }); assert.equal(expired.events().length, 0);
  for (const host of ['jiaqiliu.com', 'www.jiaqiliu.com', 'localhost', '127.0.0.1', 'jackiejiaqiliu.github.io']) {
    const f = fixture({ host, consent: 'granted' });
    assert.equal(f.head.children.length, 0); assert.equal(f.window.gtag, undefined);
  }
  assert.equal(fixture({ host: 'www.jiaqiliu.design', consent: 'granted' }).events('page_view').length, 1);
});

test('withdrawal disables Google, clears only analytics cookies, and reloads', () => {
  const f = fixture({ consent: 'granted' }); f.choose('denied');
  assert.equal(f.window['ga-disable-G-W0VEH361EK'], true); assert(f.state.reloaded);
  assert(f.cookieWrites.some(c => c.startsWith('_ga='))); assert(!f.cookieWrites.some(c => c.startsWith('required=')));
  f.ready('/aucta/'); assert.equal(f.events('page_view').length, 1);
});

test('custom events contain no mailto address/query and do not duplicate enhanced events', () => {
  const f = fixture({ consent: 'granted' });
  f.click('mailto:person@example.org?body=private'); f.click('tel:+15555555555');
  f.click('https://jiaqiliu.design/aucta/', 'project-card');
  f.click('https://example.org/?token=private', 'live-site-button');
  f.click('https://example.org/cv.pdf');
  const serialized = JSON.stringify(f.events());
  assert(!serialized.includes('person@')); assert(!serialized.includes('+1555')); assert(!serialized.includes('token='));
  assert.equal(f.events('contact_click').length, 2); assert.equal(f.events('project_click').length, 1);
  assert.equal(f.events('live_site_click').length, 1); assert.equal(f.events('file_download').length, 0);
  assert.equal(f.events('click').length, 0);
});

test('existing Cloudflare beacon is not duplicated on opt-in or page changes', () => {
  const f = fixture();
  const existing = new Element('script'); existing.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  f.head.append(existing); f.choose('granted'); f.ready('/ux/'); f.ready('/aucta/');
  assert.equal(f.head.children.filter(s => s.src?.includes('cloudflareinsights.com/beacon')).length, 1);
});
