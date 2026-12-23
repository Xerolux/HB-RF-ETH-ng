## [2.4.7] - 2026-12-23

### Upgrade notes

- Back up the gateway configuration before updating. Installing the firmware restarts the gateway and briefly interrupts the CCU connection. This release ships with WebUI 1.2.3, whose restart screen now waits for the gateway instead of reloading the page after a fixed countdown.
- After an update the page can show "Waiting for the device" for a while. The restart takes longer than the 65 seconds the overlay used to count whenever the monitoring workers need time to stop or the switch keeps its port blocked after the link loss. The page reloads on its own as soon as the gateway answers.

### Firmware fixes

- **A manual firmware upload always ends in a restart.** When a monitoring worker (MQTT, notifications, Syslog, Prometheus, CheckMK) did not acknowledge its stop in time, the upload reply still said "finalizing and restarting", but the gateway stayed on the old version and only noted "Restart deferred": the new image was written and never selected, and the restart was left to the user (issue #538). The finalize task now continues in that case. The restart tries to stop the workers once more and, if one still refuses, reboots without the link-down window instead of staying up.
- The online installation from the update search and the install command of the Home Assistant update entity were not affected; they always restarted.

### Verification

- ESP-IDF v6.1.1 firmware build, all 42 firmware policy tests (the interrupt-safety policy now pins the finalize sequence), WebUI lint, unit tests and the 83-test Playwright regression suite.
- Not reproduced on hardware. The report came without a serial log; the deferred restart was found by reading the upload path, and the WebUI change covers the case where the gateway does come back, only later than the old countdown allowed.

[Full changelog: v2.4.6...v2.4.7](https://github.com/Xerolux/HB-RF-ETH-ng/compare/v2.4.6...v2.4.7)
