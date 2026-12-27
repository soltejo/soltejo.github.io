/* The two forms of the website: "Request beta access" and "Write to us". data-send on the form is the address on the server. */
{
  const form = document.querySelector('form[data-send]'), done = form.parentElement.querySelector('.sent');
  const note = form.querySelector('[data-note]'), button = form.querySelector('button'), label = button.textContent, usual = note.textContent;
  const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };

  // Parts that belong to one choice: data-when shows them, data-required-when makes the field necessary.
  const choose = () => {
    const chosen = [...form.querySelectorAll('[type="radio"]:checked')].map((r) => r.value);
    for (const el of form.querySelectorAll('[data-when]')) el.hidden = !chosen.includes(el.dataset.when);
    for (const el of form.querySelectorAll('[data-required-when]')) el.required = chosen.includes(el.dataset.requiredWhen);
  };
  form.addEventListener('change', choose);
  choose();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const body = Object.fromEntries(new FormData(form)), email = body.email.trim();
    button.disabled = true;
    button.textContent = 'Sending…';
    say(usual);
    // The free server sleeps when nobody uses it, and the first message wakes it.
    const slow = setTimeout(() => say('The server is waking up. This can take up to a minute.'), 4000);
    try {
      const r = await fetch(SOLTEJO_API + form.dataset.send, {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(90000), body: JSON.stringify(body),
      });
      if (r.ok) {
        done.querySelector('[data-email]').textContent = email;
        for (const el of done.querySelectorAll('[data-if-email]')) el.hidden = !email;
        for (const el of done.querySelectorAll('[data-if-no-email]')) el.hidden = !!email;
        form.hidden = true;
        done.hidden = false;
        done.focus();
        return;
      }
      say(r.status === 400 ? 'Something is missing or mistyped. Check each field, then send it again.'
        : r.status === 429 ? 'Too many messages came in just now. Try again in ten minutes.'
        : 'The server could not save this. Try again in a minute.', true);
    } catch {
      say('This did not reach the server. Check your connection and send it again.', true);
    } finally {
      clearTimeout(slow);
      button.disabled = false;
      button.textContent = label;
    }
  });
}
