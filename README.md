# when2synced

when2synced is a Chrome extension for [When2meet](https://www.when2meet.com/). It previews time ranges as you hover or drag, shows availability counts on the group grid, and fills your personal grid using busy times from your primary Google Calendar.

## Install locally

1. Clone or download this repository and open `chrome://extensions` in Chrome.
2. Turn on **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`.
3. Open or refresh a When2meet event. After code changes, reload the extension on that same Chrome page and refresh the event tab.

## Use calendar sync

1. Open a When2meet event with specific dates and sign in to your personal availability grid.
2. Optionally set **From** and **To** in 24-hour time using the timezone on the When2meet page.
3. Click **Sync calendar** and grant Google Calendar access if prompted.
4. Review the green cells and drag across any availability you want to remove. When2meet autosaves the changes.

Sync adds free slots and preserves any slots you already selected. It reads only busy ranges from your primary Google Calendar. All-day events block slots when Google Calendar marks them **Busy**.

## Configure Google OAuth for another installation

The existing OAuth client is tied to a Chrome extension ID and Google Cloud project. If your unpacked copy has a different ID, or your Google account is outside the project's test audience, configure your own client:

1. Copy the extension ID from `chrome://extensions`.
2. In a Google Cloud project, enable the **Google Calendar API**. Under **Google Auth Platform**, configure the consent screen, add your Google account as a test user if the app is in Testing, and declare the `https://www.googleapis.com/auth/calendar.freebusy` scope.
3. Under **Clients**, create a **Chrome Extension** OAuth client with that extension ID as the **Item ID**.
4. Replace `oauth2.client_id` in `manifest.json` with your client ID. Reload the unpacked extension and refresh When2meet.

See [Chrome's OAuth guide](https://developer.chrome.com/docs/extensions/how-to/integrate/oauth) and [Google's consent screen guide](https://developers.google.com/workspace/guides/configure-oauth-consent).
