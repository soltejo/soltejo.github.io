/* The bar on the home page: slide to check in, and a gold plate goes on. The page reads well without this file. */
{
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

  // Addresses from when the whole site was one page.
  const moved = { '#request': '/beta/', '#check-in': '/check-in/', '#lifts': '/lifts/', '#app': '/app/', '#ranks': '/app/#ranks', '#privacy': '/privacy/', '#questions': '/support/' }[location.hash];
  if (moved) location.replace(moved);
}
