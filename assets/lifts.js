/* The lifts page: pick a lift, and the muscles that do the work light up. The page shows the back squat without this file. */
{
  const $ = (id) => document.getElementById(id);

  // The lifts. Regions and their places are written by distribution/home-page/pack.py from the app's own exercise catalogue.
  const { lifts, pieces } = JSON.parse($('lift-data').textContent);
  const names = $('names'), sides = { front: $('front'), back: $('back') };
  const drawn = {};
  const gold = (side, region) => {
    const key = side + '-' + region;
    if (!drawn[key]) {
      const [left, top, width] = pieces[key], img = new Image();
      img.className = 'gold'; img.alt = ''; img.src = '/assets/home/body/' + key + '.webp';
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
    for (const end of ['start', 'end']) { const im = $('pose-' + end); im.src = `/assets/home/lifts/${id}-${end}.webp`; im.alt = `${lift.name}, ${end} position`; }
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
