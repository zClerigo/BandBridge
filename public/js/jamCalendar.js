(function () {
  const root = document.getElementById('jamCalendar');
  if (!root || !window.fetch || !window.history || !window.history.pushState) return;

  const nav = root.querySelector('.jam-calendar-nav');
  const label = document.getElementById('calendarLabel');
  const body = document.getElementById('calendarBody');
  const status = document.getElementById('calendarStatus');
  const errorBox = document.getElementById('calendarError');
  let controller = null;
  let latestRequest = 0;

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.hidden = true;
  }

  function makeNavLink(month, text, id) {
    const link = document.createElement('a');
    link.href = '/jam-sessions/calendar?month=' + encodeURIComponent(month);
    link.dataset.month = month;
    link.className = 'jam-calendar-link';
    link.id = id;
    link.textContent = text;
    return link;
  }

  function renderNav(calendar) {
    nav.replaceChildren();
    if (calendar.hasPrev) nav.appendChild(makeNavLink(calendar.prevMonth, '\u2190 Previous month', 'calendarPrev'));
    nav.appendChild(makeNavLink(calendar.currentMonth, 'Today', 'calendarToday'));
    if (calendar.hasNext) nav.appendChild(makeNavLink(calendar.nextMonth, 'Next month \u2192', 'calendarNext'));
  }

  function renderDay(day) {
    const cell = document.createElement('td');
    const classes = [];
    if (!day.inMonth) classes.push('jam-day-outside');
    if (day.isToday) classes.push('jam-day-today');
    cell.className = classes.join(' ');

    const number = document.createElement('time');
    number.dateTime = day.date;
    number.className = 'jam-day-number';
    number.textContent = String(day.day);
    cell.appendChild(number);

    if (day.isToday) {
      const today = document.createElement('span');
      today.className = 'jam-visually-hidden';
      today.textContent = '(today)';
      cell.appendChild(today);
    }

    if (day.events.length > 0) {
      const list = document.createElement('ul');
      list.className = 'jam-day-events';
      for (let i = 0; i < day.events.length; i++) {
        const event = day.events[i];
        const item = document.createElement('li');
        item.className = 'jam-event jam-event-' + event.status;

        const link = document.createElement('a');
        link.href = '/jam-sessions/' + encodeURIComponent(event.id);
        link.textContent = event.startTime + ' ' + event.title;
        item.appendChild(link);

        const tag = document.createElement('span');
        tag.className = 'jam-event-status';
        tag.textContent = event.statusLabel;
        item.appendChild(tag);

        list.appendChild(item);
      }
      cell.appendChild(list);
    }
    return cell;
  }

  function render(calendar) {
    root.dataset.month = calendar.month;
    label.textContent = calendar.label;
    status.textContent = calendar.countLabel;
    renderNav(calendar);

    const rows = [];
    for (let w = 0; w < calendar.weeks.length; w++) {
      const row = document.createElement('tr');
      for (let d = 0; d < calendar.weeks[w].length; d++) row.appendChild(renderDay(calendar.weeks[w][d]));
      rows.push(row);
    }
    body.replaceChildren(...rows);
    document.title = 'Jam session calendar';
  }

  async function loadMonth(month, addToHistory, focusId) {
    if (controller) controller.abort();
    const thisController = new AbortController();
    controller = thisController;
    latestRequest = latestRequest + 1;
    const requestNumber = latestRequest;

    clearError();
    root.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch('/jam-sessions/calendar/data?month=' + encodeURIComponent(month), {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        signal: thisController.signal
      });
      let result = null;
      if ((response.headers.get('content-type') || '').includes('application/json')) result = await response.json();
      if (requestNumber !== latestRequest) return;

      if (response.status === 401) {
        window.location.href = '/login';
        return;
      }
      if (!response.ok || !result || !Array.isArray(result.weeks)) {
        if (!addToHistory) {
          window.location.reload();
          return;
        }
        showError((result && result.error) || 'Unable to load that month. Please try again.');
        return;
      }

      render(result);
      if (addToHistory) {
        window.history.pushState({ month: result.month }, '', '/jam-sessions/calendar?month=' + encodeURIComponent(result.month));
      }
      const focusTarget = focusId ? document.getElementById(focusId) : null;
      if (focusTarget) focusTarget.focus();
    } catch (e) {
      if (requestNumber !== latestRequest || (e && e.name === 'AbortError')) return;
      if (!addToHistory) {
        window.location.reload();
        return;
      }
      showError('Unable to reach the server. Please check your connection and try again.');
    } finally {
      if (requestNumber === latestRequest) {
        controller = null;
        root.removeAttribute('aria-busy');
      }
    }
  }

  nav.addEventListener('click', function (event) {
    const link = event.target.closest('a.jam-calendar-link');
    if (!link || !link.dataset.month) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    loadMonth(link.dataset.month, true, link.id);
  });

  document.addEventListener('keydown', function (event) {
    const tag = event.target && event.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    let link = null;
    if (event.key === 'ArrowLeft') link = document.getElementById('calendarPrev');
    if (event.key === 'ArrowRight') link = document.getElementById('calendarNext');
    if (!link) return;
    event.preventDefault();
    loadMonth(link.dataset.month, true, link.id);
  });

  window.history.replaceState({ month: root.dataset.month }, '', window.location.href);
  window.addEventListener('popstate', function (event) {
    if (event.state && event.state.month) loadMonth(event.state.month, false, null);
  });
})();