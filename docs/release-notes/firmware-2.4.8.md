## [2.4.8] - 2026-12-29

### Upgrade notes

- Back up the gateway configuration before updating. Installing the firmware restarts the gateway and briefly interrupts the CCU connection.
- This release ships with WebUI 1.2.4, which needs firmware 2.4.8 or newer: its German, French and Italian translations are separate files that older firmware does not serve. Do not install the WebUI 1.2.4 image on a gateway below 2.4.8; the gateway rejects it and keeps its embedded interface.
- The WebUI files are now cached by the browser. After an update the page loads them once; a WebUI update is still picked up on the next load because the page itself is never cached.

### Performance

- **The browser caches the WebUI.** The firmware sent every WebUI file with `no-store`, so each visit downloaded about 270 KiB of JavaScript and CSS from the gateway again, although the page already addressed them by content hash. Versioned URLs are now answered with a one-year cache lifetime: a repeat visit takes the bundle from the browser cache instead of the gateway.
- **Languages are loaded on demand.** Only English, the fallback language, is part of `main.js`. German, French and Italian are fetched as a file of their own (~16 KiB) the first time they are selected and cached like the bundle. `main.js` shrinks from 222 KiB to 176 KiB (gzip): an English user loads 176 KiB instead of 222 KiB, a German user 192 KiB.
- **WebUI files are streamed in 8 KiB blocks** instead of 2 KiB, a quarter of the read calls and of the chunk framing on the transfer from the SPIFFS partition.
- **The firmware is compiled with `-O2`** instead of `-Os`. The image grows by about 7 % (21 % of the app partition stay free), IRAM use is 63 %.
- The header's update-status poll pauses while the browser tab is hidden and reads once when the tab is shown again, instead of loading the gateway every 8 seconds from every open background tab.

### Verification

- ESP-IDF v6.1.1 firmware build, 50 firmware policy tests, the WebUI asset cache host test (35 checks), WebUI lint, unit tests, translation check and the 88-test Playwright regression suite (new: language load before the first render, start-up and switch fallback, hidden-tab polling).
- Compiled locally with ESP-IDF v6.0.2 for size and memory figures; not measured on hardware. The `-O2` build and the new `/locales/` routes should be flashed once on a gateway with busy radio traffic before rolling it out to many devices.

[Full changelog: v2.4.7...v2.4.8](https://github.com/Xerolux/HB-RF-ETH-ng/compare/v2.4.7...v2.4.8)
