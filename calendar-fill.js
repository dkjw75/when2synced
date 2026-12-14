(() => {
  let filling = false;

  window.addEventListener('message', async event => {
    const request = event.data;
    if (event.source !== window || event.origin !== location.origin
      || request?.type !== 'w2m-calendar-fill' || typeof request.id !== 'string') return;
    const reply = result => window.postMessage({
      type: 'w2m-calendar-fill-result', id: request.id, ...result
    }, location.origin);
    if (filling) {
      reply({ error: 'Calendar availability is already being filled.' });
      return;
    }
    filling = true;
    try {
      await fillSlots(request.times, request.zone);
      reply({ ok: true });
    } catch (error) {
      reply({ error: error.message });
    } finally {
      filling = false;
    }
  });

  async function fillSlots(times, zone) {
    const grid = document.getElementById('YouGrid');
    if (!grid || !Array.isArray(times) || !Array.isArray(window.TimeOfSlot)
      || !Array.isArray(window.AvailableAtSlot) || !window.UserID
      || typeof window.SelectStop !== 'function') {
      throw new Error('Sign in to this When2meet event before filling availability.');
    }
    const participant = window.UserID;
    const belongsToSameGrid = () => grid.isConnected && window.UserID === participant
      && document.getElementById('ParticipantTimeZone')?.value === zone;
    if (!belongsToSameGrid() || window.IsMouseDown) {
      throw new Error('Finish editing the grid, then click Sync calendar again.');
    }

    const indices = new Map(window.TimeOfSlot.map((time, index) => [Number(time), index]));
    const slots = [...new Set(times)].map(time => {
      const cell = document.getElementById('YouTime' + time);
      const index = indices.get(time);
      if (!Number.isSafeInteger(time) || !cell || !grid.contains(cell)
        || !cell.getClientRects().length || !Array.isArray(window.AvailableAtSlot[index])) {
        throw new Error('The When2meet grid changed. Click Sync calendar to check it again.');
      }
      return { cell, time, index, col: Number(cell.dataset.col), row: Number(cell.dataset.row) };
    });
    const selected = slot => window.AvailableAtSlot[slot.index]?.includes(participant);
    const pending = slots.filter(slot => !selected(slot)).sort((a, b) => a.col - b.col || a.row - b.row);
    const runs = [];
    for (const slot of pending) {
      const run = runs.at(-1);
      const previous = run?.at(-1);
      if (previous?.col === slot.col && previous.row + 1 === slot.row
        && previous.time + 900 === slot.time) run.push(slot);
      else runs.push([slot]);
    }

    const wasInert = grid.inert;
    grid.inert = true;
    try {
      for (const run of runs) {
        if (!belongsToSameGrid() || !run.every(slot => grid.contains(slot.cell)) || selected(run[0])) {
          throw new Error('The grid changed during sync. Review the green slots before trying again.');
        }
        await selectAndSave(run[0].cell, run.at(-1).cell);
        if (!run.every(selected)) {
          throw new Error('Some slots could not be filled. Review the green slots before trying again.');
        }
      }
    } finally {
      grid.inert = wasInert;
    }
  }

  async function selectAndSave(first, last) {
    const mouse = (type, buttons) => new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons });
    first.dispatchEvent(mouse('mousedown', 1));
    if (last !== first) last.dispatchEvent(mouse('mouseover', 1));

    // Capture the promise from the native mouseup handler and let the page
    // send its own request. The request includes the full availability state,
    // so the next drag must wait until this save finishes.
    const fetch = window.fetch;
    let save;
    window.fetch = function (input, options) {
      const request = fetch.call(this, input, options);
      if (typeof input === 'string' && options?.method === 'POST') {
        const url = new URL(input, location.href);
        if (url.origin === location.origin && url.pathname === '/SaveTimes.php') {
          save = request.then(async response => {
            if (!response.ok) return false;
            await response.clone().text();
            return true;
          });
        }
      }
      return request;
    };
    try {
      document.dispatchEvent(mouse('mouseup', 0));
    } finally {
      window.fetch = fetch;
    }
    if (!save) throw new Error('When2meet did not start autosaving. Review the grid before trying again.');

    let timeout;
    try {
      const saved = await Promise.race([save, new Promise(resolve => {
        timeout = setTimeout(() => resolve(false), 15000);
      })]);
      if (!saved) throw new Error();
    } catch {
      throw new Error('When2meet did not confirm an autosave request. Review the green slots before trying again.');
    } finally {
      clearTimeout(timeout);
    }
  }
})();
