# Portfolio analytics

## Scope and structure

This is a buildless static GitHub Pages site: 30 `index.html` entry points, shared
CSS/JavaScript, no package manager, templates, or JavaScript framework. Internal
navigation fetches the next HTML document and replaces the body through
`assets/js/page-transitions.js` (including back/forward navigation).

All pages already include that shared entry point. It now loads
`assets/js/analytics.js` once and dispatches `portfolio:page-ready` after a page
has been committed, with its title and body ready. Prefetches do not produce
views. A new page only needs the existing shared page-transition entry point;
there is no analytics snippet to copy into each HTML file.

GA4 measurement ID: `G-W0VEH361EK`. Web stream: `16348968214`.
Tracking runs **only** on `jiaqiliu.design` and `www.jiaqiliu.design`.
`jiaqiliu.com`, its www hostname, GitHub preview hosts, and local previews are
explicitly excluded. No cross-domain linker, shared user ID, or GTM container
is installed. Keep the .com site's GA property entirely separate.

## Required GA4 dashboard setting before deployment

In **Admin → Data collection and modification → Data streams → web stream
16348968214 → Enhanced measurement (gear) → Page views → Advanced settings**:

- Keep Page views enabled.
- Turn **OFF “Page changes based on browser history events.”**
- Keep **Outbound clicks** and **File downloads** enabled. Scroll measurement
  can remain enabled. Search/forms are unnecessary on the present site.
- Under **Google tag → Configure tag settings → Allow user-provided data
  capabilities**, disable automatic user-provided data collection. This
  portfolio does not need emails, phone numbers, advertising, or enhanced
  conversions. Never add user-provided data to event parameters.

The tag configuration's `send_page_view: false` prevents the initial automatic
view; the separate dashboard history setting prevents automatic route views.
Both matter. Google's documentation explicitly states that `send_page_view:
false` alone does not disable Enhanced Measurement history events:
https://developers.google.com/analytics/devguides/collection/ga4/views

The implementation sends one explicit `page_view` per completed page visit,
with the page heading/title, full page URL, and previous page referrer. Hash
changes, carousel dots, prefetches, and repeated ready notifications are not
page visits. A full reload or back/forward return is a visit.

## Events

| Event | Source | Parameters / purpose |
| --- | --- | --- |
| `page_view` | Shared controller | Page location, page title, page referrer |
| `project_open` | Shared controller | `project_path`, `category_path`; a project detail page opened |
| `project_click` | Shared controller | `project_path`; an internal project card clicked |
| `live_site_click` | Shared controller | `project_path`, `destination_domain`; a live-site button clicked |
| `contact_click` | Shared controller | `contact_method` (`email` or `phone`); never the address/number |
| `click` (outbound) | GA4 Enhanced Measurement only | External links, including student work and live sites |
| `file_download` | GA4 Enhanced Measurement only | Supported download links, if added in future |

The site currently has no resume/CV file or download link. No fake CV event or
new CV link was added. Outbound/download handlers are not duplicated in custom
code. Standard GA4 user/session/device/browser/geography collection follows
from the tag; no fingerprinting or custom location lookup is used.

Custom event parameters are visible in DebugView. To use `project_path`,
`category_path`, `destination_domain`, or `contact_method` as report dimensions,
create event-scoped custom dimensions in **Admin → Custom definitions**.
Optionally mark `contact_click` or `live_site_click` as key events; no artificial
purchase or conversion event is emitted.

## Consent and privacy

The controller uses **basic consent mode**: it does not load Google's script or
send any analytics request before opt-in. The manual Cloudflare module beacon
is also loaded only after opt-in. A small Privacy control provides equal
Allow/Decline choices and explains the services. The choice is saved locally
for 180 days. Withdrawing consent disables GA, removes its first-party cookies,
and reloads the page to unload both providers' event listeners. The control is restored
across the site's body-replacing transitions.

Advertising consent stays denied. Google signals and ad personalization are
disabled in configuration. Arbitrary query strings/fragments are omitted from
manually reported page/referrer URLs; external referrers are reduced to their
origin, and only common UTM campaign parameters are
retained (never put personal information into campaign URLs). Contact events
never contain email addresses or phone numbers. The controller does not create
visitor IDs or read forms. Enhanced Measurement follows the stream settings;
review new forms and links before adding them to avoid transmitting personal
information in URL parameters or automatic events.

Consent exclusions, blockers, JavaScript being disabled, and network failures
mean counts are incomplete. Geography is approximate and can be unavailable or
thresholded; it is not a way to identify individual visitors. This technical
setup does not replace the owner's review of applicable privacy notices and
Google's account-level data retention/processing settings.

## Cloudflare setup

Automatic setup was enabled in the dashboard but no beacon appeared in four
public page responses. Those responses were served by GitHub Pages, and public
A records resolved to GitHub Pages (`185.199.108.153` through `185.199.111.153`).
DNS hosting at Cloudflare alone does not route requests through its proxy.

The owner then supplied the official manual module snippet. Its public site
token is `1cf37d11998b47378799934e824d6a5c`; it is not an API key.
The shared controller creates the exact module beacon with `data-cf-beacon`
after analytics consent. It checks for an existing Cloudflare beacon before
loading one, and remains loaded in the document head across page transitions.
Cloudflare's built-in SPA tracking handles history changes; no second custom
Cloudflare page-view event is sent. Both providers are restricted to the
`.design` hostnames and both stop after consent withdrawal/reload.

Keep **Enable with JS Snippet installation** selected for this site in the
Cloudflare dashboard. Do not simultaneously re-enable automatic injection:
it would bypass these consent controls and could cause duplicate tracking.
No DNS, nameserver, SSL, CNAME, or Pages domain setting was changed.

Official setup and SPA documentation:
https://developers.cloudflare.com/web-analytics/get-started/
https://developers.cloudflare.com/web-analytics/get-started/web-analytics-spa/

Backend data receipt still needs confirmation in **Web Analytics →
jiaqiliu.design** after deployment, an opted-in browser visit and processing.
Source-level tests and the presence of the deployed token do not prove receipt.

## Verification

Run the dependency-free controller and coverage tests:

```sh
node --test tests/analytics.test.cjs
node --check assets/js/analytics.js
node --check assets/js/page-transitions.js
```

These tests cover page coverage, consent, no duplicate controller/page events,
route changes, body replacement, referrers, hash exclusion, hostname isolation,
withdrawal, and redaction of custom contact/link parameters. They verify the
controller, not Google's backend receipt or the account's history toggle.

After deployment and confirmation of the dashboard setting:

1. Open `https://jiaqiliu.design` in a browser without an analytics blocker.
2. Before consent, verify no `gtag/js`, GA `g/collect`, or Cloudflare beacon requests.
3. Allow analytics. Verify exactly one `gtag/js?id=G-W0VEH361EK` script and one
   initial `page_view` in collection traffic. GA may batch events in one request.
4. Navigate through homepage → category → project → previous/next → back/forward.
   Confirm one `page_view` per completed page and correct page title/referrer.
   Scroll/dots should not create more views. Test a direct nested-page load too.
5. Check **Reports → Realtime** for the test visit. Use Google's Tag Assistant
   or a browser GA debugging extension to inspect **Admin → DebugView**; debug
   mode is intentionally not enabled for ordinary visitors.
6. Click a live-site link and verify `live_site_click` plus Enhanced Measurement's
   distinct outbound `click`. If a CV is later added, verify `file_download`.
7. Decline/revoke, reload, and confirm no further GA requests. Check mobile too.
8. Cloudflare: inspect delivered HTML and Network for exactly one
   `static.cloudflareinsights.com/beacon.min.js` and subsequent RUM requests;
   check **Web Analytics → jiaqiliu.design** for recent visits and Web Vitals.

Realtime, Cloudflare receipt, browser collection traffic, and Pages deployment
must each be checked separately; source-code tests do not prove those steps.

## Reports

Report collections differ by property. Use the Analytics search box for these
report names if they are not visible in the navigation.

| Goal | Report / dimension |
| --- | --- |
| Country, region, city | Reports → User attributes → Demographic details; select Country, Region, or City |
| New users / first source | Reports → Acquisition → User acquisition; First user source / medium |
| Sessions / referring sites | Reports → Acquisition → Traffic acquisition; Session source / medium |
| Popular projects and engagement | Reports → Engagement → Pages and screens; Page path or Page title |
| Device / browser | Reports → Tech → Tech details; Device category or Browser |
| Outbound / download / custom events | Reports → Engagement → Events; select the event name |
| Live test traffic | Reports → Realtime; Admin → DebugView for debug-tagged visits |
| Loading performance / Web Vitals | Cloudflare Web Analytics → Web Vitals / page-load metrics, once its beacon is confirmed working |

GA4 Pages and screens primarily reports views/engagement, not a full Core Web
Vitals report. No extra performance dependency was added.
