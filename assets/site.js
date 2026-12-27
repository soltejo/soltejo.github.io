/* On every public page. Says where the Soltejo server is, and counts the visit: the page and the website you came from,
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
