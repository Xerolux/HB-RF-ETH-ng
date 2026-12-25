## [1.2.4] - 2026-12-25

> ⭐ [Star the project on GitHub](https://github.com/Xerolux/HB-RF-ETH-ng/stargazers)

### ⚠️ Upgrade notes

- **Requires firmware 2.3.1 or newer and WebUI API 1.** Install the image under **System → WebUI**. This release contains WebUI changes only; the firmware is not touched.
- **Nothing changes until you choose a duration.** The automatic logout still happens after five minutes of inactivity. The new setting takes effect only once you pick another value.

### ✨ New

- **The automatic logout is configurable** under Settings → General → Security as "Automatic logout after inactivity" (issue #541). Presets are 5, 15, 30, 60, 120, 480 and 1,440 minutes; "Custom" accepts any whole number from 1 to 1,440 minutes (24 hours).
- **The choice is kept in the browser** and survives reloads and browser restarts. It applies to this browser only: nothing is sent to the device, so the device settings, the CCU connection and the radio link are untouched.
- **A session that is already open follows the new value at once**, also in other tabs of the same browser. As before, keyboard and mouse input count as activity and automatic refreshes do not.
- **Invalid values fall back to five minutes.** An entry outside the range is rejected with a hint, and a corrupted stored value can neither disable the logout nor cut it below one minute.
- Available in German, English, French and Italian.

### 🔒 Security note

- A long timeout keeps a logged-in session open on that workstation for anyone who can reach it. Choose long durations only on trusted devices. The five-minute default is unchanged.

### 🧪 Verification

- 12 new browser tests cover the default and its presets, persistence across reloads, the validated free entry, the fallback for six kinds of invalid stored values, the timeout's effect on the running session (1 and 1,440 minutes) and an already open tab following a change. The 96-test Playwright regression suite, 12 unit tests, the translation parity check for de/en/fr/it, lint and a production build pass. The WebUI image stays within the SPIFFS budget (271,465 of 327,680 bytes).
- No on-device test was performed for this WebUI-only release.

### ☕ Support the project

[GitHub Sponsors](https://github.com/sponsors/xerolux) · [Buy Me a Coffee](https://buymeacoffee.com/xerolux)

---

[Full changelog: webui-v1.2.3...webui-v1.2.4](https://github.com/Xerolux/HB-RF-ETH-ng/compare/webui-v1.2.3...webui-v1.2.4)
