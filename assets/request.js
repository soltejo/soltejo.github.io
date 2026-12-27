/* "Request beta access" on the home page. */
{
  const form = document.getElementById('request-form'), note = document.getElementById('request-note');
  const button = form.querySelector('button'), done = document.getElementById('request-done');
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
  const usual = note.textContent;

  form.addEventListener('change', () => {
    document.getElementById('no-iphone').hidden = form.elements.phone.value !== 'iphone';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const f = form.elements;
    button.disabled = true;
    button.textContent = 'Sending…';
    say(usual);
    // The free server sleeps when nobody uses it, and the first request wakes it.
    const slow = setTimeout(() => say('The server is waking up. This can take up to a minute.'), 4000);
    try {
      const r = await fetch(SOLTEJO_API + '/site/beta-requests', {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(90000),
        body: JSON.stringify({ name: f.name.value, email: f.email.value, phone: f.phone.value, note: f.note.value, website: f.website.value }),
      });
      if (r.ok) {
        document.getElementById('request-email').textContent = f.email.value.trim();
        form.hidden = true;
        done.hidden = false;
        done.focus();
        return;
      }
      say(r.status === 400 ? 'Check your name and email address, then send it again.'
        : r.status === 429 ? 'Too many requests came in just now. Try again in ten minutes.'
        : 'The server could not save your request. Try again in a minute.', true);
    } catch {
      say('Your request did not reach the server. Check your connection and send it again.', true);
    } finally {
      clearTimeout(slow);
      button.disabled = false;
      button.textContent = 'Request beta access';
    }
  });
}
