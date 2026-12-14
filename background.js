const freeBusyUrl = 'https://www.googleapis.com/calendar/v3/freeBusy';
const freeBusyScope = 'https://www.googleapis.com/auth/calendar.freebusy';
const missingPermission = 'Google did not grant the calendar free/busy permission. Click Sync calendar again and select the calendar permission when Google asks.';

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'w2m-calendar-freebusy' || sender.id !== chrome.runtime.id
    || !sender.tab || !/^https:\/\/(?:www\.)?when2meet\.com\//.test(sender.url ?? '')) return;

  const { start, end } = message;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end
    || !Number.isFinite(new Date(start).getTime()) || !Number.isFinite(new Date(end).getTime())) {
    respond({ error: 'The When2meet event dates could not be read.' });
    return;
  }

  readBusyPeriods(start, end).then(
    busy => respond({ busy }),
    error => respond({ error: error.message })
  );
  return true;
});

async function getGoogleToken(interactive) {
  let authorization;
  try {
    authorization = await chrome.identity.getAuthToken({ interactive });
  } catch (error) {
    const reason = error.message ?? '';
    if (/cancel|did not approve|denied/i.test(reason)) {
      throw new Error('Google Calendar access was not granted. Click Sync calendar to try again.');
    }
    if (/bad client|invalid_client|unauthorized_client|origin/i.test(reason)) {
      throw new Error('Google did not recognize this extension. Check that the Chrome extension ID matches the OAuth client’s Item ID.');
    }
  }
  if (authorization?.token) {
    if (authorization.grantedScopes && !authorization.grantedScopes.includes(freeBusyScope)) {
      await chrome.identity.removeCachedAuthToken({ token: authorization.token });
      throw new Error(missingPermission);
    }
    return authorization.token;
  }
  throw new Error('Could not connect to Google Calendar. Check that Chrome is signed into the Google account added as a test user.');
}

async function readBusyPeriods(start, end) {
  const body = JSON.stringify({
    timeMin: new Date(start).toISOString(),
    timeMax: new Date(end).toISOString(),
    items: [{ id: 'primary' }]
  });
  const query = token => fetch(freeBusyUrl, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body
  }).catch(() => {
    throw new Error('Could not reach Google Calendar. Check your connection and try again.');
  });

  let token = await getGoogleToken(true);
  let response = await query(token);
  if (response.status === 401) {
    await chrome.identity.removeCachedAuthToken({ token });
    token = await getGoogleToken(false);
    response = await query(token);
  }
  if (response.status === 403) {
    const { error } = await response.json().catch(() => ({}));
    const reasons = [...(error?.details ?? []), ...(error?.errors ?? [])].map(item => item.reason);
    if (reasons.includes('SERVICE_DISABLED') || reasons.includes('accessNotConfigured')) {
      throw new Error('The Google Calendar API is disabled in the project that owns this OAuth client. Enable Google Calendar API in that project, then try again.');
    }
    if (reasons.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') || reasons.includes('insufficientPermissions')) {
      await chrome.identity.removeCachedAuthToken({ token });
      throw new Error(missingPermission);
    }
    const code = reasons.find(reason => typeof reason === 'string' && /^[a-z0-9_]{1,80}$/i.test(reason));
    throw new Error('Google Calendar rejected the free/busy request (403' + (code ? ', ' + code : '') + ').');
  }
  if (!response.ok) {
    throw new Error('Google Calendar could not return busy times. Try syncing again.');
  }

  const data = await response.json().catch(() => null);
  const calendars = Object.values(data?.calendars ?? {});
  const calendar = calendars.length === 1 ? calendars[0] : null;
  if (calendar?.errors?.length || !Array.isArray(calendar?.busy)) {
    throw new Error('Google Calendar could not read busy times for your primary calendar.');
  }
  const busy = calendar.busy.map(period => [Date.parse(period?.start), Date.parse(period?.end)]);
  if (busy.some(([from, to]) => !Number.isFinite(from) || !Number.isFinite(to) || from >= to)) {
    throw new Error('Google Calendar returned an unreadable busy period.');
  }
  return busy;
}
