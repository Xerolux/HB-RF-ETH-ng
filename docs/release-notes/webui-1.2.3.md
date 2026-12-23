## [1.2.3] - 2026-12-23

> ⭐ [Star the project on GitHub](https://github.com/Xerolux/HB-RF-ETH-ng/stargazers)

### ⚠️ Upgrade notes

- **Requires firmware 2.3.1 or newer and WebUI API 1.** Install the image under **System → WebUI**. This release contains WebUI changes only; the firmware is not touched.
- **The restart screen now waits for the device.** It no longer reloads the page after a fixed 65 seconds. It asks the gateway every two seconds and reloads as soon as it answers, for up to five minutes. Until then it shows "Waiting for the device" and how long it has been waiting.

### 🐛 Fixes

- **No more "site unreachable" after a restart.** The restart overlay counted down the 35-second link-down pause plus 30 seconds of restart and then reloaded blindly. The firmware stops its monitoring workers before the link-down window, and some switches keep a port blocked for a while after the link loss, so the gateway can answer later than that. The browser then showed its error page, which reads as "the device did not reboot" – pulling the PoE cable seemed to be the only way to get it back (issue #538). The overlay now waits for the gateway instead.
- **The still-running old session is not mistaken for the rebooted device.** While the firmware is still stopping its workers, the gateway answers with a large uptime. That reply is ignored until the gateway has gone away and come back, so the page never reloads straight into the link-down window.

### ✨ Improvements

- **Clear guidance when the gateway stays silent.** After 60 seconds without an answer the overlay says so. After five minutes it stops asking and offers "Reload page" together with the hint to briefly interrupt the power supply (with PoE: unplug and reconnect the network cable).
- The waiting phase applies to every restart the WebUI starts: firmware update, manual restart, factory reset, settings change and a restored backup. The one exception is a restart that moves the gateway to another address (a changed static IP): then the page changes to that address when the countdown ends, as before.
- Available in German, English, French and Italian.

### 🧪 Verification

- Four new browser tests cover a gateway that comes back late, one that is still finishing when the countdown ends, one that stays silent and a restore that moves the gateway to another address. The 84-test Playwright regression suite, 12 unit tests, the translation parity check for de/en/fr/it, lint and a production build pass.
- No on-device test was performed for this WebUI-only release.

### ☕ Support the project

[GitHub Sponsors](https://github.com/sponsors/xerolux) · [Buy Me a Coffee](https://buymeacoffee.com/xerolux)

---

[Full changelog: webui-v1.2.2...webui-v1.2.3](https://github.com/Xerolux/HB-RF-ETH-ng/compare/webui-v1.2.2...webui-v1.2.3)
