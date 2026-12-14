(() => {
  const timezone = document.getElementById('ChooseTimeZone');
  if (!timezone?.querySelector('#ParticipantTimeZone')) return;

  function timeField(prefix, title, label) {
    return `<div class="w2m-calendar-time-field">
      <label for="w2m-${prefix}-hours">${title}</label>
      <span class="w2m-calendar-time-input">
        <input id="w2m-${prefix}-hours" type="text" inputmode="numeric" placeholder="HH" maxlength="2"
          aria-label="${label} available time, hours" aria-describedby="w2m-time-help w2m-sync-error" autocomplete="off">
        <span aria-hidden="true">:</span>
        <input id="w2m-${prefix}-minutes" type="text" inputmode="numeric" placeholder="MM" maxlength="2"
          aria-label="${label} available time, minutes" aria-describedby="w2m-time-help w2m-sync-error" autocomplete="off">
      </span>
    </div>`;
  }

  const form = document.createElement('form');
  form.className = 'w2m-calendar-form';
  form.noValidate = true;
  form.innerHTML = `
    <fieldset>
      <legend>Calendar</legend>
      <label class="w2m-calendar-provider">
        <input type="radio" name="w2m-calendar-provider" value="google" checked>
        <span class="w2m-calendar-provider-face">
          <svg class="w2m-calendar-logo" viewBox="0 0 32 32" aria-hidden="true">
            <path fill="#fff" d="M6 6h20v20H6z"/>
            <path fill="#4285f4" d="M6 2h20v6H6zM2 6h6v20H2zM8 24h16v6H8z"/>
            <path fill="#34a853" d="M24 8h6v16h-6z"/>
            <path fill="#fbbc04" d="m24 24 6-6v6l-6 6z"/>
            <path fill="#ea4335" d="M2 2h6v6H2z"/>
            <text x="16" y="21" text-anchor="middle" font-family="Arial" font-size="13" font-weight="bold" fill="#4285f4">31</text>
          </svg>
          <span>Google Calendar</span>
        </span>
      </label>
    </fieldset>
    <fieldset class="w2m-calendar-hours">
      <legend>Preferred hours <span>(optional)</span></legend>
      ${timeField('earliest', 'From', 'Earliest')}
      <span class="w2m-calendar-time-separator">–</span>
      ${timeField('latest', 'To', 'Latest')}
    </fieldset>
    <button type="submit" class="w2m-calendar-sync">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6.5 6.5a7 7 0 0 1 11.4 1.6L20 12M4 12l2.1 3.9a7 7 0 0 0 11.4 1.6"/></svg>
      <span aria-live="polite">Sync calendar</span>
    </button>`;
  const messages = document.createElement('div');
  messages.className = 'w2m-calendar-messages';
  messages.innerHTML = `
    <p id="w2m-time-help" class="w2m-calendar-help">Use 24-hour time, e.g. 09:00–17:00, or leave blank. Sync checks busy times on your primary Google Calendar.</p>
    <p id="w2m-sync-error" class="w2m-calendar-error" role="alert" hidden></p>`;
  const results = document.createElement('div');
  results.className = 'w2m-calendar-results';
  results.innerHTML = `
    <div class="w2m-calendar-status" role="status" hidden>
      <strong id="w2m-calendar-results-title">Available Slots</strong>
      <div class="w2m-calendar-ranges" tabindex="0" aria-labelledby="w2m-calendar-results-title" role="region"></div>
    </div>`;
  const setup = document.createElement('div');
  setup.className = 'w2m-calendar-setup';
  const row = document.createElement('div');
  row.className = 'w2m-calendar-row';
  timezone.before(setup);
  timezone.classList.add('w2m-calendar-timezone');
  row.append(timezone, form, results);
  setup.append(row, messages);

  const button = form.querySelector('button');
  const label = button.querySelector('span');
  const error = messages.querySelector('.w2m-calendar-error');
  const help = messages.querySelector('.w2m-calendar-help');
  const hoursHelp = help.textContent;
  const status = results.querySelector('.w2m-calendar-status');
  const rangesList = results.querySelector('.w2m-calendar-ranges');
  const slotLength = 15 * 60 * 1000;

  const fields = ['earliest', 'latest'].map(prefix => {
    const hours = form.querySelector('#w2m-' + prefix + '-hours');
    const minutes = form.querySelector('#w2m-' + prefix + '-minutes');
    for (const input of [hours, minutes]) {
      input.addEventListener('input', event => {
        input.value = input.value.replace(/\D/g, '').slice(0, 2);
        if (input === hours && input.value.length === 2 && !event.inputType?.startsWith('delete')) {
          minutes.focus();
          minutes.select();
        }
      });
      input.addEventListener('blur', () => {
        if (input.value.length === 1) input.value = input.value.padStart(2, '0');
      });
      input.addEventListener('paste', event => {
        const match = /^(\d{1,2}):?(\d{2})$/.exec(event.clipboardData.getData('text').trim());
        if (!match) return;
        event.preventDefault();
        hours.value = match[1].padStart(2, '0');
        minutes.value = match[2];
        minutes.focus();
        minutes.select();
        resetStatus();
      });
    }
    minutes.addEventListener('keydown', event => {
      if (event.key !== 'Backspace' || minutes.value) return;
      event.preventDefault();
      hours.focus();
      hours.select();
    });
    return { hours, minutes };
  });

  function resetStatus() {
    label.textContent = 'Sync calendar';
    error.hidden = status.hidden = true;
    help.textContent = hoursHelp;
  }

  function readTime({ hours, minutes }) {
    if (!hours.value && !minutes.value) return null;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hours.value + ':' + minutes.value)) {
      throw new Error('Enter a valid 24-hour time in HH:MM format, such as 09:00 or 17:30.');
    }
    return Number(hours.value) * 60 + Number(minutes.value);
  }

  function readGrid() {
    const zone = document.getElementById('ParticipantTimeZone')?.value;
    const cells = [...document.querySelectorAll('#YouGrid [id^="YouTime"][data-time][onmousedown]')]
      .filter(cell => cell.getClientRects().length);
    if (!cells.length) {
      throw new Error('Sign in to this When2meet event before syncing your calendar.');
    }
    const starts = [...new Set(cells.map(cell => Number(cell.dataset.time) * 1000))].sort((a, b) => a - b);
    if (starts.some(start => !(new Date(start).getUTCFullYear() >= 1980))) {
      throw new Error('Calendar sync needs a When2meet event with specific dates.');
    }
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
    const day = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });
    return { anchor: cells[0], starts, zone, clock, day };
  }

  function withinHours(start, clock, from, to) {
    const minuteOfDay = date => {
      const [hours, minutes] = clock.format(date).split(':').map(Number);
      return hours * 60 + minutes;
    };
    const first = minuteOfDay(start);
    const last = minuteOfDay(start + slotLength - 1);
    return (from === null || (first >= from && last >= from))
      && (to === null || (first < to && last < to));
  }

  function showFreeSlots(starts, clock, day) {
    const days = new Map();
    for (const start of starts) {
      const date = day.format(start);
      if (!days.has(date)) days.set(date, []);
      const ranges = days.get(date);
      const previous = ranges.at(-1);
      if (previous?.end === start) previous.end += slotLength;
      else ranges.push({ start, end: start + slotLength });
    }
    const entries = Array.from(days, ([date, ranges]) => {
      const entry = document.createElement('div');
      entry.textContent = date + ' · ' + ranges.map(
        ({ start, end }) => clock.format(start) + '–' + clock.format(end)
      ).join(', ');
      return entry;
    });
    rangesList.replaceChildren(...(entries.length ? entries : ['No free times match these hours.']));
    rangesList.scrollLeft = 0;
    status.hidden = false;
  }

  function fillWhen2meet(starts, zone) {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const onResult = event => {
        const result = event.data;
        if (event.source !== window || event.origin !== location.origin
          || result?.type !== 'w2m-calendar-fill-result' || result.id !== id) return;
        clearTimeout(timeout);
        window.removeEventListener('message', onResult);
        if (result.ok === true) resolve();
        else reject(new Error(result.error || 'Could not fill the When2meet grid.'));
      };
      const timeout = setTimeout(() => {
        window.removeEventListener('message', onResult);
        reject(new Error('When2meet did not finish filling. Review the green slots before trying again.'));
      }, (starts.length + 1) * 15000);
      window.addEventListener('message', onResult);
      window.postMessage({
        type: 'w2m-calendar-fill', id, zone, times: starts.map(start => start / 1000)
      }, location.origin);
    });
  }

  form.addEventListener('input', resetStatus);
  timezone.addEventListener('change', () => {
    status.hidden = error.hidden = true;
    help.textContent = hoursHelp;
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    resetStatus();
    let grid, eligible;
    try {
      grid = readGrid();
      const [from, to] = fields.map(readTime);
      if (from !== null && to !== null && from >= to) {
        throw new Error('The earliest time must be before the latest time.');
      }
      eligible = grid.starts.filter(start => withinHours(start, grid.clock, from, to));
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
      return;
    }
    if (!eligible.length) {
      showFreeSlots([], grid.clock, grid.day);
      return;
    }

    form.setAttribute('aria-busy', 'true');
    for (const control of form.elements) control.disabled = true;
    label.textContent = 'Syncing…';
    try {
      const result = await chrome.runtime.sendMessage({
        type: 'w2m-calendar-freebusy',
        start: grid.starts[0],
        end: grid.starts.at(-1) + slotLength
      });
      if (!grid.anchor.isConnected || document.getElementById('ParticipantTimeZone')?.value !== grid.zone) {
        throw new Error('The When2meet grid changed. Click Sync calendar to check it again.');
      }
      if (!Array.isArray(result?.busy)) {
        throw new Error(result?.error ?? 'Could not check Google Calendar. Reload the extension and try again.');
      }
      const free = eligible.filter(start => !result.busy.some(
        ([from, to]) => start < to && start + slotLength > from
      ));
      if (free.length) {
        label.textContent = 'Filling availability…';
        await fillWhen2meet(free, grid.zone);
        help.textContent = 'Review the green slots and drag across any you don’t want to offer.';
      }
      showFreeSlots(free, grid.clock, grid.day);
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
    } finally {
      form.removeAttribute('aria-busy');
      for (const control of form.elements) control.disabled = false;
      label.textContent = 'Sync calendar';
    }
  });
})();
