/* The two things a visitor can do on the home page: load the bar, and pick a lift. The page reads well without this file. */
{
  // People ask for access until release.json says the download is open to everyone.
  fetch('release.json', { cache: 'no-store' }).then((r) => r.ok ? r.json() : null).then((rel) => {
    if (!rel || rel.open !== true) return;
    for (const a of document.querySelectorAll('[data-open]')) { a.textContent = a.dataset.open; a.href = 'download/'; }
    for (const el of document.querySelectorAll('.when-soon')) el.hidden = true;
    for (const el of document.querySelectorAll('.when-open')) el.hidden = false;
  }).catch(() => {});

  const $ = (id) => document.getElementById(id);
  const GOAL = 5;

  // The bar. It arrives with four plates, so one slide completes the week.
  const plates = [...document.querySelectorAll('.stage .plate')];
  const handle = $('handle'), slide = $('slide'), label = document.querySelector('.slide-label');
  let on = GOAL - 1;
  const show = () => plates.forEach((p, i) => p.classList.toggle('off', i >= on));
  const say = () => {
    const full = on === GOAL;
    $('status').innerHTML = full ? '<strong>Week complete</strong> 5 of 5 visits' : `<strong>${on} of ${GOAL}</strong> visits this week`;
    slide.hidden = full;
    $('again').hidden = !full;
    $('hint').textContent = full ? 'Five verified visits, five gold plates. The bar starts empty every Monday.' : 'Try it. In the app, this is how a gym visit begins.';
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) show();
  else {
    plates.forEach((p) => p.classList.add('off'));
    Promise.all(plates.map((p) => p.decode().catch(() => {}))).then(() => {
      for (let i = 0; i < on; i++) setTimeout(() => plates[i].classList.remove('off'), 200 + i * 190);
    });
  }

  const home = () => { handle.value = 0; label.style.opacity = 1; };
  const checkIn = () => {
    if (on >= GOAL) return;
    const typed = document.activeElement === handle;
    on += 1; show(); say(); home();
    if (on === GOAL && typed) $('again').focus({ preventScroll: true });
  };
  const release = () => { if (Number(handle.value) > 85) checkIn(); else home(); };
  handle.addEventListener('input', () => { label.style.opacity = Math.max(0, 1 - handle.value / 45); });
  handle.addEventListener('change', release);
  handle.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); checkIn(); } });
  $('again').addEventListener('click', () => { on = 0; show(); say(); home(); handle.focus({ preventScroll: true }); });

  // The lifts. Regions and their places are written by distribution/home-page/pack.py from the app's own exercise catalogue.
  const { lifts, pieces } = JSON.parse($('lift-data').textContent);
  const names = $('names'), sides = { front: $('front'), back: $('back') };
  const drawn = {};
  const gold = (side, region) => {
    const key = side + '-' + region;
    if (!drawn[key]) {
      const [left, top, width] = pieces[key], img = new Image();
      img.className = 'gold'; img.alt = ''; img.src = 'assets/home/body/' + key + '.webp';
      img.style.cssText = `left:${left}%;top:${top}%;width:${width}%`;
      sides[side].append(img); drawn[key] = img;
    }
    return drawn[key];
  };
  const list = (words) => words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1];
  const first = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const pick = (id) => {
    const lift = lifts[id];
    for (const b of names.children) b.setAttribute('aria-pressed', String(b.dataset.lift === id));
    for (const end of ['start', 'end']) { const im = $('pose-' + end); im.src = `assets/home/lifts/${id}-${end}.webp`; im.alt = `${lift.name}, ${end} position`; }
    const lit = {};
    for (const side of ['front', 'back']) {
      for (const [r] of lift.works) if (pieces[side + '-' + r]) lit[side + '-' + r] = 1;
      for (const [r] of lift.helps) if (pieces[side + '-' + r]) lit[side + '-' + r] = 0.34;
    }
    for (const key of Object.keys(lit)) gold(...key.split(/-(.*)/).slice(0, 2));
    requestAnimationFrame(() => { for (const key of Object.keys(drawn)) drawn[key].style.opacity = lit[key] || 0; });
    const works = lift.works.map((r) => r[1]), helps = lift.helps.map((r) => r[1]), strong = document.createElement('strong');
    strong.textContent = first(list(works));
    $('works').replaceChildren(strong, ` ${works.length > 1 || /s$/.test(works[0]) ? 'do' : 'does'} the work.` + (helps.length ? ` ${first(list(helps))} help${helps.length > 1 || /s$/.test(helps[0]) ? '' : 's'}.` : ''));
  };
  names.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(b.dataset.lift); });
  pick('back-squat');
}
