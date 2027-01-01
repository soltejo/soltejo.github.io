/* The words, numbers and charts of the admin page. Nothing here talks to the server: admin.js hands it the answers. */
const show = (() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const number = (n) => n.toLocaleString('en-IN');
  const count = (n, one, many = one + 's') => `${number(n)} ${n === 1 ? one : many}`;
  const dayName = (day, opt = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-IN', { timeZone: 'UTC', ...opt });
  const at = (iso) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const hour = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
  const size = (bytes) => bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1).replace('.0', '')} GB` : `${number(Math.round(bytes / 1024 ** 2))} MB`;
  /** "9 more than the 30 days before": the difference in words, so nobody has to work out a percentage of 4 people. */
  const change = (now, before, days) => now === before ? `The same as the ${days} days before.` : `${number(Math.abs(now - before))} ${now > before ? 'more' : 'fewer'} than the ${days} days before.`;

  /** Rows of { name, n, note, gold }. The length is the share of `top`, or of the longest row. */
  function bars(id, rows, none, top = Math.max(1, ...rows.map((r) => r.n))) {
    $(id).replaceChildren(...(rows.length ? rows.map(({ name, n, note, gold }) => {
      const i = el('i', { className: gold ? 'gold' : '' });
      i.style.width = `${(n / top) * 100}%`;
      return el('li', {}, el('span', { textContent: name }), el('span', { textContent: number(n) }), i, ...(note ? [el('small', { textContent: note })] : []));
    }) : [el('li', { className: 'empty', textContent: none })]));
  }

  /**
   * One column a day. `parts` are the heights of a day, the back one first. Pointing at a day, or reaching it with the keyboard,
   * writes it out in the line below the chart; otherwise that line says `rest`.
   */
  function days(ids, list, parts, line, rest) {
    const most = Math.max(...list.map((d) => parts(d)[0]));
    $(ids.readout).textContent = rest;
    const columns = list.map((d) => {
      const b = el('button', { type: 'button' }, ...parts(d).map((n, k) => {
        const i = el('i', { className: k ? 'gold' : '' });
        i.style.height = most ? `${(n / most) * 100}%` : '0';
        if (n) i.style.minHeight = '3px';
        return i;
      }));
      b.setAttribute('aria-label', line(d));
      for (const on of ['mouseenter', 'focus', 'click']) b.addEventListener(on, () => { $(ids.readout).textContent = line(d); });
      return b;
    });
    $(ids.chart).replaceChildren(...(most ? [el('div', { className: 'top' }, el('span', { textContent: number(most) }))] : []), ...columns);
    $(ids.chart).onmouseleave = () => { $(ids.readout).textContent = rest; };
    $(ids.first).textContent = dayName(list[0].day, { day: 'numeric', month: 'short' });
  }

  /** Small columns without buttons: the sentence above them says what matters. */
  function columns(id, values, label) {
    const most = Math.max(1, ...values);
    $(id).replaceChildren(...values.map((n, k) => {
      const i = el('i', { className: 'gold' }); i.style.height = `${(n / most) * 100}%`;
      if (n) i.style.minHeight = '3px';
      return el('span', { title: `${label(k)}: ${count(n, 'workout')}` }, i);
    }));
  }

  // ---- Overview ----
  const DID = { workouts: ['Workouts', 'workout'], checkIns: ['Gym check-ins', 'visit'], food: ['Food log', 'food', 'foods'], water: ['Water', 'drink'], tejo: ['Questions to Tejo', 'question'], body: ['Body measurements', 'measurement'], recovery: ['Recovery check', 'check'] };
  const link = (text, to) => el('li', {}, to ? el('a', { href: '#' + to }, el('span', { textContent: text }), el('b', { textContent: 'Open' })) : text);

  /** Everything that waits for an answer. `here` is counted from the lists on this page, `inApp` comes with the numbers. */
  function waiting(here, inApp) {
    const rows = [
      [here.complaints, 'complaint from a member needs an answer', 'complaints from members need an answer', 'feedback'],
      [here.requests, 'person asks for the beta', 'people ask for the beta', 'inbox'],
      [here.premium, 'person asks for Premium', 'people ask for Premium', 'premium'],
      [here.messages, 'new message from the website', 'new messages from the website', 'messages'],
      [here.feedback, 'member wrote feedback in the app', 'members wrote feedback in the app', 'feedback'],
      [here.owners, 'gym owner waits for your answer. Answer in the app: Profile, Gym owners.', 'gym owners wait for your answer. Answer in the app: Profile, Gym owners.'],
      [inApp?.experts, 'expert waits to be checked. Answer in the app: Profile, Expert verification.', 'experts wait to be checked. Answer in the app: Profile, Expert verification.'],
      [inApp?.expertReports, 'report about an expert. Answer in the app: Profile, Expert verification.', 'reports about experts. Answer in the app: Profile, Expert verification.'],
      [inApp?.memberReports, 'report about a member. Answer in the app: Profile, Reports about members.', 'reports about members. Answer in the app: Profile, Reports about members.'],
      [inApp?.gymReports, 'member says a gym is wrong on the map or in the list.', 'members say a gym is wrong on the map or in the list.'],
    ].filter(([n]) => n);
    const list = rows.map(([n, one, many, to]) => link(count(n, one, many), to));
    if (here.noLink) list.unshift(link('The app link is missing, so nobody you approve can download the app.', 'settings'));
    $('todo').replaceChildren(...(list.length ? list : [el('li', { className: 'empty', textContent: 'Nothing. Requests, messages and complaints appear here, and most of them also reach you by email.' })]));
  }

  /** What stands out in the numbers, at most 5 sentences. Trouble with the server comes first. */
  function notes(o, leads) {
    const list = [], { steps } = o.people, used = o.did.filter((d) => d.people);
    for (const h of health(o.system)) if (h.bad) list.push([`${h.name}: ${h.text}`, 'settings']);
    const noProfile = steps.joined - steps.setUp, noWorkout = steps.setUp - steps.trained;
    if (noProfile) list.push([`${count(noProfile, 'member has', 'members have')} an account but never finished the profile.`, 'members']);
    if (noWorkout) list.push([`${count(noWorkout, 'member has', 'members have')} a finished profile but no saved workout yet.`, 'members']);
    const whole = o.weeks.filter((w) => w.joined && w.back[0] !== null), joined = whole.reduce((n, w) => n + w.joined, 0);
    if (joined) list.push([`${number(whole.reduce((n, w) => n + w.back[0], 0))} of the last ${count(joined, 'new member', 'new members')} came back a week after joining.`, 'members']);
    if (used.length) list.push([`${DID[used[0].what][0]}: used by the most people, ${number(used[0].people)}.`, 'members']);
    const less = o.did.filter((d) => d.peopleBefore >= 3 && d.people < d.peopleBefore).sort((a, b) => (b.peopleBefore - b.people) - (a.peopleBefore - a.people))[0];
    if (less) list.push([`${DID[less.what][0]}: ${count(less.people, 'person', 'people')} now, ${number(less.peopleBefore)} in the ${o.period.days} days before.`, 'members']);
    if (leads[0]?.savedBy) list.push([`${leads[0].name} is saved by ${count(leads[0].savedBy, 'member')} and is not registered yet.`, 'gyms']);
    $('notes').replaceChildren(...(list.length ? list.slice(0, 6).map(([text, to]) => link(text, to)) : [el('li', { className: 'empty', textContent: 'Nothing stands out yet. This fills up as members use the app.' })]));
  }

  function overview(o, leads) {
    const { days: n } = o.period, { used, trained } = o.totals, was = o.totalsBefore, did = (what) => o.did.find((d) => d.what === what);
    $('headline').textContent = used ? `${count(used, 'person', 'people')} used Soltejo in the last ${n} days` : `Nobody used Soltejo in the last ${n} days`;
    $('lead').textContent = `${change(used, was.used, n)} ${trained ? `${number(trained)} of them saved a workout.` : 'No workout was saved.'}`;
    const line = (d) => `${dayName(d.day)}: ${count(d.used, 'person', 'people')} used the app, ${number(d.trained)} trained.`;
    const best = o.days.reduce((a, d) => (d.used > a.used ? d : a));
    days({ chart: 'use-chart', readout: 'use-readout', first: 'use-first' }, o.days, (d) => [d.used, d.trained], line, best.used ? `The busiest day was ${line(best)}` : 'No use in this period yet.');
    const figure = (name, value, say) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: number(value) }), el('dd', { className: 'note', textContent: say }));
    $('figures').replaceChildren(
      figure('Members in all', o.people.total, `${number(o.people.lastUsed.week)} used the app in the last 7 days.`),
      figure('New members', o.people.new, change(o.people.new, o.people.newBefore, n)),
      figure('Workouts saved', did('workouts').times, change(did('workouts').times, did('workouts').timesBefore, n)),
      figure('Gym visits', did('checkIns').times, change(did('checkIns').times, did('checkIns').timesBefore, n)));
    $('use-table').replaceChildren(...[...o.days].reverse().map((d) => el('tr', {}, el('th', { scope: 'row', textContent: dayName(d.day) }), el('td', { textContent: number(d.used) }), el('td', { textContent: number(d.trained) }))));
    notes(o, leads);
  }

  // ---- Members ----
  function members(o) {
    const { total, new: fresh, steps, lastUsed } = o.people, { days: n } = o.period;
    $('members-lead').textContent = `${count(total, 'member')} in all. ${fresh ? `${number(fresh)} joined in the last ${n} days.` : `Nobody new in the last ${n} days.`}`;
    const path = [['Created an account', steps.joined], ['Finished their profile', steps.setUp], ['Saved a first workout', steps.trained], ['Saved 3 workouts', steps.three], ['Saved 10 workouts', steps.ten]];
    const lost = path.map(([, k], i) => (i ? path[i - 1][1] - k : 0)), worst = lost.slice(0, 4).indexOf(Math.max(...lost.slice(0, 4)));
    $('steps-say').textContent = lost[worst] ? `All members so far. Most are lost between “${path[worst - 1][0].toLowerCase()}” and “${path[worst][0].toLowerCase()}”.` : 'All members so far.';
    bars('steps', path.map(([name, k], i) => ({ name, n: k, gold: i > 1, note: lost[i] ? `${number(lost[i])} did not get this far${i > 2 ? ' yet' : ''}.` : '' })), '', Math.max(1, steps.joined));
    $('weeks').replaceChildren(...[...o.weeks].reverse().map((w) => el('tr', {}, el('th', { scope: 'row', textContent: dayName(w.week, { day: 'numeric', month: 'short' }) }), el('td', { textContent: number(w.joined) }),
      ...w.back.map((k) => {
        if (!w.joined) return el('td', { className: 'later', textContent: '' });
        if (k === null) return el('td', { className: 'later', textContent: 'Later' });
        const td = el('td', { textContent: `${number(k)} of ${number(w.joined)}` });
        td.dataset.share = String(Math.round((k / w.joined) * 4));
        return td;
      }))));
    $('did-say').textContent = `How many people used each part in the last ${n} days.`;
    bars('did', o.did.map((d) => {
      const [name, one, many] = DID[d.what];
      return { name, n: d.people, gold: d.what === 'workouts' || d.what === 'checkIns', note: d.people || d.peopleBefore ? `${count(d.times, one, many)}. ${d.people === d.peopleBefore ? 'As many people as' : `${count(Math.abs(d.people - d.peopleBefore), 'person', 'people')} ${d.people > d.peopleBefore ? 'more' : 'fewer'} than`} in the ${n} days before.` : 'Not used yet.' };
    }), '', Math.max(1, o.totals.used, ...o.did.map((d) => d.people)));
    const { hours, weekdays } = o.times, week = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], peak = (a) => a.indexOf(Math.max(...a));
    $('times-say').textContent = hours.some(Boolean) ? `Most workouts in the last ${n} days start between ${hour(peak(hours))} and ${hour((peak(hours) + 1) % 24)}. The busiest day is ${week[peak(weekdays)]}.` : `No workouts in the last ${n} days.`;
    $('hours').closest('.pair').hidden = !hours.some(Boolean);
    columns('hours', hours, hour); columns('weekdays', weekdays, (d) => week[d]);
    bars('last-used', [{ name: 'In the last 7 days', n: lastUsed.week }, { name: '8 to 30 days ago', n: lastUsed.month }, { name: 'Longer ago', n: lastUsed.longer, note: lastUsed.longer ? 'These members have probably stopped.' : '' }], '', Math.max(1, total));
    bars('versions', o.versions.map((v) => ({ name: v.version === 'unknown' ? 'Not known' : v.version, n: v.users })), 'Nobody used the app in the last 30 days.');
  }

  // ---- Health ----
  function health({ loginCodes, database, errors }) {
    const level = (share) => (share >= 0.9 ? 'Almost full' : share >= 0.7 ? 'Filling up' : 'Good');
    const list = [];
    if (loginCodes.limit) list.push({ name: 'Login codes', state: level(loginCodes.used / loginCodes.limit), share: loginCodes.used / loginCodes.limit, text: `${number(loginCodes.used)} of ${number(loginCodes.limit)} sent in the last 24 hours.`, help: 'When all are used, nobody new can sign in until the next day.' });
    list.push({ name: 'Database', state: level(database.bytes / database.limit), share: database.bytes / database.limit, text: `${size(database.bytes)} of ${size(database.limit)} used.`, help: 'The limit of the free plan. When it is full, the app can’t save anything.' });
    list.push({ name: 'Server errors', state: errors.serverErrors ? 'Look into it' : 'Good', text: errors.serverErrors ? `${count(errors.serverErrors, 'error')} since ${at(errors.since)}, the last one ${at(errors.lastServerErrorAt)}.` : `None since ${at(errors.since)}.`, help: 'Counted from the last time the server started.' });
    return list.map((h) => ({ ...h, bad: h.state !== 'Good' }));
  }
  const healthList = (system) => $('health-list').replaceChildren(...health(system).map((h) => {
    const bar = el('i', { className: 'meter' }, el('i'));
    if (h.share !== undefined) bar.firstChild.style.width = `${Math.min(100, Math.max(h.share ? 1 : 0, h.share * 100))}%`;
    return el('li', {}, el('div', {}, el('b', { textContent: h.name }), el('p', { textContent: h.text }), ...(h.share === undefined ? [] : [bar]), el('p', { className: 'quiet', textContent: h.help })), el('p', { className: h.bad ? 'state bad' : 'state', textContent: h.state }));
  }));

  // ---- Website ----
  function asked({ asked: a, approved, joined }, n) {
    bars('asked-steps', [{ name: 'Asked for the beta', n: a }, { name: 'Approved by you', n: approved }, { name: 'Created an account', n: joined, note: approved > joined ? `${count(approved - joined, 'approved person has', 'approved people have')} not opened the app yet. You can send the link again in the Inbox.` : '' }], '', Math.max(1, a));
    if (!a) $('asked-steps').replaceChildren(el('li', { className: 'empty', textContent: `Nobody asked in the last ${n} days.` }));
  }
  const PAGES = { home: 'Home', 'check-in': 'Check-in', lifts: 'Lifts', app: 'The app', beta: 'Request beta access', support: 'Support', download: 'Download', privacy: 'Privacy', 'delete-account': 'Delete your account', phone: 'Phone', computer: 'Computer' };
  function traffic({ days: byDay, totals, pages, sources, devices }) {
    $('t-visitors').textContent = number(totals.visitors);
    $('t-today').textContent = number(byDay.at(-1).visitors);
    $('t-views').textContent = number(totals.views);
    $('t-requests').textContent = number(totals.requests);
    $('website-lead').textContent = totals.visitors ? `${count(totals.visitors, 'visitor')} in the last ${byDay.length} days, and ${count(totals.requests, 'request')} for the beta.` : `No visitors in the last ${byDay.length} days.`;
    const line = (d) => `${dayName(d.day)}: ${count(d.visitors, 'visitor')}, ${count(d.views, 'page')} opened, ${count(d.requests, 'request')}.`;
    const best = byDay.reduce((a, d) => (d.visitors > a.visitors ? d : a));
    days({ chart: 'chart', readout: 'readout', first: 'first-day' }, byDay, (d) => [d.visitors], line, best.visitors ? `The busiest day was ${line(best)}` : 'No visits in this period yet.');
    bars('sources', sources.map((s) => ({ name: s.source, n: s.visitors })), 'Nobody came from another website yet. Links opened from WhatsApp and typed addresses cannot be told apart.');
    bars('pages', pages.map((p) => ({ name: PAGES[p.page], n: p.views })), 'No pages opened yet.');
    bars('devices', devices.map((d) => ({ name: PAGES[d.device], n: d.visitors })), 'No visitors yet.');
    $('table').replaceChildren(...[...byDay].reverse().map((d) => el('tr', {}, el('th', { scope: 'row', textContent: dayName(d.day) }), ...[d.visitors, d.views, d.requests].map((n) => el('td', { textContent: number(n) })))));
  }

  return { el, number, count, at, dayName, waiting, overview, members, healthList, asked, traffic };
})();
