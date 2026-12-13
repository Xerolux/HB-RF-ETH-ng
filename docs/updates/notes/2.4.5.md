## [2.4.5] - 2026-12-13

### Upgrade notes

- Back up the gateway configuration before updating. Installing the firmware restarts the gateway and briefly interrupts the CCU connection. This release ships with WebUI 1.2.2.

### Firmware fixes

- **Monitoring settings save reliably under fragmented or tight heap (#524).** On gateways running MQTT with Home Assistant discovery and CheckMK simultaneously, saving `POST /api/monitoring` could fail with `Failed to create config update task` (HTTP 500) when no contiguous 8 KiB DRAM block remained alongside the ~7.7 KiB configuration copy. The firmware now detaches the async HTTP request only after the worker task exists and falls back to applying the configuration synchronously on the existing 8 KiB HTTP server stack under the same `OperationState::MONITORING_UPDATE` exclusion gate (with the same fallback for MQTT monitoring commands).
- **Reduced Syslog memory footprint and explicit out-of-memory reporting (#524).** Syslog queue entries are sized to 256 bytes (matching `log_vprintf()`'s 255-byte capture limit, saving 2 KiB of contiguous heap), plain UDP/TCP Syslog uses a 4 KiB worker stack with lazy heap TLS state (TLS keeps 6 KiB), monitoring worker start failures return `ESP_ERR_NO_MEM` with free/largest heap diagnostics in the log, and `POST /api/monitoring` reports memory exhaustion as HTTP `503 Service Unavailable`.
- **Consistent MQTT `status/free_heap` metric.** `status/free_heap` now reports byte-addressable DRAM (`esp_get_free_heap_size()`, `MALLOC_CAP_DEFAULT`) instead of `MALLOC_CAP_INTERNAL`, matching `status/min_free_heap`, CheckMK, the WebUI and the heap watchdog rather than including ~55 KiB of un-mallocable 32-bit-only IRAM.

### WebUI and tooling

- Bundles WebUI 1.2.2 (login/form/dialog hardening, accessible control names and dark-mode contrast fixes from #526 and #527, plus updated frontend dependencies).
- Clarifies legacy migration diagnostics in `migrate_original_firmware.py` after a confirmed power cycle (#518).
- Updates the Web Flasher `esptool-js` bundle to 0.7.1.

### Verification

- Verified with the ESP-IDF v6.1.1 firmware build, all C++ host tests, all 42 firmware policy tests (including AddressSanitizer diagnostic buffer checks), legacy migration tests, OpenAPI route drift check, WebUI lint/unit tests and the full 80-test Playwright regression suite.

[Full changelog: v2.4.4...v2.4.5](https://github.com/Xerolux/HB-RF-ETH-ng/compare/v2.4.4...v2.4.5)
