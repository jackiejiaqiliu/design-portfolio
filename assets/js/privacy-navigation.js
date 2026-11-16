/* Standalone notice navigation; no analytics or page-transition initialization. */
(() => {
  const menu = document.querySelector('.overlay-menu');
  const open = document.querySelector('.menu-icon');
  const close = document.querySelector('.close-button');
  const toggle = expanded => {
    menu.inert = !expanded;
    menu.classList.toggle('open', expanded);
    open.setAttribute('aria-expanded', String(expanded));
    document.body.classList.toggle('privacy-menu-open', expanded);
    (expanded ? close : open).focus();
  };
  menu.inert = true;
  open.setAttribute('aria-expanded', 'false');
  for (const [button, label, expanded] of [[open, 'Open navigation', true], [close, 'Close navigation', false]]) {
    button.setAttribute('role', 'button');
    button.setAttribute('tabindex', '0');
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => toggle(expanded));
    button.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(expanded); }
    });
  }
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') toggle(false);
    if (event.key === 'Tab') {
      const items = [close, ...menu.querySelectorAll('a')];
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0].focus(); }
    }
  });
})();
