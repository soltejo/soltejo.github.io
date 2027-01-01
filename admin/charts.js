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

  // ---- Drawing ----
  const SVG = 'http://www.w3.org/2000/svg';
  const svg = (tag, props = {}, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); n.append(...kids); return n; };
  const icon = (name) => svg('svg', { class: 'icon', 'aria-hidden': 'true' }, svg('use', { href: '#i-' + name }));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** Counts up to the number once. The real number is there from the start for anyone who asked for less motion. */
  function rise(node, to) {
    const from = Number(node.dataset.n ?? 0);
    node.dataset.n = to;
    if (calm.matches || document.hidden || from === to) { node.textContent = number(to); return; }
    const t0 = performance.now();
    const step = (t) => {
      if (Number(node.dataset.n) !== to) return;
      const k = Math.min(1, Math.max(0, (t - t0) / 800));
      node.textContent = number(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** The difference with an arrow, and the words beside it: "9 more than the 30 days before". */
  function trend(now, before, days) {
    const d = now - before, way = d > 0 ? 'up' : 'down';
    return d ? [el('b', { className: 'chip ' + way }, icon(way), number(Math.abs(d))), el('span', { textContent: ` ${d > 0 ? 'more' : 'fewer'} than the ${days} days before` })] : [el('span', { textContent: change(now, before, days) })];
  }

  /** Rows of { name, n, note, gold }. The length is the share of `top`, or of the longest row. */
  function bars(id, rows, none, top = Math.max(1, ...rows.map((r) => r.n))) {
    $(id).replaceChildren(...(rows.length ? rows.map(({ name, n, note, gold }) => {
      const i = el('i', {}, el('i', { className: gold ? 'gold' : '' }));
      i.firstChild.style.width = `${(n / top) * 100}%`;
      return el('li', {}, el('span', { textContent: name }), el('strong', { textContent: number(n) }), i, ...(note ? [el('small', { textContent: note })] : []));
    }) : [el('li', { className: 'empty', textContent: none })]));
  }

  /** A curve through the points that never goes above or below them, so no day looks better than it was. */
  function curve(p) {
    if (p.length < 2) return p.length ? `M${p[0][0]} ${p[0][1]}` : '';
    const n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
    const f = (x) => x.toFixed(1);
    return p.slice(1).reduce((s, q, i) => { const w = (q[0] - p[i][0]) / 3; return `${s}C${f(p[i][0] + w)} ${f(p[i][1] + m[i] * w)} ${f(q[0] - w)} ${f(q[1] - m[i + 1] * w)} ${f(q[0])} ${f(q[1])}`; }, `M${f(p[0][0])} ${f(p[0][1])}`);
  }
  /** Round numbers for the lines behind a chart: at most 6 of them. */
  function ticks(most) {
    const step = [1, 2, 5, 10, 20, 25, 50].flatMap((x) => [x, x * 100, x * 10000]).sort((a, b) => a - b).find((x) => most / x <= 5) ?? Math.ceil(most / 5);
    const top = Math.max(1, Math.ceil(most / step));
    return Array.from({ length: top + 1 }, (_, i) => i * step);
  }

  const drawn = new Map();
  const watch = new ResizeObserver((all) => { for (const { target } of all) drawn.get(target)?.(); });
  /**
   * The large chart: one point a day. `parts` are the values of a day, the largest first; the second one is training and gold.
   * Pointing at a day, or reaching it with the arrow keys, shows its numbers; otherwise the line below says `rest`.
   */
  function area(ids, list, names, parts, rest, line) {
    const box = $(ids.chart), most = Math.max(0, ...list.map((d) => parts(d)[0])), scale = ticks(most), top = scale.at(-1);
    let at = -1, fresh = true, width = 0;
    // The line draws itself once for each period, not again when the same one is refreshed.
    const period = `${list[0].day} ${list.length}`, move = !calm.matches && box.dataset.period !== period;
    const tip = el('div', { className: 'tip', hidden: true }), say = (text) => { $(ids.readout).textContent = text; };
    function draw() {
      const W = Math.round(box.clientWidth), H = Math.round(box.clientHeight);
      if (!W || (W === width && !fresh)) return;
      width = W;
      const L = 8 + 8 * String(number(top)).length, R = 10, T = 12, B = 26, x = (i) => L + ((W - L - R) * i) / Math.max(1, list.length - 1), y = (v) => T + (H - T - B) * (1 - v / top);
      const s = svg('svg', { width: W, height: H, 'aria-hidden': 'true' }), defs = svg('defs');
      const fade = (id, css) => svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: 0, class: css }), svg('stop', { offset: 1, class: css + ' none' }));
      defs.append(fade(ids.chart + '-0', 'steel-stop'), fade(ids.chart + '-1', 'gold-stop'));
      s.append(defs, ...scale.flatMap((v) => [svg('line', { class: 'rule', x1: L, x2: W - R, y1: y(v), y2: y(v) }), svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, number(v))]));
      const dates = Math.min(list.length, W < 480 ? 3 : list.length === 7 ? 7 : 6);
      for (let k = 0; k < dates; k++) { const i = Math.round((k * (list.length - 1)) / (dates - 1)); s.append(svg('text', { x: x(i), y: H - 6, 'text-anchor': k === 0 ? 'start' : k === dates - 1 ? 'end' : 'middle' }, i === list.length - 1 ? 'Today' : dayName(list[i].day, { day: 'numeric', month: 'short' }))); }
      names.forEach((_, k) => {
        const points = list.map((d, i) => [x(i), y(parts(d)[k])]), path = curve(points), css = k ? 'gold' : 'steel';
        s.append(svg('path', { class: 'fill ' + css, d: `${path}L${x(list.length - 1)} ${y(0)}L${L} ${y(0)}Z`, fill: `url(#${ids.chart}-${k})` }), svg('path', { class: `line ${css}${fresh && move ? ' draw' : ''}`, d: path, pathLength: 1 }));
        s.append(svg('circle', { class: 'end ' + css, cx: points.at(-1)[0], cy: points.at(-1)[1], r: 4 }));
      });
      const hair = svg('g', { class: 'hair', visibility: 'hidden' }, svg('line', { y1: T, y2: y(0) }), ...names.map((_, k) => svg('circle', { class: k ? 'gold' : 'steel', r: 5 })));
      s.append(hair);
      box.replaceChildren(s, tip);
      fresh = false; box.dataset.period = period; at = -1; tip.hidden = true;
      const show = (i) => {
        at = i; const d = list[i], v = parts(d);
        hair.setAttribute('visibility', 'visible'); hair.setAttribute('transform', `translate(${x(i)} 0)`);
        v.forEach((n, k) => hair.children[k + 1].setAttribute('cy', y(n)));
        tip.replaceChildren(el('b', { textContent: dayName(d.day) }), ...names.map((name, k) => el('span', { className: k ? 'gold' : 'steel' }, name, el('strong', { textContent: number(v[k]) }))));
        tip.hidden = false;
        tip.style.left = `${Math.min(W - tip.offsetWidth - 4, Math.max(4, x(i) + (x(i) > W / 2 ? -tip.offsetWidth - 14 : 14)))}px`;
        say(line(d));
      };
      const hide = () => { at = -1; tip.hidden = true; hair.setAttribute('visibility', 'hidden'); say(rest); };
      box.onpointermove = box.onpointerdown = (e) => { const i = Math.round(((e.clientX - box.getBoundingClientRect().left - L) / (W - L - R)) * (list.length - 1)); show(Math.min(list.length - 1, Math.max(0, i))); };
      box.onpointerleave = (e) => { if (e.pointerType === 'mouse') hide(); };
      box.onblur = hide;
      box.onkeydown = (e) => {
        const to = { ArrowLeft: at < 0 ? list.length - 1 : at - 1, ArrowRight: at < 0 ? 0 : at + 1, Home: 0, End: list.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault(); show(Math.min(list.length - 1, Math.max(0, to)));
      };
    }
    say(rest);
    drawn.set(box, draw); watch.observe(box); draw();
  }

  /** The small line at the bottom of a number. Decoration beside the words, so it is hidden from a screen reader. */
  function spark(values, gold) {
    const most = Math.max(1, ...values), low = Math.min(...values) === most ? 0 : Math.min(...values), p = values.map((v, i) => [(i * 200) / Math.max(1, values.length - 1), 46 - 40 * ((v - low) / (most - low || 1))]), path = curve(p);
    return svg('svg', { class: 'spark ' + (gold ? 'gold' : 'steel'), viewBox: '0 0 200 48', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('path', { class: 'fill', d: `${path}L200 48L0 48Z` }), svg('path', { class: 'line', d: path }));
  }
  /** Cards of { name, n, say, line, gold }. `say` is a text, or the two parts of trend(). */
  function figures(id, list) {
    const old = new Map([...$(id).querySelectorAll('strong')].map((n) => [n.dataset.name, n.dataset.n]));
    $(id).replaceChildren(...list.map(({ name, n, say = '', line, gold }) => {
      const big = el('strong'); big.dataset.name = name; if (old.has(name)) big.dataset.n = old.get(name);
      rise(big, n);
      return el('div', { className: 'card' }, el('dt', { textContent: name }), el('dd', {}, big), el('dd', { className: 'note' }, ...[say].flat()), ...(line?.length > 1 ? [spark(line, gold)] : []));
    }));
  }

  /** The part of everyone who trained, as gold loaded on a steel weight plate. */
  function plate(id, part, all) {
    const share = all ? part / all : 0, C = 2 * Math.PI * 82, s = svg('svg', { viewBox: '0 0 220 220', role: 'img', 'aria-label': `${number(part)} of ${number(all)} trained` });
    const disc = svg('radialGradient', { id: 'plate-disc' }, svg('stop', { offset: '30%', class: 'disc-a' }), svg('stop', { offset: '100%', class: 'disc-b' }));
    const word = svg('path', { id: 'plate-word', d: 'M110 110m-60 0a60 60 0 1 1 120 0a60 60 0 1 1 -120 0' });
    s.append(svg('defs', {}, disc, word), svg('circle', { cx: 110, cy: 110, r: 104, fill: 'url(#plate-disc)' }), ...[104, 95, 69, 50].map((r) => svg('circle', { class: 'groove', cx: 110, cy: 110, r })), svg('circle', { class: 'track', cx: 110, cy: 110, r: 82 }));
    const arc = svg('circle', { class: 'load', cx: 110, cy: 110, r: 82, 'stroke-dasharray': `${C * share} ${C}`, transform: 'rotate(-90 110 110)' });
    if (share) s.append(arc);
    s.append(svg('text', { class: 'stamp' }, svg('textPath', { href: '#plate-word', startOffset: '4%' }, 'SOLTEJO')), svg('text', { class: 'stamp' }, svg('textPath', { href: '#plate-word', startOffset: '54%' }, 'SOLTEJO')), svg('text', { class: 'share', x: 110, y: 123, 'text-anchor': 'middle' }, `${Math.round(share * 100)}%`));
    const same = $(id).dataset.share === `${part}/${all}`;
    $(id).dataset.share = `${part}/${all}`;
    $(id).replaceChildren(s);
    if (share && !same && !calm.matches) arc.animate([{ strokeDasharray: `0 ${C}` }, { strokeDasharray: `${C * share} ${C}` }], { duration: 1100, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  /** A ring of up to 3 parts { name, n, note }, with the numbers written beside it. */
  function ring(id, rows, none) {
    const all = rows.reduce((n, r) => n + r.n, 0), C = 2 * Math.PI * 62;
    if (!all) { $(id).replaceChildren(el('p', { className: 'quiet', textContent: none })); return; }
    let from = 0; const gap = rows.filter((r) => r.n).length > 1 ? 3 : 0;
    const s = svg('svg', { viewBox: '0 0 150 150', 'aria-hidden': 'true' });
    rows.forEach((r, k) => { const len = (r.n / all) * C; if (r.n) s.append(svg('circle', { class: 'part p' + k, cx: 75, cy: 75, r: 62, 'stroke-dasharray': `${Math.max(1, len - gap)} ${C}`, 'stroke-dashoffset': -from, transform: 'rotate(-90 75 75)' })); from += len; });
    s.append(svg('text', { x: 75, y: 86, 'text-anchor': 'middle' }, number(all)));
    $(id).replaceChildren(s, el('ul', {}, ...rows.map((r, k) => el('li', { className: 'p' + k }, el('span', { textContent: r.name }), el('strong', { textContent: number(r.n) }), ...(r.note ? [el('small', { textContent: r.note })] : [])))));
  }

  // ---- Overview ----
  const DID = { workouts: ['Workouts', 'workout'], checkIns: ['Gym check-ins', 'visit'], food: ['Food log', 'food', 'foods'], water: ['Water', 'drink'], tejo: ['Questions to Tejo', 'question'], body: ['Body measurements', 'measurement'], recovery: ['Recovery check', 'check'] };
  const link = (text, to, mark) => { const kids = [...(mark === undefined ? [] : [el('strong', {}, typeof mark === 'number' ? number(mark) : icon(mark))]), el('span', { textContent: text })]; return el('li', {}, to ? el('a', { href: '#' + to }, ...kids, icon('open')) : el('div', {}, ...kids)); };

  /** Everything that waits for an answer. `here` is counted from the lists on this page, `inApp` comes with the numbers. */
  function waiting(here, inApp) {
    const rows = [
      [here.complaints, 'complaint needs an answer', 'complaints need an answer', 'feedback'],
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
    const list = rows.map(([n, one, many, to]) => link(n === 1 ? one : many, to, n));
    if (here.noLink) list.unshift(link('The app link is missing, so nobody you approve can download the app.', 'settings', 'alert'));
    $('todo').replaceChildren(...(list.length ? list : [el('li', { className: 'empty', textContent: 'Nothing. Requests, messages and complaints appear here, and most of them also reach you by email.' })]));
  }

  /** What stands out in the numbers, at most 5 sentences. Trouble with the server comes first. */
  function notes(o, leads) {
    const list = [], { steps } = o.people, used = o.did.filter((d) => d.people);
    for (const h of health(o.system)) if (h.bad) list.push([`${h.name}: ${h.text}`, 'settings', 'alert']);
    const noProfile = steps.joined - steps.setUp, noWorkout = steps.setUp - steps.trained;
    if (noProfile) list.push([`${count(noProfile, 'member has', 'members have')} an account but never finished the profile.`, 'members', 'members']);
    if (noWorkout) list.push([`${count(noWorkout, 'member has', 'members have')} a finished profile but no saved workout yet.`, 'members', 'gyms']);
    const whole = o.weeks.filter((w) => w.joined && w.back[0] !== null), joined = whole.reduce((n, w) => n + w.joined, 0);
    if (joined) list.push([`${number(whole.reduce((n, w) => n + w.back[0], 0))} of the last ${count(joined, 'new member', 'new members')} came back a week after joining.`, 'members', 'refresh']);
    if (used.length) list.push([`${DID[used[0].what][0]}: used by the most people, ${number(used[0].people)}.`, 'members', 'premium']);
    const less = o.did.filter((d) => d.peopleBefore >= 3 && d.people < d.peopleBefore).sort((a, b) => (b.peopleBefore - b.people) - (a.peopleBefore - a.people))[0];
    if (less) list.push([`${DID[less.what][0]}: ${count(less.people, 'person', 'people')} now, ${number(less.peopleBefore)} in the ${o.period.days} days before.`, 'members', 'down']);
    if (leads[0]?.savedBy) list.push([`${leads[0].name} is saved by ${count(leads[0].savedBy, 'member')} and is not registered yet.`, 'gyms', 'gyms']);
    $('notes').replaceChildren(...(list.length ? list.slice(0, 6).map(([text, to, mark]) => link(text, to, mark)) : [el('li', { className: 'empty', textContent: 'Nothing stands out yet. This fills up as members use the app.' })]));
  }

  function overview(o, leads) {
    const { days: n } = o.period, { used, trained } = o.totals, was = o.totalsBefore, did = (what) => o.did.find((d) => d.what === what);
    const now = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }));
    $('headline').textContent = now < 12 ? 'Good morning' : now < 17 ? 'Good afternoon' : 'Good evening';
    $('lead').textContent = used ? `${count(used, 'person', 'people')} used Soltejo in the last ${n} days. ${trained ? `${number(trained)} of them saved a workout.` : 'No workout was saved.'}` : `Nobody used Soltejo in the last ${n} days.`;
    const line = (d) => `${dayName(d.day)}: ${count(d.used, 'person', 'people')} used the app, ${number(d.trained)} trained.`;
    const best = o.days.reduce((a, d) => (d.used > a.used ? d : a));
    area({ chart: 'use-chart', readout: 'use-readout' }, o.days, ['Used the app', 'Trained'], (d) => [d.used, d.trained], best.used ? `The busiest day was ${line(best)}` : 'No use in this period yet.', line);
    // An older server does not send these lines yet: then the cards have the number only.
    const per = (key) => (o.days[0][key] === undefined ? undefined : o.days.map((d) => d[key]));
    const joined = per('joined'), before = o.people.total - (joined ?? []).reduce((a, k) => a + k, 0);
    const figure = (name, what) => ({ name, n: did(what).times, say: trend(did(what).times, did(what).timesBefore, n), line: per(what === 'workouts' ? 'workouts' : 'visits'), gold: true });
    figures('figures', [
      { name: 'Members in all', n: o.people.total, say: `${number(o.people.lastUsed.week)} used the app in the last 7 days.`, line: joined?.map((_, i) => before + joined.slice(0, i + 1).reduce((a, k) => a + k, 0)) },
      { name: 'New members', n: o.people.new, say: trend(o.people.new, o.people.newBefore, n), line: joined },
      figure('Workouts saved', 'workouts'), figure('Gym visits', 'checkIns')]);
    rise($('use-total'), used); $('use-change').replaceChildren(...trend(used, was.used, n));
    plate('plate', trained, used);
    $('plate-say').textContent = used ? `${number(trained)} of the ${count(used, 'person', 'people')} who used the app in the last ${n} days saved a workout.` : `Nobody used the app in the last ${n} days.`;
    heat(o.times, n);
    $('live').hidden = o.live === undefined;
    if (o.live !== undefined) { $('live').textContent = o.live ? `${count(o.live, 'person', 'people')} in the app now` : 'Nobody in the app right now'; $('live').classList.toggle('on', o.live > 0); }
    $('use-table').replaceChildren(...[...o.days].reverse().map((d) => el('tr', {}, el('th', { scope: 'row', textContent: dayName(d.day) }), el('td', { textContent: number(d.used) }), el('td', { textContent: number(d.trained) }))));
    notes(o, leads);
  }

  const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  /** When workouts start: a field for every hour of every day of the week. */
  function heat({ hours, weekdays, grid }, n) {
    const peak = (a) => a.indexOf(Math.max(...a)), any = hours.some(Boolean);
    $('times-say').textContent = any ? `Most workouts in the last ${n} days start between ${hour(peak(hours))} and ${hour((peak(hours) + 1) % 24)}. The busiest day is ${WEEK[peak(weekdays)]}.` : `No workouts in the last ${n} days.`;
    $('heat').hidden = !any || !grid; $('heat-readout').hidden = $('heat').hidden;
    if ($('heat').hidden) return;
    const most = Math.max(...grid.flat()), rest = 'Brighter gold means more workouts. Point at a field to see how many.';
    const mark = (text, css = '') => el('span', { className: css, textContent: text });
    $('heat').replaceChildren(...grid.flatMap((row, d) => [mark(WEEK[d].slice(0, 3)), ...row.map((k, h) => { const i = el('i'); i.dataset.level = k ? Math.max(1, Math.ceil((k / most) * 5)) : 0; i.dataset.say = `${WEEK[d]}, ${hour(h)} to ${hour((h + 1) % 24)}: ${count(k, 'workout')}.`; return i; })]),
      mark(''), ...[0, 6, 12, 18].map((h) => mark(hour(h), 'hour')));
    $('heat-readout').textContent = rest;
    $('heat').onpointerover = $('heat').onpointerdown = (e) => { $('heat-readout').textContent = e.target.dataset.say ?? rest; };
    $('heat').onpointerleave = (e) => { if (e.pointerType === 'mouse') $('heat-readout').textContent = rest; };
  }

  // ---- Members ----
  function members(o) {
    const { total, new: fresh, steps, lastUsed } = o.people, { days: n } = o.period;
    $('members-lead').textContent = `${count(total, 'member')} in all. ${fresh ? `${number(fresh)} joined in the last ${n} days.` : `Nobody new in the last ${n} days.`}`;
    const path = [['Created an account', steps.joined], ['Finished their profile', steps.setUp], ['Saved a first workout', steps.trained], ['Saved 3 workouts', steps.three], ['Saved 10 workouts', steps.ten]];
    const lost = path.map(([, k], i) => (i ? path[i - 1][1] - k : 0)), worst = lost.slice(0, 4).indexOf(Math.max(...lost.slice(0, 4)));
    $('steps-say').textContent = lost[worst] ? `All members so far. Most are lost between “${path[worst - 1][0].toLowerCase()}” and “${path[worst][0].toLowerCase()}”.` : 'All members so far.';
    // Each step is drawn from its own height down to the height of the next one.
    const top = Math.max(1, steps.joined), y = (k) => 50 - 48 * (k / top);
    $('steps').replaceChildren(...path.map(([name, k], i) => {
      const next = path[i + 1]?.[1] ?? k, a = y(k), b = y(next), gold = i > 1 ? ' gold' : '';
      const bar = el('i', { className: 'flat' + gold }); bar.style.width = `${(k / top) * 100}%`;
      return el('li', {}, el('strong', { textContent: number(k) }), el('span', { textContent: name }), el('small', { textContent: i ? `${Math.round((k / top) * 100)}% of all members` : 'Everyone' }),
        svg('svg', { class: 'flow' + gold, viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('path', { d: `M0 ${a}C55 ${a} 45 ${b} 100 ${b}L100 ${100 - b}C45 ${100 - b} 55 ${100 - a} 0 ${100 - a}Z` })), bar,
        el('small', { className: 'lost', textContent: lost[i] ? `${number(lost[i])} did not get this far${i > 2 ? ' yet' : ''}` : '' }));
    }));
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
    ring('last-used', [{ name: 'In the last 7 days', n: lastUsed.week }, { name: '8 to 30 days ago', n: lastUsed.month }, { name: 'Longer ago', n: lastUsed.longer, note: lastUsed.longer ? 'These members have probably stopped.' : '' }], 'No members yet.');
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
    const C = 2 * Math.PI * 30, s = svg('svg', { viewBox: '0 0 72 72', 'aria-hidden': 'true', class: h.bad ? 'dial bad' : 'dial' }, svg('circle', { class: 'track', cx: 36, cy: 36, r: 30 }));
    if (h.share) s.append(svg('circle', { class: 'load', cx: 36, cy: 36, r: 30, 'stroke-dasharray': `${Math.max(2, Math.min(1, h.share) * C)} ${C}`, transform: 'rotate(-90 36 36)' }));
    s.append(svg('text', { x: 36, y: 42, 'text-anchor': 'middle' }, h.share === undefined ? number(system.errors.serverErrors) : `${Math.round(h.share * 100)}%`));
    return el('li', {}, s, el('div', {}, el('b', { textContent: h.name }), el('p', { className: h.bad ? 'bad' : '', textContent: `${h.state}. ${h.text}` }), el('p', { className: 'quiet', textContent: h.help })));
  }));

  // ---- Website ----
  function asked({ asked: a, approved, joined }, n) {
    bars('asked-steps', [{ name: 'Asked for the beta', n: a }, { name: 'Approved by you', n: approved }, { name: 'Created an account', n: joined, note: approved > joined ? `${count(approved - joined, 'approved person has', 'approved people have')} not opened the app yet. You can send the link again in the Inbox.` : '' }], '', Math.max(1, a));
    if (!a) $('asked-steps').replaceChildren(el('li', { className: 'empty', textContent: `Nobody asked in the last ${n} days.` }));
  }
  const PAGES = { home: 'Home', 'check-in': 'Check-in', lifts: 'Lifts', app: 'The app', beta: 'Request beta access', support: 'Support', download: 'Download', privacy: 'Privacy', 'delete-account': 'Delete your account', phone: 'Phone', computer: 'Computer' };
  function traffic({ days: byDay, totals, pages, sources, devices }) {
    figures('site-figures', [
      { name: 'Visitors', n: totals.visitors, say: `In the last ${byDay.length} days.`, line: byDay.map((d) => d.visitors) }, { name: 'Visitors today', n: byDay.at(-1).visitors, say: 'Since midnight.' },
      { name: 'Pages opened', n: totals.views, say: totals.visitors ? `About ${(totals.views / totals.visitors).toFixed(1).replace('.0', '')} for each visitor.` : '', line: byDay.map((d) => d.views) }, { name: 'Requests for access', n: totals.requests, say: 'People who asked for the beta.', line: byDay.map((d) => d.requests) }]);
    $('website-lead').textContent = totals.visitors ? `${count(totals.visitors, 'visitor')} in the last ${byDay.length} days, and ${count(totals.requests, 'request')} for the beta.` : `No visitors in the last ${byDay.length} days.`;
    const line = (d) => `${dayName(d.day)}: ${count(d.visitors, 'visitor')}, ${count(d.views, 'page')} opened, ${count(d.requests, 'request')}.`;
    const best = byDay.reduce((a, d) => (d.visitors > a.visitors ? d : a));
    area({ chart: 'chart', readout: 'readout' }, byDay, ['Visitors'], (d) => [d.visitors], best.visitors ? `The busiest day was ${line(best)}` : 'No visits in this period yet.', line);
    bars('sources', sources.map((s) => ({ name: s.source, n: s.visitors })), 'Nobody came from another website yet. Links opened from WhatsApp and typed addresses cannot be told apart.');
    bars('pages', pages.map((p) => ({ name: PAGES[p.page], n: p.views })), 'No pages opened yet.');
    ring('devices', devices.map((d) => ({ name: PAGES[d.device], n: d.visitors })), 'No visitors yet.');
    $('table').replaceChildren(...[...byDay].reverse().map((d) => el('tr', {}, el('th', { scope: 'row', textContent: dayName(d.day) }), ...[d.visitors, d.views, d.requests].map((n) => el('td', { textContent: number(n) })))));
  }

  return { el, number, count, at, dayName, icon, bars, figures, waiting, overview, members, healthList, asked, traffic };
})();
