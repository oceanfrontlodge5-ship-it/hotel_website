// Hotel guest feedback form: sends the message to the hotel team's Slack (#room_full) through a small AWS Lambda
// (form's data-endpoint). The "No issues" button and the thank-you screen link to the Google review form.
(() => {
  const form = document.getElementById('feedback-form');
  if (!form) return;

  const openedAt = Date.now();
  const field = id => document.getElementById(id);
  const message = field('fb-message');
  const messageError = field('fb-message-error');
  const room = field('fb-room');
  const roomError = field('fb-room-error');
  const status = field('feedback-status');
  const button = form.querySelector('button[type="submit"]');
  const PHONE = '(707) 465-5400';

  function showError(input, error, show) {
    error.hidden = !show;
    if (show) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  message.addEventListener('input', () => {
    if (message.value.trim()) showError(message, messageError, false);
  });
  room.addEventListener('input', () => showError(room, roomError, false));

  async function post(payload) {
    const response = await fetch(form.dataset.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      credentials: 'omit',
      cache: 'no-store',
    });
    let data = null;
    try { data = await response.json(); } catch (e) { /* not JSON: AWS throttling or a network page */ }
    return { status: response.status, data };
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    status.textContent = '';
    status.classList.remove('is-error');

    const roomValue = room.value.trim();
    const badRoom = roomValue !== '' && !/^[A-Za-z0-9 #-]{1,10}$/.test(roomValue);
    showError(room, roomError, badRoom);
    const noMessage = !message.value.trim();
    showError(message, messageError, noMessage);
    if (noMessage || badRoom) {
      (noMessage ? message : room).focus();
      return;
    }

    const payload = {
      message: message.value,
      room: roomValue,
      name: field('fb-name').value,
      contact: field('fb-contact').value,
      website: field('fb-website').value,
      t: Date.now() - openedAt,
    };

    button.disabled = true;
    button.textContent = 'Sending…';
    let result = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        result = await post(payload);
        // Retry once only when the server didn't answer for itself (busy or unreachable).
        if (result.status === 200 || (result.data && result.data.error)) break;
      } catch (e) {
        result = null;
      }
      if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 1500));
    }

    if (result && result.status === 200 && result.data && result.data.ok) {
      field('feedback-start').hidden = true;
      const thanks = field('feedback-thanks');
      thanks.hidden = false;
      thanks.focus({ preventScroll: true });
      window.scrollTo(0, 0);
      return;
    }

    button.disabled = false;
    button.textContent = 'Send feedback';
    status.classList.add('is-error');
    const code = result && result.data && result.data.error;
    if (code === 'rate_limited') {
      status.textContent = `We've already received several messages from you. Please call the front desk at ${PHONE}.`;
    } else if (code === 'bad_room') {
      showError(room, roomError, true);
      room.focus();
    } else if (code === 'too_long') {
      status.textContent = 'Your message is too long. Please shorten it a little and try again.';
    } else {
      status.textContent = `Sorry, your message didn't go through. Please try again, or call the front desk at ${PHONE}.`;
    }
  });
})();
