/* The admin page of the website. Everything a visitor typed is shown as text, never as markup. */
{
  const API = 'https://soltejo-api.onrender.com/v1';
  const KEEP = 'soltejo-admin';
  const $ = (id) => document.getElementById(id);
  const { el, number, count, at, bars, figures } = show;
  const stored = { get: () => { try { return localStorage.getItem(KEEP); } catch { return memory; } }, set: (v) => { memory = v; try { if (v) localStorage.setItem(KEEP, v); else localStorage.removeItem(KEEP); } catch { /* storage is blocked: signed in until the page closes */ } } };
  let memory = null, access = null, requestId = null, tab = 'pending', messageTab = 'new', feedbackTab = 'open', days = 30, people = [], messages = [], feedback = [], gifts = [], wishes = [], gyms = { items: [], leads: [], waiting: 0 }, numbers = null, settings = {}, drafts = {};

  // ---- Talking to the server ----
  class Refused extends Error { constructor(status, code, details) { super(code); Object.assign(this, { status, code, details }); } }
  async function call(method, path, body, headers = {}) {
    const slow = setTimeout(() => say('Still waiting for the server. Your connection may be slow.'), 6000);
    let r;
    try {
      r = await fetch(API + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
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
  let fade = 0;
  const say = (text, bad = false) => {
    for (const m of [$('message'), $('signin-message')]) { m.textContent = text; m.classList.toggle('bad', bad); }
    // On the page itself the line lies over the bottom edge, so a good answer goes away by itself.
    clearTimeout(fade);
    if (text && !bad) fade = setTimeout(() => { $('message').textContent = ''; }, 10000);
  };
  // The same, beside the free Premium form: it is too far down the page for the line at the top to be seen.
  const tell = (text, bad = false) => { $('premium-message').textContent = text; $('premium-message').classList.toggle('bad', bad); };
  const wishSay = (text, bad = false) => { $('wish-message').textContent = text; $('wish-message').classList.toggle('bad', bad); };
  const splitSay = (text, bad = false) => { $('split-message').textContent = text; $('split-message').classList.toggle('bad', bad); };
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
    APP_LINK_MISSING: 'Save the app link first, under Settings.',
    RATE_LIMITED: 'Too many taps in a short time. Wait a minute and try again.',
    MEMBER_NOT_FOUND: 'No account uses that address. They need to sign in to the app once first, with exactly this address.',
    NOT_FOUND: 'That is no longer there.',
    VALIDATION_FAILED: 'The server did not accept that. Check it and try again.',
  })[e.code] ?? 'That did not work. Try again in a minute.';

  // ---- Signing in ----
  function signedOut(text = '', bad = false) {
    access = null; stored.set(null); people = []; messages = []; feedback = []; gifts = []; wishes = []; numbers = null; drafts = {}; gyms = { items: [], leads: [], waiting: 0 };
    for (const id of ['people', 'message-list', 'feedback-list', 'gym-list', 'lead-list', 'gyms-sum', 'wish-count', 'wish-list', 'premium-list', 'premium-known', 'todo', 'notes', 'figures', 'gym-figures', 'site-figures', 'use-table', 'use-chart', 'chart', 'plate', 'heat', 'steps', 'weeks', 'last-used', 'devices']) $(id).replaceChildren();
    $('premium-form').reset(); tell(''); wishSay(''); splitSay(''); $('table').replaceChildren();
    $('desk').hidden = true; $('signin').hidden = false; $('code-form').hidden = true; $('email-form').hidden = false;
    $('code').value = '';
    say(text, bad);
  }
  const busy = async (button, work, answer = say) => {
    if (button.disabled) return;
    button.disabled = true;
    try { await work(); } catch (e) { if (e.status === 401 && !$('desk').hidden) signedOut('You were signed out. Sign in again.'); else answer(e instanceof Refused ? why(e) : why({}), true); } finally { button.disabled = false; }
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
  /** A part that an older server does not have yet: the rest of the page still opens. */
  const maybe = (work) => work.catch((e) => { if (e.status === 404) return null; throw e; });
  async function open() {
    const [list, now, traffic, inbox, premium, places, written, overview] = await Promise.all([admin('GET', '/requests'), admin('GET', '/settings'), admin('GET', '/traffic?days=' + days), admin('GET', '/messages'), admin('GET', '/premium'), admin('GET', '/gyms'), maybe(admin('GET', '/feedback')), maybe(admin('GET', '/overview?days=' + days))]);
    try { localStorage.setItem('soltejo-own-visits', 'off'); } catch { /* storage is blocked */ }
    people = list.items; messages = inbox.items; feedback = written?.items ?? []; gyms = { leads: [], ...places };
    $('feedback').hidden = !written;
    const first = $('desk').hidden;
    $('signin').hidden = true; $('desk').hidden = false;
    say('');
    showSettings(now); showPeople(); showMessages(); showFeedback(); showGyms(); showGifts(premium); showPeriod(traffic, overview);
    if (first) go(location.hash.slice(1));
  }

  // ---- The parts of the page ----
  const VIEWS = ['overview', 'members', 'inbox', 'gyms', 'premium', 'website', 'settings'];
  // The emails link straight to messages and to requests for Premium.
  const INSIDE = { messages: 'inbox', feedback: 'inbox' };
  function go(name) {
    const view = INSIDE[name] ?? (VIEWS.includes(name) ? name : 'overview');
    for (const v of VIEWS) $(v).hidden = v !== view;
    for (const a of $('views').children) { if (a.hash === '#' + view) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'center' }); } else a.removeAttribute('aria-current'); }
    $('period').hidden = !['overview', 'members', 'website'].includes(view);
    if (INSIDE[name]) $(name).scrollIntoView(); else window.scrollTo(0, 0);
  }
  addEventListener('hashchange', () => {
    if ($('desk').hidden) return;
    say('');
    go(location.hash.slice(1));
    // The keyboard and a screen reader go on from the title of the new part.
    document.querySelector('.view:not([hidden]) h1').focus({ preventScroll: true });
  });
  /** What waits for an answer: beside the names of the parts, and as a list on the first one. */
  function showWaiting() {
    const open = feedback.filter((f) => f.status !== 'resolved');
    const here = { requests: people.filter((p) => p.status === 'pending').length, messages: messages.filter((m) => m.status === 'new').length, premium: wishes.length, owners: gyms.waiting, feedback: open.filter((f) => f.kind === 'feedback').length, complaints: open.filter((f) => f.kind === 'grievance').length };
    const badge = (id, n) => { $(id).textContent = n ? number(n) : ''; $(id).setAttribute('aria-label', n ? `${number(n)} waiting` : ''); };
    badge('badge-inbox', here.requests + here.messages + here.feedback + here.complaints); badge('badge-premium', here.premium); badge('badge-gyms', here.owners);
    show.waiting({ ...here, noLink: settings.appLink ? 0 : 1 }, numbers?.waiting);
  }
  function showPeriod(traffic, overview) {
    for (const b of $('ranges').children) b.setAttribute('aria-pressed', String(Number(b.dataset.days) === days));
    $('updated').textContent = `Updated ${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}.`;
    numbers = overview;
    for (const part of document.querySelectorAll('.numbers')) part.hidden = !overview;
    if (!overview) $('live').hidden = true;
    show.traffic(traffic);
    if (overview) { show.overview(overview, gyms.leads); show.members(overview); show.asked(overview.asked, days); show.healthList(overview.system); }
    else { $('headline').textContent = 'Overview'; $('lead').textContent = $('members-lead').textContent = 'The numbers about members appear here once the new server version is live.'; }
    showWaiting();
  }
  async function choose(next) {
    const [traffic, overview] = await Promise.all([admin('GET', '/traffic?days=' + next), maybe(admin('GET', '/overview?days=' + next))]);
    days = next;
    showPeriod(traffic, overview);
    say('');
  }
  $('ranges').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) busy(b, () => choose(Number(b.dataset.days))); });
  $('refresh').addEventListener('click', (e) => busy(e.currentTarget, open));

  function showPeople() {
    showWaiting();
    for (const b of $('tabs').children) {
      b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
      b.lastElementChild.textContent = number(people.filter((p) => p.status === b.dataset.tab).length);
    }
    const shown = people.filter((p) => p.status === tab);
    const none = { pending: 'New requests from the website appear here, and you get an email for each one.', approved: 'People you approve appear here.', declined: 'People you decline appear here. They are not told.' };
    $('people').replaceChildren(...(shown.length ? shown.map(person) : [el('li', { className: 'empty', textContent: none[tab] })]));
  }
  const button = (label, className, work, answer) => { const b = el('button', { type: 'button', className, textContent: label }); b.addEventListener('click', () => busy(b, () => work(b), answer)); return b; };
  // Asks once more on the button itself before anything is deleted or taken back.
  const twice = (label, question, className, work, answer) => button(label, className, async (b) => {
    if (b.dataset.sure !== 'yes') { b.dataset.sure = 'yes'; b.textContent = question; return; }
    await work();
  }, answer);
  const remover = (work) => twice('Delete', 'Delete for good?', 'link', work);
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
      if (!settings.appLink) { throw new Refused(409, 'APP_LINK_MISSING'); }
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
    showWaiting();
    for (const b of $('message-tabs').children) {
      b.setAttribute('aria-pressed', String(b.dataset.tab === messageTab));
      b.lastElementChild.textContent = number(messages.filter((m) => m.status === b.dataset.tab).length);
    }
    const shown = messages.filter((m) => m.status === messageTab);
    const none = { new: 'Questions and feedback from the support page appear here, and you get an email for each one.', done: 'Messages you mark as done appear here.' };
    $('message-list').replaceChildren(...(shown.length ? shown.map(message) : [el('li', { className: 'empty', textContent: none[messageTab] })]));
  }
  function reply(name, email, text) {
    const quote = text.length > 600 ? text.slice(0, 600) + '…' : text;
    const body = `Hi ${name},\n\n\n\nYou wrote:\n${quote}`;
    return el('a', { className: 'pill', textContent: 'Reply by email', href: `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Your message to Soltejo')}&body=${encodeURIComponent(body.replaceAll('\n', '\r\n'))}` });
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
      actions.push(reply(m.name, m.email, m.message));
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

  // ---- What members write inside the app ----
  const TOPICS = { bug: 'Something is broken', idea: 'Idea', confusing: 'Confusing', account: 'Account or login', privacy: 'Privacy', gym: 'Gym or check-in', workout: 'Workouts or plans', expert: 'An expert', payment: 'Charges or credits', other: 'Something else' };
  function showFeedback() {
    showWaiting();
    const part = (f) => (f.status === 'resolved' ? 'done' : 'open');
    for (const b of $('feedback-tabs').children) {
      b.setAttribute('aria-pressed', String(b.dataset.tab === feedbackTab));
      b.lastElementChild.textContent = number(feedback.filter((f) => part(f) === b.dataset.tab).length);
    }
    const shown = feedback.filter((f) => part(f) === feedbackTab);
    // Complaints first: they have a date to keep.
    shown.sort((a, b) => Number(b.kind === 'grievance') - Number(a.kind === 'grievance'));
    $('feedback-list').replaceChildren(...(shown.length ? shown.map(written) : [el('li', { className: 'empty', textContent: feedbackTab === 'open' ? 'Nothing is open. Members write to you in the app under Profile, Send feedback, and Profile, Complaints.' : 'What you answered or marked as done appears here.' })]));
  }
  function written(f) {
    const complaint = f.kind === 'grievance', who = f.name ?? f.email ?? 'A former member';
    const move = (body, words) => async () => { Object.assign(f, await admin('PUT', `/feedback/${f.id}`, body())); showFeedback(); say(words); };
    const lines = [el('b', { textContent: who }), el('p', { className: 'quiet', textContent: `${complaint ? `Complaint ${f.reference}` : 'Feedback'}${f.topic ? `, ${(TOPICS[f.topic] ?? f.topic).toLowerCase()}` : ''}. Sent ${at(f.createdAt)}.` }), el('p', { className: 'said', textContent: f.message })];
    if (f.email && f.name) lines.push(el('p', { textContent: f.email }));
    if (f.response) lines.push(el('p', { className: 'quiet', textContent: 'Your answer:' }), el('p', { className: 'said', textContent: f.response }));
    if (!complaint) return el('li', {}, el('div', {}, ...lines), el('div', { className: 'actions' }, ...(f.email ? [reply(who, f.email, f.message)] : []), f.status === 'resolved' ? button('Open again', 'pill dark', move(() => ({ status: 'open' }), `The feedback from ${who} is open again.`)) : button('Mark as done', 'pill dark', move(() => ({ status: 'resolved' }), `The feedback from ${who} is done.`))));
    if (f.status === 'resolved') return el('li', {}, el('div', {}, ...lines));
    const due = f.status === 'open' ? f.seenBy : f.answerBy, late = Date.parse(due) < Date.now();
    lines.push(el('p', { className: late ? 'bad' : '', textContent: `${f.status === 'open' ? 'Mark as seen' : 'Answer'} by ${at(due)}${late ? '. This date has passed' : ''}.` }));
    const box = el('textarea', { rows: 3, maxLength: 1000, id: `answer-${f.id}`, value: drafts[f.id] ?? '' });
    box.addEventListener('input', () => { drafts[f.id] = box.value; });
    const answer = el('div', { className: 'answer' }, el('label', { htmlFor: box.id, textContent: 'Your answer, which the member reads in the app' }), box,
      el('div', { className: 'actions' }, button('Send answer and close', 'pill', async () => {
        if (box.value.trim().length < 5) { box.focus(); say('Write an answer first.', true); return; }
        await move(() => ({ status: 'resolved', response: box.value }), `Your answer to ${who} is sent, and the complaint is closed.`)();
      }), ...(f.status === 'open' ? [button('Mark as seen', 'pill dark', move(() => ({ status: 'acknowledged' }), `${who} can see that you have read the complaint.`))] : [])));
    return el('li', { className: 'whole' }, el('div', {}, ...lines), answer);
  }
  $('feedback-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { feedbackTab = b.dataset.tab; showFeedback(); } });

  // ---- Registered gyms ----
  function showGyms() {
    const { items, waiting, activeDays, leads } = gyms;
    const joined = items.reduce((n, g) => n + g.joined, 0);
    const facts = [items.length ? `${count(items.length, 'gym is', 'gyms are')} registered, with ${count(joined, 'member')} on Soltejo.` : 'No gym is registered yet.'];
    if (waiting) facts.push(`${count(waiting, 'owner is', 'owners are')} waiting for your answer in the app, under Profile, Gym owners.`);
    $('gyms-sum').textContent = facts.join(' ');
    $('gyms-help').hidden = !items.length;
    $('gym-list').replaceChildren(...(items.length ? items.map((g) => gymRow(g, activeDays)) : [el('li', { className: 'empty', textContent: 'A gym appears here once you approve its owner in the app, under Profile, Gym owners.' })]));
    $('leads').hidden = !leads.length;
    bars('lead-list', leads.map((g) => ({ name: `${g.name}, ${g.area}`, n: g.savedBy, note: `${g.savedBy === 1 ? 'member saved it' : 'members saved it'}, ${count(g.visits, 'gym visit')} in the last ${activeDays} days.` })), '');
    const sum = (key) => items.reduce((n, g) => n + (g[key] ?? 0), 0);
    figures('gym-figures', [{ name: 'Registered gyms', n: items.length, say: waiting ? `${count(waiting, 'owner waits', 'owners wait')} for your answer.` : 'No owner is waiting.' }, { name: 'Members on Soltejo', n: joined, say: `${number(sum('active'))} opened the app in the last ${activeDays} days.` },
      { name: 'Memberships running', n: sum('paid'), say: `${number(sum('ended'))} ended and not renewed.` }, { name: 'Gym visits', n: sum('visits'), say: `In the last ${activeDays} days, at these gyms.` }]);
  }
  function gymRow(g, activeDays) {
    const more = [];
    if (g.joined) more.push(`${number(g.active)} of ${number(g.joined)} opened the app in the last ${activeDays} days.`);
    if (g.savedOnly) more.push(`${count(g.savedOnly, 'other person', 'other people')} saved this gym in the app but did not join it.`);
    if (g.visits !== undefined) more.push(`${count(g.visits, 'gym visit')} in the last ${activeDays} days.`);
    if (g.paid || g.ended) more.push(`${count(g.paid, 'membership runs', 'memberships run')} now${g.ended ? `, ${number(g.ended)} ended and not renewed` : ''}.`);
    if (g.byHand) more.push(`${count(g.byHand, 'person was', 'people were')} added by the owner without a Soltejo account.`);
    return el('li', {},
      el('div', {}, el('b', { textContent: g.name }), el('p', { textContent: `${g.area}. Registered ${lastDay(g.registeredAt)}.` }),
        el('p', {}, `Owner: ${g.owner.name}, `, el('a', { href: `tel:+91${g.owner.phone}`, textContent: g.owner.phone }), ...(g.ownerSeenAt ? [`. Last used the app ${at(g.ownerSeenAt)}.`] : [])),
        ...more.map((textContent) => el('p', { className: 'quiet', textContent }))),
      el('p', { className: 'tally' }, el('strong', { textContent: number(g.joined) }), g.joined === 1 ? 'member on Soltejo' : 'members on Soltejo'));
  }

  // ---- Free Premium ----
  const today = (add = 0) => new Date(Date.now() + 330 * 60000 + add * 86400000).toISOString().slice(0, 10);
  const lastDay = (iso) => new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' });
  const wishNames = { adaptivePlan: 'a plan that adapts', insights: 'muscle map and lift trends', mealPhoto: 'meal photos', mealPlans: 'meal plans', coach: 'unlimited questions to Tejo', themes: 'colour themes', gyms: 'more saved gyms', premium: 'all of Premium' };
  // Members who tapped the request button in the app. A yes opens all of Premium until the day above the list.
  function showWishes(waiting) {
    $('wish-count').textContent = waiting.length ? `${count(waiting.length, 'person asks', 'people ask')} for Premium` : 'Nobody is asking for Premium';
    $('wish-day').hidden = !waiting.length;
    $('wish-until').min = today(); $('wish-until').max = today(730);
    if (!$('wish-until').value) $('wish-until').value = today(180);
    $('wish-list').replaceChildren(...(waiting.length ? waiting.map(wish) : [el('li', { className: 'empty', textContent: 'When a member requests a Premium feature in the app, they appear here, and you get an email.' })]));
  }
  function wish(w) {
    const who = w.name ?? w.email ?? 'A member';
    const lines = [el('b', { textContent: who }), ...(w.name && w.email ? [el('p', { textContent: w.email })] : []),
      el('p', { textContent: `Wants: ${w.wishes.map((x) => wishNames[x] ?? x).join(', ')}.` }), el('p', { className: 'quiet', textContent: `Asked ${at(w.askedAt)}.` })];
    return el('li', {}, el('div', {}, ...lines), el('div', { className: 'actions' },
      button('Approve', 'pill', async () => {
        const until = $('wish-until').value;
        if (!until) { $('wish-until').focus(); wishSay('Choose the last day first.', true); return; }
        showGifts(await admin('POST', `/premium/requests/${w.id}/approve`, { until }));
        wishSay(`${who} has Premium until ${lastDay(until + 'T12:00:00+05:30')}, and is told in the app.`);
      }, wishSay),
      button('Decline', 'pill dark', async () => {
        showGifts(await admin('POST', `/premium/requests/${w.id}/decline`));
        wishSay(`${who} is declined. They are not told, and can ask again.`);
      }, wishSay)));
  }
  function showGifts({ items, requests = [] }) {
    gifts = items; wishes = requests;
    showWishes(requests);
    showWaiting();
    $('premium-until').min = today(); $('premium-until').max = today(730);
    if (!$('premium-until').value) $('premium-until').value = today(180);
    // Suggests the people whose request led to an account. Any other member's address can be typed.
    $('premium-known').replaceChildren(...people.filter((p) => p.joinedAt).map((p) => el('option', { value: p.email, label: p.name })));
    $('premium-count').textContent = gifts.length ? `${count(gifts.length, 'person has', 'people have')} free Premium` : 'Nobody has free Premium';
    $('premium-list').replaceChildren(...gifts.map(gift));
    $('premium-all').hidden = !gifts.length;
    $('premium-all').querySelector('button')?.remove();
    $('premium-all').append(twice('Take back all free Premium', `Take it back from ${count(gifts.length, 'person', 'people')}?`, 'pill dark', async () => {
      showGifts(await admin('POST', '/premium/remove-all'));
      tell('Nobody has free Premium any more.');
    }, tell));
  }
  function gift(g) {
    const who = g.name ?? g.email;
    const lines = [el('b', { textContent: who }), ...(g.name ? [el('p', { textContent: g.email })] : []), el('p', { className: 'quiet', textContent: `Until ${lastDay(g.until)}.` })];
    return el('li', {}, el('div', {}, ...lines), el('div', { className: 'actions' },
      button('Change last day', 'link', () => { $('premium-email').value = g.email; $('premium-until').value = new Date(Date.parse(g.until) + 330 * 60000).toISOString().slice(0, 10); $('premium-until').focus(); }),
      twice('Take back', 'Take it back?', 'pill dark', async () => { showGifts(await admin('POST', `/premium/${g.id}/remove`)); tell(`${who} is on the free plan again.`); }, tell)));
  }
  $('premium-form').addEventListener('submit', (e) => {
    e.preventDefault();
    busy(e.submitter ?? e.target.querySelector('button'), async () => {
      const email = $('premium-email').value.trim(), until = $('premium-until').value;
      showGifts(await admin('POST', '/premium', { email, until }));
      $('premium-email').value = '';
      tell(`${email} has Premium until ${lastDay(until + 'T12:00:00+05:30')}.`);
    }, tell);
  });

  function showSettings(now) {
    settings = now;
    $('app-link').value = now.appLink ?? '';
    $('app-runtime').value = now.appRuntime ?? '';
    for (const r of document.getElementsByName('who')) r.checked = (r.value === 'approved') === now.inviteOnly;
    for (const r of document.getElementsByName('split')) r.checked = (r.value === 'free') === now.premiumSplit;
    $('split-yes').hidden = true;
    showWaiting();
  }
  $('link-form').addEventListener('submit', (e) => {
    e.preventDefault();
    busy(e.submitter ?? e.target.querySelector('button'), async () => {
      const runtime = $('app-runtime').value.trim();
      showSettings(await admin('PUT', '/settings', { appLink: $('app-link').value.trim(), appRuntime: runtime ? Number(runtime) : null }));
      say(settings.appRuntime ? `Saved. Members with an app older than runtime ${settings.appRuntime} are asked to download this one.` : 'Saved. Nobody is asked to download it, because the runtime number is empty.');
    });
  });
  $('who').addEventListener('change', async (e) => {
    const inviteOnly = e.target.value === 'approved';
    $('who').disabled = true;
    try { settings = await admin('PUT', '/settings', { inviteOnly }); say(inviteOnly ? 'Only people you approve can create an account now.' : 'Anyone who has the app can create an account now.'); } catch (err) { showSettings(settings); say(why(err), true); } finally { $('who').disabled = false; }
  });

  // Starting the free plan takes features away from everyone without Premium, so it needs a second tap. Going back does not.
  async function saveSplit(premiumSplit) {
    $('split').disabled = true;
    try {
      showSettings(await admin('PUT', '/settings', { premiumSplit }));
      splitSay(premiumSplit ? 'The free plan has started. People without Premium have the free features only.' : 'Everyone can use everything again.');
    } catch (err) { showSettings(settings); splitSay(why(err), true); } finally { $('split').disabled = false; }
  }
  $('split').addEventListener('change', (e) => {
    const start = e.target.value === 'free' && !settings.premiumSplit;
    $('split-yes').hidden = !start;
    splitSay(start ? 'Nothing has changed yet.' : '');
    if (e.target.value === 'all' && settings.premiumSplit) saveSplit(false);
  });
  $('split-yes').addEventListener('click', () => saveSplit(true));

  // Steel light on the edge of the card under the pointer.
  if (matchMedia('(hover: hover)').matches) $('desk').addEventListener('pointermove', (e) => {
    const card = e.target.closest('.card'); if (!card) return;
    const r = card.getBoundingClientRect(); card.style.setProperty('--x', `${e.clientX - r.left}px`); card.style.setProperty('--y', `${e.clientY - r.top}px`);
  });

  // The numbers stay fresh while the page is open. Trouble is not reported here: the next tap says what is wrong.
  setInterval(() => { if (!document.hidden && !$('desk').hidden && !$('period').hidden && !document.activeElement?.matches('.area')) choose(days).catch(() => {}); }, 180000);

  // Coming back to the page shows what is new.
  let last = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || $('desk').hidden || Date.now() - last < 60000) return;
    last = Date.now();
    open().catch(() => {});
  });

  if (stored.get()) { say('Opening…'); $('email-form').hidden = true; open().catch((e) => { if (e.status === 401 || e.code === 'ADMIN_ONLY') signedOut(); else { $('email-form').hidden = false; say(why(e), true); } }); }
}
