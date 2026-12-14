(() => {
  // The page owns the roster and slot data. Share only counts with the UI script.
  document.addEventListener('w2m-feedback-group-counts', event => {
    const detail = event.detail;
    if (!detail || !Array.isArray(window.TimeOfSlot)
      || !Array.isArray(window.AvailableAtSlot) || !Array.isArray(window.PeopleIDs)) return;

    const people = new Set(window.PeopleIDs.filter(id => id != null).map(String));
    detail.total = people.size;
    detail.counts = window.TimeOfSlot.map((time, index) => {
      const available = window.AvailableAtSlot[index];
      const ids = Array.isArray(available) ? new Set(available.map(String)) : new Set();
      let count = 0;
      for (const id of ids) {
        if (people.has(id)) count++;
      }
      return [Number(time), count];
    });
  });
})();
