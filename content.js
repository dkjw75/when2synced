(() => {
  const cellSelector = '[id^="YouTime"][data-row][data-col][data-time]';
  const groupCellSelector = 'div[id^="GroupTime"][onmouseover]';
  const slotSeconds = 15 * 60;
  let drag;
  let formatters;
  let groupHover;

  const preview = document.createElement('div');
  preview.className = 'w2m-feedback-card';
  preview.hidden = true;
  const heading = document.createElement('div');
  heading.className = 'w2m-feedback-heading';
  const lines = document.createElement('div');
  preview.append(heading, lines);

  const lift = document.createElement('div');
  lift.className = 'w2m-feedback-lift';
  lift.setAttribute('aria-hidden', 'true');
  lift.hidden = true;

  const hoveredSlot = document.createElement('div');
  hoveredSlot.className = 'w2m-feedback-slot';
  hoveredSlot.setAttribute('aria-hidden', 'true');
  hoveredSlot.hidden = true;
  document.body.append(lift, hoveredSlot, preview);

  function cellAt(target, selector = cellSelector) {
    return target instanceof Element ? target.closest(selector) : null;
  }

  function isSelected(cell) {
    // When2meet represents availability with a green cell background.
    const color = getComputedStyle(cell).backgroundColor;
    const [red, green, blue, alpha = 1] = color.match(/[\d.]+/g)?.map(Number) ?? [];
    return alpha > 0 && green > red && green > blue;
  }

  function gridColumns() {
    const columns = new Map();
    for (const cell of document.querySelectorAll(cellSelector)) {
      const { col, row } = cell.dataset;
      if (!columns.has(+col)) columns.set(+col, new Map());
      columns.get(+col).set(+row, cell);
    }
    return columns;
  }

  function timeFormats() {
    const zone = document.getElementById('ParticipantTimeZone')?.value;
    if (formatters?.zone === zone && formatters) return formatters;
    let timeZone = zone || undefined;
    try {
      new Intl.DateTimeFormat('en', { timeZone });
    } catch {
      timeZone = undefined;
    }
    formatters = {
      zone,
      day: new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' }),
      weekday: new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short' }),
      time: new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    };
    return formatters;
  }

  function slotTime(cell) {
    return Number(cell.dataset.time || cell.id.replace(/^GroupTime/, ''));
  }

  function range(first, last) {
    const { day, weekday, time } = timeFormats();
    const start = new Date(slotTime(first) * 1000);
    const end = new Date((slotTime(last) + slotSeconds) * 1000);
    return {
      day: (start.getUTCFullYear() < 1980 ? weekday : day).format(start),
      time: time.format(start) + '–' + time.format(end)
    };
  }

  function show(title, ranges, x, y) {
    heading.textContent = title;
    lines.replaceChildren(...ranges.map(entry => {
      const line = document.createElement('div');
      line.className = 'w2m-feedback-line';
      const day = document.createElement('strong');
      day.textContent = entry.day;
      const time = document.createElement('span');
      time.textContent = entry.time;
      line.append(day, time);
      return line;
    }));
    preview.hidden = false;
    const { width, height } = preview.getBoundingClientRect();
    const top = y - height - 14 >= 8 ? y - height - 14 : y + 20;
    preview.style.left = Math.max(8, Math.min(x + 18, innerWidth - width - 8)) + 'px';
    preview.style.top = Math.max(8, Math.min(top, innerHeight - height - 8)) + 'px';
  }

  function hide() {
    groupHover = undefined;
    preview.hidden = true;
    lift.hidden = true;
    hoveredSlot.hidden = true;
  }

  function showHover(cell, event) {
    groupHover = undefined;
    const bounds = cell.getBoundingClientRect();
    Object.assign(hoveredSlot.style, {
      left: bounds.left + 'px',
      top: bounds.top + 'px',
      width: bounds.width + 'px',
      height: bounds.height + 'px'
    });
    hoveredSlot.hidden = false;

    if (!isSelected(cell)) {
      lift.hidden = true;
      show('Time slot', [range(cell, cell)], event.clientX, event.clientY);
      return;
    }

    const rows = gridColumns().get(+cell.dataset.col);
    let firstRow = +cell.dataset.row;
    let lastRow = firstRow;
    while (isAdjacent(rows.get(firstRow - 1), rows.get(firstRow))) firstRow--;
    while (isAdjacent(rows.get(lastRow + 1), rows.get(lastRow))) lastRow++;

    const first = rows.get(firstRow);
    const last = rows.get(lastRow);
    showBlock(first, last, getComputedStyle(cell).backgroundColor, 'Selected time');
  }

  function showBlock(first, last, color, title) {
    const top = first.getBoundingClientRect();
    const bottom = last.getBoundingClientRect();
    Object.assign(lift.style, {
      left: top.left + 'px',
      top: top.top + 'px',
      width: top.width + 'px',
      height: bottom.bottom - top.top + 'px',
      backgroundColor: color
    });
    lift.hidden = false;
    show(title, [range(first, last)], top.right, top.top);
  }

  function showGroupHover(cell) {
    if (groupHover === cell) return;
    hoveredSlot.hidden = true;
    const time = slotTime(cell);
    if (!Number.isFinite(time)) {
      hide();
      return;
    }

    const shade = getComputedStyle(cell).backgroundColor;
    const { countFor, total } = groupAvailability(shade);
    const count = countFor(cell);
    const column = cell.getBoundingClientRect().left;

    function sameSegment(neighbor, previous, direction, time) {
      if (!neighbor?.matches(groupCellSelector) || countFor(neighbor) !== count
        || getComputedStyle(neighbor).backgroundColor !== shade) return false;
      const next = neighbor.getBoundingClientRect();
      const current = previous.getBoundingClientRect();
      const gap = direction < 0 ? current.top - next.bottom : next.top - current.bottom;
      return next.height > 0 && Math.abs(next.left - column) < 1 && Math.abs(gap) <= 3;
    }

    function blockEdge(direction) {
      let edge = cell;
      for (let nextTime = time + direction * slotSeconds; ; nextTime += direction * slotSeconds) {
        const neighbor = document.getElementById('GroupTime' + nextTime);
        if (!sameSegment(neighbor, edge, direction, nextTime)) return edge;
        edge = neighbor;
      }
    }

    const title = Number.isInteger(count) && Number.isInteger(total)
      ? count + '/' + total + ' available'
      : 'Group availability';
    showBlock(blockEdge(-1), blockEdge(1), shade, title);
    groupHover = cell;
  }

  function groupAvailability(shade) {
    const label = document.getElementById('MaxAvailable')?.textContent;
    const maximum = label?.trim().match(/^(\d+)\s*\/\s*(\d+)$/);
    if (maximum && maximum[1] === maximum[2]) {
      const total = Number(maximum[2]);
      const swatches = [...document.querySelectorAll('#GroupKey td[bgcolor]')];
      if (swatches.length === total + 1) {
        const colors = swatches.map(swatch => getComputedStyle(swatch).backgroundColor);
        const count = colors.indexOf(shade);
        if (count >= 0 && count === colors.lastIndexOf(shade)) {
          return { total, countFor: cell => getComputedStyle(cell).backgroundColor === shade ? count : undefined };
        }
      }
    }

    const detail = {};
    document.dispatchEvent(new CustomEvent('w2m-feedback-group-counts', { detail }));
    const counts = new Map(detail.counts);
    return { total: detail.total, countFor: cell => counts.get(slotTime(cell)) };
  }

  function isAdjacent(neighbor, current) {
    return neighbor && isSelected(neighbor)
      && Math.abs(+neighbor.dataset.time - +current.dataset.time) === slotSeconds;
  }

  function showDrag(event) {
    groupHover = undefined;
    const { start, end, removing, columns } = drag;
    const firstRow = Math.min(+start.dataset.row, +end.dataset.row);
    const lastRow = Math.max(+start.dataset.row, +end.dataset.row);
    const firstCol = Math.min(+start.dataset.col, +end.dataset.col);
    const lastCol = Math.max(+start.dataset.col, +end.dataset.col);
    const ranges = [];
    for (let col = firstCol; col <= lastCol; col++) {
      const rows = columns.get(col);
      const first = rows?.get(firstRow);
      const last = rows?.get(lastRow);
      if (first && last) ranges.push(range(first, last));
    }
    lift.hidden = true;
    hoveredSlot.hidden = true;
    show(removing ? 'Removing availability' : 'Marking available', ranges, event.clientX, event.clientY);
  }

  // Observe the same mouse events as the native grid. Capture the starting color
  // before When2meet changes it. Leave all input and persistence to the page.
  document.addEventListener('mousedown', event => {
    const cell = cellAt(event.target);
    if (event.button !== 0 || !cell) return;
    drag = { start: cell, end: cell, removing: isSelected(cell), columns: gridColumns() };
    showDrag(event);
  }, true);

  document.addEventListener('mousemove', event => {
    const cell = cellAt(event.target);
    if (drag && (!drag.start.isConnected || !(event.buttons & 1))) drag = undefined;
    if (drag) {
      if (cell) drag.end = cell;
      showDrag(event);
    } else if (cell) {
      showHover(cell, event);
    } else {
      const groupCell = cellAt(event.target, groupCellSelector);
      if (groupCell) showGroupHover(groupCell);
      else hide();
    }
  }, true);

  function endDrag() {
    drag = undefined;
    hide();
  }

  window.addEventListener('mouseup', endDrag, true);
  window.addEventListener('blur', endDrag);
  document.addEventListener('mouseout', event => {
    if (!drag && !cellAt(event.relatedTarget) && !cellAt(event.relatedTarget, groupCellSelector)) hide();
  }, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
  document.addEventListener('change', event => {
    if (event.target.id === 'ParticipantTimeZone') endDrag();
  }, true);
})();
