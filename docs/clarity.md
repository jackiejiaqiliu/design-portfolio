# Microsoft Clarity

## Implementation

Clarity project `zef7rv22v0` is the only analytics integration. The 30 existing
portfolio pages load `assets/js/page-transitions.js`, which loads the shared
`assets/js/analytics.js` controller once. There is no per-page tracking snippet,
package dependency, custom user identifier, or hand-written page-view event.
The controller uses the official asynchronous Clarity queue/tag loader.

Only `jiaqiliu.design` and `www.jiaqiliu.design` are allowed. Other domains,
including `jiaqiliu.com`, GitHub previews and localhost, exit before performing
any lookup, analytics initialization, masking or UI changes.

Clarity's own SDK observes `pushState`, `popstate` and DOM changes. Its script
stays in the document head while the portfolio swaps its body. The shared
`portfolio:page-ready` event restores only the disclosure/consent UI after a
swap; it does not create a second Clarity page view or restart the SDK.

## Regional consent

For visitors (including those with a saved choice):

1. A country-only HTTPS request is made to
   `https://get.geojs.io/v1/ip/country` (plain text ISO code). It uses
   `credentials: omit`, `referrerPolicy: no-referrer`, and a 2.5-second timeout.
   GeoJS necessarily receives the network IP to answer; the controller does not
   store an IP or request coordinates. Only country and timestamp are cached in
   session storage for 15 minutes.
2. The EEA, UK and Switzerland require explicit acceptance. An unavailable,
   failed, invalid or timed-out location also requires explicit acceptance.
3. Elsewhere, Clarity initializes automatically, unless the visitor previously
   declined or sends Global Privacy Control / Do Not Track.
4. Where required, no Clarity queue, remote tag, cookie or session recording is
   started before Accept is clicked. Declining leaves Clarity unloaded.

The rule follows Microsoft's documented consent regions. It is a configurable
technical policy, not a legal determination for every country or US state.
The owner must review other applicable jurisdictions and extend
`consentRegions` if needed. IP-based country estimates can be wrong (including
VPN/proxy traffic). Unknown country results never imply permission.

Choices are stored under **portfolio-clarity-consent-v1**, for 180 days. Old
analytics permissions are not reused as consent to session replay. Advertising
storage is always denied; analytics storage is granted only following this
regional policy or an explicit choice, through the current supported API:

```js
window.clarity('consentv2', {
  analytics_Storage: 'granted',
  ad_Storage: 'denied'
});
```

No permanent floating Privacy button, global popup or old consent interface
remains. A small new prompt appears only when required and no saved choice
exists. `assets/css/clarity.css` styles that prompt without changing site layout.
A static Privacy notice link appears beside the copyright on every page,
including the homepage footer. `/privacy/` contains the disclosure and
inline controls for revisiting or withdrawing consent; that notice page is
intentionally unrecorded. It uses the shared crossfade navigation; an already
active SDK is paused before entering its route/DOM and resumed only after
leaving. A direct visit to the notice does not load the SDK. Withdrawal clears first-party `_clck` / `_clsk`
cookies, passes denied consent to an active SDK and reloads to unload it,
avoiding continued cookieless tracking after a decline.

## Masking and privacy

The controller puts `data-clarity-mask="true"` on the persistent document root
before loading the tag. This explicitly masks page content, including future
body replacements. No page content is explicitly unmasked. This affects
Clarity's captured content, not the visible website. No visitor identity,
contact address, custom ID, or form value is sent by this controller.

Masking does not hide page URLs, clicked URLs, CSS or all technical metadata.
Never put visitor personal information in URLs or CSS. Clarity's dashboard
settings and the site's privacy notice should be reviewed by the owner for
applicable legal requirements; this implementation is not a compliance audit.

## Removed integrations

The previous Google and Cloudflare tracking loaders, IDs, event listeners,
page-view handlers, consent plumbing and service-specific docs/tests were
removed. `assets/css/analytics.css`, `tests/analytics.test.cjs` and
`docs/analytics.md` are deleted. Existing Google/Cloudflare accounts and
properties were not changed or deleted. The source does not rewrite history,
DNS, SSL, domain registration or another website.

If Cloudflare automatic injection is enabled separately, open **Web Analytics
→ jiaqiliu.design → Manage site → Automatic setup → Disable**. This is an
analytics-only setting. Do not change DNS/proxy settings to remove analytics.
The repository cannot disable dashboard-side injection. No Clarity integration
with the previous analytics accounts is needed.

## Owner settings

In the Clarity project:

- Under **Settings → Setup**, enable Consent Mode (turn off the option that
  allows cookies by default, per Microsoft's current instructions). The site
  communicates allowed/denied analytics storage with `consentv2`.
- Under **Settings → Masking**, choose **Strict** as defense in depth. The
  document's explicit mask already applies regardless of the project default.
- Keep Microsoft Ads/data-sharing integrations disabled. Do not link the
  `.com` website to this project or install this tag there.
- Review the privacy notice, data retention and regional policy as required.

These account-level settings need authorized dashboard access; source changes
do not prove their state.

## Tests and deployment verification

```sh
node --test tests/clarity.test.cjs
node --check assets/js/analytics.js
node --check assets/js/page-transitions.js
```

Controller tests cover all 30 entry points, region auto-start, required consent,
lookup failure, saved choices, expiration, unknown locations, masking order,
body replacement, duplicate initialization, domain isolation, browser privacy
signals, blocked storage and withdrawal. These tests use controlled browser
objects and are not a substitute for browser/network/dashboard verification.

A Firefox browser automation attempt timed out at launch in the execution
environment. Therefore real browser collection traffic, session recordings and
visual regressions could not be verified there. Public HTTP checks can verify
that the exact committed assets are deployed but cannot prove data receipt.

After GitHub Pages serves the commit:

1. Visit the homepage and direct nested routes such as `/aucta/` and
   `/web-interactive-design-2/` in Firefox, on desktop and mobile. Check menus,
   project links, previous/next, carousel navigation and transitions.
2. In a consent-required/unknown region, verify zero `clarity.ms` requests
   before accepting, including no cookieless recording. Decline and reload to
   confirm no prompt repeats and no SDK loads. Use a clean profile to test
   acceptance, and inspect one `www.clarity.ms/tag/zef7rv22v0` request.
3. In an automatically allowed region, verify one tag loads with no prompt.
   Navigate through multiple project pages in the same tab: there must be one
   tag element, and SDK collection traffic should continue without reloading
   the tag. A full new document naturally initializes its own single tag.
4. Check Network for successful Clarity `/collect` uploads, and no requests to
   the removed trackers. GeoJS is solely the country lookup, not another
   analytics service. Old cached pages need reloading to use the new source.
5. Open Privacy notice → Decline, return to the portfolio and verify collection
   stops. The notice page itself must have no Clarity tag.
6. In **Clarity → zef7rv22v0 → Dashboard**, check recent Sessions/Page views;
   in **Recordings**, filter by recent time and Visited URL for the test routes.
   Open a recording to check masking and navigation. Processing may take time,
   and successful upload does not by itself prove a recording has appeared.

## Official references

- https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-consent-api-v2
- https://learn.microsoft.com/en-us/clarity/setup-and-installation/consent-mode
- https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-masking
- https://learn.microsoft.com/en-us/clarity/faq
- https://www.geojs.io/docs/v1/endpoints/country/
