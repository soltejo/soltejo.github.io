/* On every public page: the menu on phones, the switch that opens the download, and the visit count. Says where the Soltejo server is, and counts the visit: the page and the website you came from,
   nothing about you (privacy/ explains it). No cookies. Not counted when the browser asks not to be tracked. */
const SOLTEJO_API = 'https://soltejo-api.onrender.com/v1';
{
  let own = false;
  try { own = localStorage.getItem('soltejo-own-visits') === 'off'; } catch { /* storage is blocked: count normally */ }
  const page = document.body.dataset.page;
  if (page && location.hostname === 'soltejo.github.io' && !own && !navigator.globalPrivacyControl && navigator.doNotTrack !== '1') {
    let from = '';
    try { from = new URL(document.referrer).hostname; } catch { /* opened directly */ }
    fetch(SOLTEJO_API + '/site/visits', {
      method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify(from ? { page, from } : { page }),
    }).catch(() => {});
  }
}

{
  // The menu on phones covers the page. While it is open, the page behind it cannot be reached or scrolled.
  const button = document.querySelector('.menu'), root = document.documentElement;
  const behind = document.querySelectorAll('main, .foot');
  const set = (open) => {
    root.classList.toggle('menu-open', open);
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Close' : 'Menu';
    for (const el of behind) el.inert = open;
  };
  button.hidden = false;
  button.addEventListener('click', () => set(button.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('menu-open')) { set(false); button.focus(); } });
  matchMedia('(min-width: 961px)').addEventListener('change', () => set(false));
  // Coming back with the browser's Back button must not show the menu again.
  addEventListener('pagehide', () => set(false));

  // People ask for access until release.json says the download is open to everyone.
  fetch('/release.json', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((rel) => {
    if (!rel || rel.open !== true) return;
    for (const a of document.querySelectorAll('[data-open]')) { a.textContent = a.dataset.open; a.href = '/download/'; }
    for (const el of document.querySelectorAll('.when-soon')) el.hidden = true;
    for (const el of document.querySelectorAll('.when-open')) el.hidden = false;
  }).catch(() => {});
}
