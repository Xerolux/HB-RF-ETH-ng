## [1.2.1] - 2026-12-06

> ⭐ [Star the project on GitHub](https://github.com/Xerolux/HB-RF-ETH-ng/stargazers)

### ⚠️ Upgrade notes

- **Requires firmware 2.3.1 or newer and WebUI API 1.** Install the image under **System → WebUI**. This release contains WebUI changes only; the firmware is not touched.

### 🐛 Fixes

- **Release notes load before an update is installed.** The browser no longer attaches the session token to requests leaving the device, which GitHub rejected.
- **You return to the page you were on after logging in again.** An expired or idle session hands the current page to the login form.
- **The login page reports a lockout as such.** Too many attempts are named instead of being shown as wrong credentials, and both banners can be dismissed.
- **Password dialogs explain what is wrong** (current password incorrect, policy not met) in the selected language. Entries with more than 32 characters are rejected before they are sent to the device.
- **Saving settings cannot be started twice.** Save and discard stay disabled while a request is in flight, and the monitoring page asks before you leave it with unsaved changes.
- **The header restart dialog always names the link-down pause** that follows a restart.
- **Leaving a page releases what it held:** the scroll lock of an open menu or dialog, and running update polls.
- **Escape closes the mobile navigation and the update confirmations.** A cleared WebUI image can be selected again without reloading the page.
- **Errors no longer print response details to the browser console.**
- **The update chip in the header is readable while an update runs.** Its label took the accent colour on the accent fill and was invisible in light mode.

### ✨ Improvements

- **Dark mode is readable.** Accent-coloured labels, section chips, active tabs and links now reach a contrast of 4.5:1 against the dark panels – on every page, including the login page, the design picker, the current install step and the password-reset countdown.
- **Words stay intact.** The German summary card "Speicherauslastung" wraps at its hyphen instead of leaving a single letter behind, and the event journal description on phones is no longer squeezed next to its refresh button.
- **Clearer forms.** The "quiet CCU session" switch on the firmware update page keeps its label on one line with the help text below.
- **More room on phones.** The settings save bar only appears when there is something to save or an error to show, instead of covering the lower fifth of the screen permanently.
- **Screen-reader names for switches and icon buttons.** Every switch on the monitoring and settings pages, the phone menu and its close button are announced by name.
- **Close and cancel labels follow the selected language** instead of always being German.
- **Updated browser libraries** (Vue, vue-router, vue-i18n, axios, Vite, ESLint, Playwright); this closes the known advisories of the previous versions.

### 🧪 Verification

- Automated browser suite against a mocked device API, the translation parity check for de/en/fr/it and a production build were run locally. The packaged image is 266,206 of 327,680 bytes.
- No on-device test was performed for this WebUI-only release.

### ☕ Support the project

[GitHub Sponsors](https://github.com/sponsors/xerolux) · [Buy Me a Coffee](https://buymeacoffee.com/xerolux)

---

[Full changelog: webui-v1.2.0...webui-v1.2.1](https://github.com/Xerolux/HB-RF-ETH-ng/compare/webui-v1.2.0...webui-v1.2.1)
