## [2.4.6] - 2026-12-20

### Upgrade notes

- Back up the gateway configuration before updating. Installing the firmware restarts the gateway and briefly interrupts the CCU connection. This release ships with WebUI 1.2.2.
- `POST /api/monitoring` rejects numeric settings outside their valid range with HTTP `400 Bad Request` instead of storing a wrapped value. Valid ranges are `syslog.transport` 0–2, `syslog.minSeverity` 0–7, `notify.channels` 0–7, `notify.smtpTls` 0–2 and `notify.cooldownSeconds` 0–65535. The bundled WebUI only sends values inside these ranges.
- The MQTT command for the notification cooldown and its Home Assistant discovery entity now accept 0–65535 seconds. Larger values were previously accepted and silently truncated.

### Security

- **Firmware update route checks the session first.** The wrapper for `POST /ota_update` rejects unauthenticated requests with HTTP `401` before reporting whether an update is already running. That `409 Conflict` reply was previously sent without a valid session; the upload itself was already protected.
- **Login rate limiting fails closed.** If no rate-limit entry can be created for a client, the login attempt is now rejected instead of being allowed through. The eviction search also finds the oldest entry again when the table is full.
- **CCU allowlist applies to dual-stack connections.** Login requests from the configured CCU address are exempt from the brute-force throttle even when they arrive as IPv4-mapped addresses on an IPv6 socket (`::ffff:a.b.c.d`). Previously only native IPv4 peers matched.
- **WebUI uploads have a total deadline.** A `webui_*.bin` upload that is not finished after five minutes is aborted with a timeout instead of holding the HTTP connection open indefinitely.
- **Webhook and Telegram notifications are valid JSON.** Both payloads are built with cJSON, so hostnames and event details containing quotes, backslashes or control characters are escaped correctly. Notifications are no longer dropped when the text did not fit the fixed 512 or 640 byte buffer.
- **Port numbers cannot overflow the parser.** `validateServerAddress()` rejects ports above 65535 while parsing, before a long digit string can wrap the value.
- **Syslog forwarding ignores lines without a tag.** The IDF log line parser no longer copies past the end of a line that has no `tag: ` prefix.

### Firmware fixes

- **Monitoring settings are validated before they are stored.** Out-of-range values were previously cast to a smaller integer and saved silently; the error reply now names the rejected field. The Syslog hostname override must not contain spaces or control characters.
- **IPv6 addresses are reported.** `Ethernet::getIPv6AddressStrings()` treated the address count returned by `esp_netif_get_all_ip6()` as an error code and always returned nothing. The status API and MQTT `status/ipv6_addresses` now list up to four addresses, and the MQTT publisher keeps the joined string inside its 200 byte buffer.
- **DNS cache keeps accepting entries after 49.7 days.** From that uptime on, the milliseconds counter no longer fits in 32 bits. The eviction search compared against a 32-bit maximum, found no oldest entry in a full table and rejected new entries until one had expired.
- **GPS time is UTC.** NMEA RMC timestamps are converted to the Unix epoch directly. `mktime()` applied the configured local time zone and shifted the clock by the UTC offset.
- **RTC writes are range-checked.** `Rtc::SetTime()` ignores timestamps before 2000-01-01 or from 2100-01-01 instead of writing an out-of-range value.
- **RTC stays in sync after accumulated notifications.** The RTC update task now acts on every notification value other than zero; a value above 1 was previously ignored and the RTC was not updated. The boot-time message uses the reentrant `localtime_r()` and checks its result.
- **Crash transcript notifications carry their own key.** A recorded crash transcript was notified as `unknown` with the text `Unknown event`; it now uses `crash_transcript` and its own message.
- **Smaller robustness fixes.** `Ethernet::stop()` no longer calls `esp_eth_stop()` with a null handle. The MQTT error handler tolerates a missing event or error handle. Stopping the NTP server frees queued packets before the queue is deleted. The crash tail is read under the NVS storage lock and ignored when it is larger than 4 KiB. The OTA finalize task releases its operation state and deletes itself if the restart does not happen. `POST /api/theme` reads its body through the shared `recv_full_body()` helper. `POST /api/update/config` accepts a 256-byte body that it previously rejected as invalid.

### Verification

- Verified with the ESP-IDF v6.1.1 firmware build, all C++ host tests, all 42 firmware policy tests (including AddressSanitizer diagnostic buffer checks), legacy migration tests, OpenAPI route drift check, WebUI lint/unit tests and the full 112-test Playwright regression suite.

[Full changelog: v2.4.5...v2.4.6](https://github.com/Xerolux/HB-RF-ETH-ng/compare/v2.4.5...v2.4.6)
