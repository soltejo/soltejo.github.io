/* The admin page of the website. Everything a visitor typed is shown as text, never as markup. */
{
  const API = 'https://soltejo-api.onrender.com/v1';
  const KEEP = 'soltejo-admin';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const stored = { get: () => { try { return localStorage.getItem(KEEP); } catch { return memory; } }, set: (v) => { memory = v; try { if (v) localStorage.setItem(KEEP, v); else localStorage.removeItem(KEEP); } catch { /* storage is blocked: signed in until the page closes */ } } };
  let memory = null, access = null, requestId = null, tab = 'pending', messageTab = 'new', days = 30, people = [], messages = [], settings = {};

  // ---- Talking to the server ----
  class Refused extends Error { constructor(status, code, details) { super(code); Object.assign(this, { status, code, details }); } }
  async function call(method, path, body, headers = {}) {
    const slow = setTimeout(() => say('The server is waking up. This can take up to a minute.'), 4000);
    let r;
    try {
      r = await fetch(API + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(90000) });
    } catch { throw new Refused(0, 'OFFLINE'); } finally { clearTimeout(slow); }
    const data = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw new Refused(r.status, data?.error?.code ?? 'INTERNAL', data?.error?.details);
    return data;
  }
  let renewing = null;
  const renew = () => renewing ??= (async () => {
    const token = stored.get();
    if (!token) throw new Refused(401, 'UNAUTHENTICATED');
    try {
      const pair = await call('POST', '/auth/refresh', { refreshToken: token }, { 'x-refresh-attempt': crypto.randomUUID() });
      stored.set(pair.refreshToken);
      access = pair.accessToken;
    } catch (e) {
      // Another tab may have renewed it a moment ago: use the newer one.
      if (e.status === 401 && stored.get() && stored.get() !== token) { renewing = null; return renew(); }
      throw e;
    }
  })().finally(() => { renewing = null; });
  async function admin(method, path, body) {
    if (!access) await renew();
    const go = () => call(method, '/admin/site' + path, body, { authorization: 'Bearer ' + access });
    try { return await go(); } catch (e) {
      if (e.status !== 401) throw e;
      await renew();
      return go();
    }
  }

  // ---- Words ----
  const say = (text, bad = false) => { for (const m of [$('message'), $('signin-message')]) { m.textContent = text; m.classList.toggle('bad', bad); } };
  const why = (e) => ({
    OFFLINE: 'The server could not be reached. Check your connection and try again.',
    ADMIN_ONLY: 'This address cannot open the admin page.',
    REGISTRATION_CLOSED: 'This address cannot open the admin page.',
    OTP_INVALID: e.details?.attemptsLeft ? `That code is not right. ${e.details.attemptsLeft} ${e.details.attemptsLeft === 1 ? 'try' : 'tries'} left.` : 'That code no longer works. Ask for a new one.',
    OTP_EXPIRED: 'That code is too old. Ask for a new one.',
    OTP_LOCKED: 'Too many wrong codes. Try again in 15 minutes.',
    OTP_RATE_LIMITED: 'Too many codes were asked for. Try again in an hour.',
    OTP_RESEND_TOO_SOON: `Wait ${e.details?.retryAfterS ?? 30} seconds before asking for another code.`,
    OTP_DAILY_LIMIT: 'All login emails for today are used up. Try again tomorrow.',
    EMAIL_UNAVAILABLE: 'The email could not be sent. Try again in a minute.',
    APP_LINK_MISSING: 'Save the app link first. It is at the bottom of this page.',
    RATE_LIMITED: 'Too many taps in a short time. Wait a minute and try again.',
    NOT_FOUND: 'That is no longer there.',
    VALIDATION_FAILED: 'The server did not accept that. Check it and try again.',
  })[e.code] ?? 'That did not work. Try again in a minute.';
  const number = (n) => n.toLocaleString('en-IN');
  const count = (n, one, many = one + 's') => `${number(n)} ${n === 1 ? one : many}`;
  const at = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const dayName = (day, opt = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', ...opt });

  // ---- Signing in ----
  function signedOut(text = '', bad = false) {
    access = null; stored.set(null); people = []; messages = [];
    $('people').replaceChildren(); $('message-list').replaceChildren(); $('table').replaceChildren();
    $('desk').hidden = true; $('signin').hidden = false; $('code-form').hidden = true; $('email-form').hidden = false;
    $('code').value = '';
    say(text, bad);
  }
  const busy = async (button, work) => {
    if (button.disabled) return;
    button.disabled = true;
    try { await work(); } catch (e) { if (e.status === 401 && !$('desk').hidden) signedOut('You were signed out. Sign in again.'); else say(e instanceof Refused ? why(e) : why({}), true); } finally { button.disabled = false; }
  };
  $('email-form').addEventListener('submit', (e) => {
    e.preventDefault();
    busy(e.submitter ?? e.target.querySelector('button'), async () => {
      say('Sending the code…');
      const email = $('email').value.trim();
      requestId = (await call('POST', '/auth/otp/request', { email })).requestId;
      $('sent-to').textContent = email;
      $('email-form').hidden = true; $('code-form').hidden = false;
      say('');
      $('code').focus();
    });
  });
  $('code-form').addEventListener('submit', (e) => {
    e.preventDefault();
    busy(e.submitter ?? e.target.querySelector('button'), async () => {
      say('Checking the code…');
      const pair = await call('POST', '/auth/otp/verify', { requestId, otp: $('code').value, deviceId: 'website-admin' });
      access = pair.accessToken; stored.set(pair.refreshToken);
      try { await open(); } catch (err) {
        if (err.code === 'ADMIN_ONLY') { call('POST', '/auth/logout', { refreshToken: pair.refreshToken }).catch(() => {}); signedOut(why(err), true); } else throw err;
      }
    });
  });
  $('other-email').addEventListener('click', () => { signedOut(); $('email').focus(); });
  $('sign-out').addEventListener('click', () => {
    const token = stored.get();
    if (token) call('POST', '/auth/logout', { refreshToken: token }).catch(() => {});
    signedOut('You are signed out.');
  });

  // ---- The page ----
  async function open() {
    const [list, now, traffic, inbox] = await Promise.all([admin('GET', '/requests'), admin('GET', '/settings'), admin('GET', '/traffic?days=' + days), admin('GET', '/messages').catch((e) => { if (e.status !== 404) throw e; $('messages').hidden = true; return { items: [] }; })]);
    try { localStorage.setItem('soltejo-own-visits', 'off'); } catch { /* storage is blocked */ }
    people = list.items; messages = inbox.items;
    const first = $('desk').hidden;
    $('signin').hidden = true; $('desk').hidden = false;
    say('');
    showSettings(now); showPeople(); showMessages(); showTraffic(traffic);
    // The emails about messages link straight to them.
    if (first && location.hash === '#messages') $('messages').scrollIntoView();
  }

  function showPeople() {
    const waiting = people.filter((p) => p.status === 'pending').length;
    $('headline').textContent = waiting ? `${count(waiting, 'person', 'people')} waiting` : 'Nobody is waiting';
    for (const b of $('tabs').children) {
      b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
      b.lastElementChild.textContent = number(people.filter((p) => p.status === b.dataset.tab).length);
    }
    const shown = people.filter((p) => p.status === tab);
    const none = { pending: 'New requests from the website appear here, and you get an email for each one.', approved: 'People you approve appear here.', declined: 'People you decline appear here. They are not told.' };
    $('people').replaceChildren(...(shown.length ? shown.map(person) : [el('li', { className: 'empty', textContent: none[tab] })]));
  }
  const button = (label, className, work) => { const b = el('button', { type: 'button', className, textContent: label }); b.addEventListener('click', () => busy(b, () => work(b))); return b; };
  // Asks once more on the button itself before anything is deleted.
  const remover = (work) => button('Delete', 'link', async (b) => {
    if (b.dataset.sure !== 'yes') { b.dataset.sure = 'yes'; b.textContent = 'Delete for good?'; return; }
    await work();
  });
  function person(p) {
    const lines = [el('b', { textContent: p.name }), el('p', { textContent: p.email })];
    const facts = [p.phone === 'iphone' ? 'iPhone, which the app does not run on yet.' : 'Android.'];
    if (p.note) facts.push(`Trains at: ${p.note}.`);
    facts.push(`Asked ${at(p.createdAt)}.`);
    lines.push(el('p', { className: 'quiet', textContent: facts.join(' ') }));
    if (p.joinedAt) lines.push(el('p', { textContent: `Has an account since ${at(p.joinedAt)}.` }));
    else if (p.status === 'approved') lines.push(p.invitedAt ? el('p', { className: 'quiet', textContent: `App link emailed ${at(p.invitedAt)}. No account yet.` }) : el('p', { className: 'bad', textContent: 'The email with the app link was not sent. Send it again.' }));

    const change = (path, words) => async () => {
      const now = await admin('POST', `/requests/${p.id}/${path}`);
      Object.assign(p, now);
      showPeople();
      say(words(now));
    };
    const approve = button('Approve', 'pill', async (b) => {
      if (!settings.appLink) { $('app-link').focus(); throw new Refused(409, 'APP_LINK_MISSING'); }
      b.textContent = 'Approving…';
      try { await change('approve', (n) => n.invitedAt ? `${p.name} is approved, and the app link is on its way to ${p.email}.` : `${p.name} is approved, but the email was not sent. Open Approved and send it again.`)(); } finally { b.textContent = 'Approve'; }
    });
    const decline = (label) => button(label, 'pill dark', change('decline', () => p.joinedAt
      ? `${p.name} is declined, but still has an account. To pause it, open Beta admin in the app.` : `${p.name} is declined. No email was sent.`));
    const remove = remover(async () => {
      await admin('DELETE', `/requests/${p.id}`);
      people = people.filter((x) => x !== p);
      showPeople();
      say(`The request from ${p.name} is deleted.`);
    });
    const actions = p.status === 'pending' ? [approve, decline('Decline')]
      : p.status === 'approved' ? [...(p.joinedAt ? [] : [button('Send link again', 'pill dark', change('resend', () => `The app link is on its way to ${p.email}.`))]), decline('Take access back')]
      : [approve, remove];
    return el('li', {}, el('div', {}, ...lines), el('div', { className: 'actions' }, ...actions));
  }
  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.tab; showPeople(); } });

  function showMessages() {
    for (const b of $('message-tabs').children) {
      b.setAttribute('aria-pressed', String(b.dataset.tab === messageTab));
      b.lastElementChild.textContent = number(messages.filter((m) => m.status === b.dataset.tab).length);
    }
    const shown = messages.filter((m) => m.status === messageTab);
    const none = { new: 'Questions and feedback from the support page appear here, and you get an email for each one.', done: 'Messages you mark as done appear here.' };
    $('message-list').replaceChildren(...(shown.length ? shown.map(message) : [el('li', { className: 'empty', textContent: none[messageTab] })]));
  }
  function message(m) {
    const lines = [
      el('b', { textContent: m.name }),
      el('p', { className: 'quiet', textContent: `${m.kind === 'help' ? 'Needs help' : 'Feedback'}. Sent ${at(m.createdAt)}.` }),
      el('p', { className: 'said', textContent: m.message }),
      el('p', m.email ? { textContent: m.email } : { className: 'quiet', textContent: 'They left no email address.' }),
    ];
    const actions = [];
    if (m.email) {
      const quote = m.message.length > 600 ? m.message.slice(0, 600) + '…' : m.message;
      const body = `Hi ${m.name},\n\n\n\nYou wrote:\n${quote}`;
      actions.push(el('a', { className: 'pill', textContent: 'Reply by email', href: `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Your message to Soltejo')}&body=${encodeURIComponent(body.replaceAll('\n', '\r\n'))}` }));
    }
    const move = (path, words) => async () => { Object.assign(m, await admin('POST', `/messages/${m.id}/${path}`)); showMessages(); say(words); };
    actions.push(m.status === 'new' ? button('Mark as done', 'pill dark', move('done', `The message from ${m.name} is done.`)) : button('Mark as new', 'pill dark', move('reopen', `The message from ${m.name} is new again.`)));
    actions.push(remover(async () => {
      await admin('DELETE', `/messages/${m.id}`);
      messages = messages.filter((x) => x !== m);
      showMessages();
      say(`The message from ${m.name} is deleted.`);
    }));
    return el('li', {}, el('div', {}, ...lines), el('div', { className: 'actions' }, ...actions));
  }
  $('message-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { messageTab = b.dataset.tab; showMessages(); } });

  function showTraffic({ days: byDay, totals, pages, sources, devices }) {
    for (const b of $('ranges').children) b.setAttribute('aria-pressed', String(Number(b.dataset.days) === days));
    $('t-visitors').textContent = number(totals.visitors);
    $('t-today').textContent = number(byDay.at(-1).visitors);
    $('t-views').textContent = number(totals.views);
    $('t-requests').textContent = number(totals.requests);
    const most = Math.max(...byDay.map((d) => d.visitors));
    const line = (d) => `${dayName(d.day)}: ${count(d.visitors, 'visitor')}, ${count(d.views, 'page')} opened, ${count(d.requests, 'request')}.`;
    const rest = most ? `Busiest day: ${line(byDay.find((d) => d.visitors === most))}` : 'No visits in this period yet.';
    $('readout').textContent = rest;
    const columns = byDay.map((d) => {
      const i = el('i'), b = el('button', { type: 'button' }, i);
      i.style.height = most ? `${(d.visitors / most) * 100}%` : '0';
      if (d.visitors) i.style.minHeight = '3px';
      b.setAttribute('aria-label', line(d));
      for (const on of ['mouseenter', 'focus']) b.addEventListener(on, () => { $('readout').textContent = line(d); });
      return b;
    });
    $('chart').replaceChildren(...(most ? [el('div', { className: 'top' }, el('span', { textContent: number(most) }))] : []), ...columns);
    $('first-day').textContent = dayName(byDay[0].day, { day: 'numeric', month: 'short' });
    $('chart').onmouseleave = () => { $('readout').textContent = rest; };
    const bars = (id, rows, none) => {
      const top = Math.max(1, ...rows.map((r) => r[1]));
      $(id).replaceChildren(...(rows.length ? rows.map(([name, n]) => { const i = el('i'); i.style.width = `${(n / top) * 100}%`; return el('li', {}, el('span', { textContent: name }), el('span', { textContent: number(n) }), i); }) : [el('li', { className: 'empty', textContent: none })]));
    };
    const known = { home: 'Home', 'check-in': 'Check-in', lifts: 'Lifts', app: 'The app', beta: 'Request beta access', support: 'Support', download: 'Download', privacy: 'Privacy', 'delete-account': 'Delete your account', phone: 'Phone', computer: 'Computer' };
    bars('sources', sources.map((s) => [s.source, s.visitors]), 'Nobody came from another website yet. Links opened from WhatsApp and typed addresses cannot be told apart.');
    bars('pages', pages.map((p) => [known[p.page], p.views]), 'No pages opened yet.');
    bars('devices', devices.map((d) => [known[d.device], d.visitors]), 'No visitors yet.');
    $('table').replaceChildren(...[...byDay].reverse().map((d) => el('tr', {}, el('th', { scope: 'row', textContent: dayName(d.day) }), ...[d.visitors, d.views, d.requests].map((n) => el('td', { textContent: number(n) })))));
  }
  $('ranges').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) busy(b, async () => { const next = Number(b.dataset.days), t = await admin('GET', '/traffic?days=' + next); days = next; showTraffic(t); say(''); });
  });

  function showSettings(now) {
    settings = now;
    $('app-link').value = now.appLink ?? '';
    for (const r of document.getElementsByName('who')) r.checked = (r.value === 'approved') === now.inviteOnly;
    if (!now.appLink) say('Before you approve anyone, save the app link at the bottom of this page.');
  }
  $('link-form').addEventListener('submit', (e) => {
    e.preventDefault();
    busy(e.submitter ?? e.target.querySelector('button'), async () => { settings = await admin('PUT', '/settings', { appLink: $('app-link').value.trim() }); $('app-link').value = settings.appLink; say('The app link is saved.'); $('message').scrollIntoView({ block: 'center' }); });
  });
  $('who').addEventListener('change', async (e) => {
    const inviteOnly = e.target.value === 'approved';
    $('who').disabled = true;
    try { settings = await admin('PUT', '/settings', { inviteOnly }); say(inviteOnly ? 'Only people you approve can create an account now.' : 'Anyone who has the app can create an account now.'); } catch (err) { showSettings(settings); say(why(err), true); } finally { $('who').disabled = false; }
  });

  // Coming back to the page shows what is new.
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || $('desk').hidden || Date.now() - last < 60000) return;
    last = Date.now();
    open().catch(() => {});
  });

  if (stored.get()) { say('Opening…'); $('email-form').hidden = true; open().catch((e) => { if (e.status === 401 || e.code === 'ADMIN_ONLY') signedOut(); else { $('email-form').hidden = false; say(why(e), true); } }); }
}
