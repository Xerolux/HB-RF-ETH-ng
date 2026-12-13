# HB-RF-ETH REST API Documentation

## Overview

The HB-RF-ETH firmware provides a RESTful HTTP API for configuration and monitoring. All authenticated endpoints require a bearer token obtained through the login endpoint.

**Base URL:** `http://<device-ip>/`

**Authentication:** Token-based authentication using `Authorization: Token <token>` header

**Current Version:** v2.0 (Firmware 2.2.0-Beta.10 or later)

### Recent API Additions

| Feature | Version | Endpoint |
|---------|---------|----------|
| Token Persistence | 2.2.0-Beta.7 | All endpoints (token survives reboots) |
| Enhanced TLS Support | 2.2.0-Beta.10 | All HTTPS endpoints (Mozilla CA bundle) |
| Prometheus Exporter | 2.3.0 | `GET /metrics` on configurable port (default 9100) |
| Syslog Forwarding | 2.3.0 | Configured via `GET/POST /api/monitoring` (`syslog` block) |
| Event Notifications | 2.3.0 | Webhook / Telegram / Email via `notify` block |
| WebSocket Live Log | 2.3.0 | `GET /api/log/stream` (WS upgrade, `?token=…`) |
| Expanded Monitoring Config | 2.3.0 | `GET/POST /api/monitoring` now carries `prometheus`, `syslog`, `notify` blocks |
| Automatic Updates | 2.3.0 | `GET/POST /api/update/config`, `POST /api/update/schedule`, `schedule` block in `GET /api/update/status` |
| MQTT Control Surface (Stage 1) | 2.4.0 | Settings, monitoring toggles and update actions via `<prefix>/command/*`; native HA `update`/`switch`/`number`/`select`/`text` entities — see [WIKI.md, MQTT-API-Referenz](WIKI.md) |
| MQTT Diagnostics (Stage 2) | 2.4.0 | HA event entity (`event/device_events`), journal/log-tail/crash-tail sensors, radio-UART metric entities, `clear_crash_log` command |

The MQTT command surface mirrors the validated write paths of this REST API
(same validators, same persistence); it does not add HTTP endpoints.

## Authentication

### POST /login.json

Authenticate with the device and obtain an access token.

**Request:**
```json
{
  "username": "string",
  "password": "string"
}
```

**Response (200 OK):**
```json
{
  "isAuthenticated": true,
  "token": "string"
}
```

**Response (401 Unauthorized):**
```json
{
  "isAuthenticated": false
}
```

**Example:**
```bash
curl -X POST http://192.168.1.100/login.json \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin"}'
```

---

## System Information

### GET /sysinfo.json

Retrieve system information including firmware version, hardware details, and radio module information.

**Authentication:** Required

**Response (200 OK):**
```json
{
  "sysInfo": {
    "serial": "string",
    "currentVersion": "string",
    "latestVersion": "n/a",
    "rawUartRemoteAddress": "string",
    "memoryUsage": 0.0,
    "cpuUsage": 0.0,
    "supplyVoltage": null,
    "temperature": null,
    "uptimeSeconds": 0,
    "boardRevision": "string",
    "resetReason": "string",
    "ethernetConnected": false,
    "ethernetSpeed": 0,
    "ethernetDuplex": "string",
    "radioModuleType": "string",
    "radioModuleSerial": "string",
    "radioModuleFirmwareVersion": "string",
    "radioModuleBidCosRadioMAC": "string",
    "radioModuleHmIPRadioMAC": "string",
    "radioModuleSGTIN": "string"
  }
}
```

**Fields:**

**System Information:**
- `serial`: Device serial number
- `currentVersion`: Currently installed firmware version
- `latestVersion`: Compatibility placeholder. Automatic update searches were
  removed, so current firmware returns `"n/a"`.
- `boardRevision`: Hardware board revision (e.g., "REV 1.10 (PUB)", "REV 1.8 (SK)")
- `uptimeSeconds`: System uptime in seconds since last boot
- `resetReason`: Reason for last system reset (e.g., "Power-On Reset", "Software Reset", "Watchdog")

**Performance Metrics:**
- `memoryUsage`: Memory usage percentage (0-100)
- `cpuUsage`: CPU usage percentage (0-100)
- `supplyVoltage`: Always `null`; retained for API compatibility because the board has no voltage-sense circuit.
- `temperature`: Always `null`; retained for API compatibility because the classic ESP32 has no supported internal temperature sensor.

**Network Status:**
- `ethernetConnected`: Boolean - Ethernet link status
- `ethernetSpeed`: Link speed in Mbps (10 or 100)
- `ethernetDuplex`: Duplex mode ("Full" or "Half")
- `rawUartRemoteAddress`: Remote address for raw UART connection

**Radio Module:**
- `radioModuleType`: Type of radio module (e.g., "RPI-RF-MOD", "HM-MOD-RPI-PCB")
- `radioModuleSerial`: Radio module serial number
- `radioModuleFirmwareVersion`: Radio module firmware version (e.g., "2.8.6")
- `radioModuleBidCosRadioMAC`: BidCos radio MAC address
- `radioModuleHmIPRadioMAC`: HmIP radio MAC address
- `radioModuleSGTIN`: Radio module SGTIN

**Example:**
```bash
curl -X GET http://192.168.1.100/sysinfo.json \
  -H "Authorization: Token YOUR_TOKEN_HERE"
```

**Example Response:**
```json
{
  "sysInfo": {
    "serial": "A1B2C3D4E5F6",
    "currentVersion": "2.2.0",
    "latestVersion": "n/a",
    "boardRevision": "REV 1.10 (PUB)",
    "uptimeSeconds": 345678,
    "resetReason": "Power-On Reset",
    "rawUartRemoteAddress": "192.168.1.50:2001",
    "memoryUsage": 45.32,
    "cpuUsage": 12.56,
    "supplyVoltage": null,
    "temperature": null,
    "ethernetConnected": true,
    "ethernetSpeed": 100,
    "ethernetDuplex": "Full",
    "radioModuleType": "HM-MOD-RPI-PCB",
    "radioModuleSerial": "KEQ0123456",
    "radioModuleFirmwareVersion": "2.8.6",
    "radioModuleBidCosRadioMAC": "1A2B3C4D",
    "radioModuleHmIPRadioMAC": "ABCDEF01",
    "radioModuleSGTIN": "3014F711A0123456789ABC"
  }
}
```

`supplyVoltage` and `temperature` are compatibility placeholders. Older firmware
published floating ADC data and `-127` respectively; consumers must treat both
fields as unavailable.

**System Monitoring:**

- `uptimeSeconds`: Monitor device stability (frequent reboots indicate issues)
- `resetReason`: Diagnose unexpected reboots:
  - "Watchdog" resets → Software hang or crash
  - "Brownout Reset" → Power supply issues
  - "Panic" → Critical software error
- `boardRevision`: Identify hardware version for support purposes
- `ethernetSpeed`/`ethernetDuplex`: Verify network link quality
  - Expected: 100 Mbit/s Full-Duplex
  - Lower speeds may indicate cable or switch issues

---

## Settings Management

### GET /settings.json

Retrieve current device settings.

**Authentication:** Required

**Response (200 OK):**
```json
{
  "settings": {
    "hostname": "string",
    "useDHCP": true,
    "localIP": "string",
    "netmask": "string",
    "gateway": "string",
    "dns1": "string",
    "dns2": "string",
    "ccuIP": "string",
    "enableIPv6": false,
    "ipv6Mode": "auto",
    "ipv6Address": "string",
    "ipv6PrefixLength": 64,
    "ipv6Gateway": "string",
    "ipv6Dns1": "string",
    "ipv6Dns2": "string",
    "timesource": 0,
    "dcfOffset": 40000,
    "gpsBaudrate": 9600,
    "ntpServer": "string",
    "ledBrightness": 100,
    "ledPrograms": {
      "idle": 1,
      "ccu_disconnected": 5,
      "ccu_connected": 6,
      "update_available": 4,
      "error": 10,
      "booting": 4,
      "update_in_progress": 5
    },
    "flashPause": true,
    "systemLogEnabled": false
  }
}
```

**Fields:**

**Network Settings:**
- `hostname`: Device hostname (max 63 characters, alphanumeric and hyphens)
- `useDHCP`: Enable/disable DHCP for IPv4
- `localIP`: Static IPv4 address (used when DHCP is disabled)
- `netmask`: Network mask (used when DHCP is disabled)
- `gateway`: Default gateway (used when DHCP is disabled)
- `dns1`: Primary DNS server (IPv4)
- `dns2`: Secondary DNS server (IPv4)
- `ccuIP`: CCU IP address (supports both IPv4 and IPv6)

**IPv6 Settings:**
- `enableIPv6`: Enable/disable IPv6
- `ipv6Mode`: IPv6 configuration mode ("auto" for SLAAC or "static")
- `ipv6Address`: Static IPv6 address (when mode is "static")
- `ipv6PrefixLength`: IPv6 prefix length (1-128, typically 64)
- `ipv6Gateway`: IPv6 default gateway (when mode is "static")
- `ipv6Dns1`: Primary DNS server (IPv6, when mode is "static")
- `ipv6Dns2`: Secondary DNS server (IPv6, when mode is "static")

**Time Settings:**
- `timesource`: Time source (0 = NTP, 1 = DCF77, 2 = GPS)
- `dcfOffset`: DCF77 signal offset in microseconds (-60000 to 60000)
- `gpsBaudrate`: GPS module baud rate (4800, 9600, 19200, 38400, 57600, 115200)
- `ntpServer`: NTP server hostname or IP (max 64 characters)

**System Settings:**
- `ledBrightness`: LED brightness (0-100)
- `ledPrograms`: LED patterns for the persisted device states. The legacy
  `update_available` slot remains for settings compatibility; the firmware no
  longer performs an automatic update search that would activate it.
- `flashPause`: Compatibility field that is always reported and enforced as `true`. A system restart holds the Ethernet PHY in hardware reset for ~35 seconds before the ESP32 reboots, allowing the connected CCU's link-loss watchdog to clear stale radio-module connections. Older backups containing `false` cannot disable Restart Sync.
- `systemLogEnabled`: When `true`, the in-device ring-buffer system log is active and can be read via `/api/log`. Managed from the System Log page rather than the Settings page, but returned here for visibility.

**Example:**
```bash
curl -X GET http://192.168.1.100/settings.json \
  -H "Authorization: Token YOUR_TOKEN_HERE"
```

### POST /settings.json

Update device settings.

**Authentication:** Required

**Request:**
```json
{
  "hostname": "HB-RF-ETH-001",
  "useDHCP": false,
  "localIP": "192.168.1.100",
  "netmask": "255.255.255.0",
  "gateway": "192.168.1.1",
  "dns1": "8.8.8.8",
  "dns2": "8.8.4.4",
  "timesource": 0,
  "dcfOffset": 40000,
  "gpsBaudrate": 9600,
  "ntpServer": "pool.ntp.org",
  "ledBrightness": 80
}
```

**Response (200 OK):**
```json
{
  "settings": {
    // Updated settings object
  }
}
```

**Validation:**

All settings are validated on the backend before being applied. Invalid values will be rejected with a 400 Bad Request response.

**Network Validation:**
- `hostname`: Must be valid DNS hostname (alphanumeric, hyphen, dot), max 32 chars
- `localIP`, `netmask`, `gateway`, `dns1`, `dns2`: Must be valid IPv4 addresses
- `ccuIP`: Must be valid IPv4 or IPv6 address
- `ipv6Address`, `ipv6Gateway`, `ipv6Dns1`, `ipv6Dns2`: Must be valid IPv6 addresses
- `ipv6PrefixLength`: Must be between 1 and 128

**Time Validation:**
- `ntpServer`: Valid hostname or IP address, max 64 chars, must comply with DNS naming rules
- `dcfOffset`: -60000 to 60000 microseconds
- `gpsBaudrate`: Must be one of: 4800, 9600, 19200, 38400, 57600, 115200

**System Validation:**
- `ledBrightness`: 0-100

**Security Note:** All string inputs are validated for length and content to prevent buffer overflow and injection attacks. The backend performs comprehensive validation including:
- String length validation before buffer operations
- IP address format validation (both IPv4 and IPv6)
- Hostname and domain name DNS compliance checking
- Port number range validation
- Monitoring input validation for MQTT and CheckMK

**Example:**
```bash
curl -X POST http://192.168.1.100/settings.json \
  -H "Authorization: Token YOUR_TOKEN_HERE" \
  -H "Content-Type: application/json" \
  -d @settings.json
```

---

## Monitoring Configuration

### GET /api/monitoring

Retrieve monitoring configuration for MQTT, CheckMK, Prometheus, Syslog forwarding, and event notifications.

**Authentication:** Required

**Response (200 OK):**
```json
{
  "mqtt": {
    "enabled": false,
    "server": "",
    "port": 1883,
    "user": "",
    "password": "",
    "topicPrefix": "hb-rf-eth",
    "haDiscoveryEnabled": false,
    "haDiscoveryPrefix": "homeassistant",
    "tlsEnable": false,
    "tlsSkipVerify": false,
    "tlsCaCertsSet": false,
    "tlsCertfileSet": false,
    "tlsKeyfileSet": false,
    "commandEnabled": true,
    "commandTokenSet": false
  },
  "checkmk": {
    "enabled": false,
    "port": 6556,
    "allowedHosts": ""
  },
  "prometheus": {
    "enabled": false,
    "port": 9100,
    "allowedHosts": ""
  },
  "syslog": {
    "enabled": false,
    "server": "",
    "port": 514,
    "transport": 0,
    "minSeverity": 5,
    "hostname": ""
  },
  "notify": {
    "enabled": false,
    "channels": 0,
    "cooldownSeconds": 300,
    "eventMask": 2047,
    "eventMaskSupported": 2047,
    "webhookUrl": "",
    "webhookSecretSet": false,
    "telegramTokenSet": false,
    "telegramChatId": "",
    "smtpServer": "",
    "smtpPort": 587,
    "smtpTls": 1,
    "smtpUser": "",
    "smtpPasswordSet": false,
    "smtpFrom": "",
    "smtpTo": ""
  }
}
```

**Fields:**

**MQTT:**
- `enabled`: Enable/disable MQTT client
- `server`: MQTT broker hostname or IP address
- `port`: MQTT broker port (default: 1883, range: 1-65535)
- `user`: Optional username
- `password`: Optional password; an empty string keeps the stored password unchanged
- `topicPrefix`: Topic prefix for published entities and status messages
- `haDiscoveryEnabled`: Enable Home Assistant auto-discovery payloads
- `haDiscoveryPrefix`: Discovery prefix used for Home Assistant
- `tlsEnable`: Connect to the broker via TLS (port 8883 by default)
- `tlsSkipVerify`: Skip TLS certificate / hostname verification (insecure; lab only)
- `tlsCaCertsSet`: `true` if a custom CA bundle is stored (PEM). Use `tlsCaCertsClear=true` to remove.
- `tlsCertfileSet`: `true` if a client certificate (mTLS) is stored
- `tlsKeyfileSet`: `true` if a client key (mTLS) is stored
- `commandEnabled`: When `false`, the device does **not** subscribe to `<prefix>/command/#` and silently drops every command. Default: `true`.
- `commandTokenSet`: `true` if a shared-secret token has been configured. The token itself is never returned by the API. Send `commandTokenClear=true` to remove it, or a new `commandToken` value to replace it.

**CheckMK:**
- `enabled`: Enable/disable CheckMK agent
- `port`: CheckMK agent port (default: 6556, range: 1-65535)
- `allowedHosts`: Comma-separated list of allowed IP addresses/ranges (validated for IPv4/IPv6 format)

**Prometheus:**
- `enabled`: Enable/disable the Prometheus metrics exporter
- `port`: HTTP port the `/metrics` endpoint listens on (default: 9100, range: 1-65535)
- `allowedHosts`: Comma-separated source-IP allowlist (Prometheus scrapes carry no auth; the IP filter is the gate)

**Syslog:**
- `enabled`: Enable/disable Syslog forwarding
- `server`: Syslog server hostname or IP
- `port`: Syslog server port (default: 514)
- `transport`: `0` = UDP, `1` = TCP, `2` = TLS-over-TCP. The TLS transport takes the shared net-fetch mutex, so it is briefly deferred while a manual firmware upload is active.
- `minSeverity`: Minimum severity to forward (`0` = EMERG … `7` = DEBUG)
- `hostname`: Override the hostname tag in forwarded messages; empty = device hostname

**Event Notifications:**
- `enabled`: Master switch for the notification subsystem
- `channels`: Bitmask of active channels (`1` = webhook, `2` = Telegram, `4` = email)
- `cooldownSeconds`: Per-event-type dedupe window; only one notification per event type is sent within this window
- `eventMask`: Bitmask selecting which events trigger a notification. Writable. A value of `0` means "notify about nothing"; the test notification is delivered regardless of this mask. Values with bits outside `eventMaskSupported` are rejected with `400`.
- `eventMaskSupported`: Read-only. Bitmask of every event this firmware can emit — use it to render the selection instead of hardcoding the list. Sending it back is rejected.

  | Bit | Value | Event |
  |-----|-------|-------|
  | 0 | 1 | Ethernet link lost |
  | 1 | 2 | Ethernet link restored |
  | 2 | 4 | Radio module stopped responding |
  | 3 | 8 | Radio module detected |
  | 4 | 16 | MQTT connection lost |
  | 5 | 32 | MQTT connection restored |
  | 6 | 64 | Factory reset triggered |
  | 7 | 128 | Restart triggered |
  | 8 | 256 | CCU connected |
  | 9 | 512 | CCU disconnected (explicit disconnect or keep-alive timeout — the detail text distinguishes them) |
  | 10 | 1024 | Free heap dropped below the watchdog threshold |

  A device upgrading from a firmware without this field keeps receiving every event: the stored configuration has no `eventMask` key, so the factory default (all bits set) stays in effect.
- `webhookUrl` / `webhookSecret` (`webhookSecretSet`): HTTP POST target and shared secret (sent as `X-HB-RF-ETH-Secret` header). Secret write-only.
- `telegramToken` (`telegramTokenSet`) / `telegramChatId`: Telegram bot token and target chat ID. Token write-only.
- `smtpServer` / `smtpPort` / `smtpTls` (`0` = none, `1` = STARTTLS, `2` = implicit TLS) / `smtpUser` / `smtpPassword` (`smtpPasswordSet`) / `smtpFrom` / `smtpTo`: SMTP relay configuration. Password write-only. Note: an SMTP send holds the net-fetch mutex for the duration of the SMTP session; an active manual firmware upload defers event delivery until the upload completes.

**Example:**
```bash
curl -X GET http://192.168.1.100/api/monitoring \
  -H "Authorization: Token YOUR_TOKEN_HERE"
```

### POST /api/monitoring

Update monitoring configuration.

**Authentication:** Required

**Request:**
```json
{
    "mqtt": {
      "enabled": true,
      "server": "mqtt.local",
      "port": 1883,
      "user": "hb-rf-eth",
      "password": "secret",
      "topicPrefix": "hb-rf-eth",
      "haDiscoveryEnabled": true,
      "haDiscoveryPrefix": "homeassistant",
      "tlsEnable": false,
      "tlsSkipVerify": false,
      "commandEnabled": true,
      "commandToken": "my-shared-secret-123",
      "commandTokenClear": false
  },
  "checkmk": {
    "enabled": true,
    "port": 6556,
    "allowedHosts": "192.168.1.0/24,10.0.0.5"
  }
}
```

**Command token validation:** the token must be 8–63 characters long and may
only contain `A–Z a–z 0–9 - _ .`. It is embedded verbatim in MQTT payloads
and Home Assistant discovery JSON, so any other character is rejected.

**Response (200 OK):**
```json
{
  "success": true
}
```

**Error responses:**
- `400 Bad Request` — invalid JSON or field validation error
- `503 Service Unavailable` — another exclusive operation (OTA/update) is active, or insufficient free memory to start the requested monitoring workers
- `507 Insufficient Storage` — NVS partition does not have enough space for the configuration
- `500 Internal Server Error` — unexpected persistence or worker failure

**Example:**
```bash
curl -X POST http://192.168.1.100/api/monitoring \
  -H "Authorization: Token YOUR_TOKEN_HERE" \
  -H "Content-Type: application/json" \
  -d @monitoring-config.json
```

---

## Update Search

The device can look up which firmware and WebUI versions have been published
and compare them with what is installed. The search reports only; installing
happens through `POST /api/update/install` below or the manual upload to
`POST /ota_update` (firmware) / `POST /api/webui/update` (WebUI).

By default the search runs **only on request** — the automatic-update mode
ships as `off`, so an unattended device never opens an outbound connection of
its own accord. An operator can opt in per device via
`POST /api/update/config` (modes `notify`, `auto_webui`, `auto_all`); see the
config endpoint below for what each mode does and which gates protect an
unattended install.

### GET /api/update/status

Read the result of the last search. Does not start one.

**Authentication:** Required

**Response (200 OK):**
```json
{
  "state": "idle",
  "everChecked": true,
  "channel": "stable",
  "lastCheck": 1789012345,
  "cooldownRemainingSec": 0,
  "runningFirmware": "2.2.7-Beta.8",
  "runningWebui": "1.0.0",
  "latestFirmware": "2.2.5",
  "latestWebui": "1.0.0",
  "firmwareUpdateAvailable": false,
  "webuiUpdateAvailable": false,
  "notesUrl": "https://github.com/Xerolux/HB-RF-ETH-ng/releases/tag/v2.2.5",
  "lastError": "",
  "lastSkipReason": "",
  "install": {
    "state": "idle",
    "target": "firmware",
    "progress": 0,
    "version": "",
    "error": ""
  },
  "schedule": {
    "mode": "off",
    "channel": "stable",
    "intervalHours": 24,
    "windowStart": 3,
    "windowLength": 2,
    "idleOnly": true,
    "nextCheckIn": 0,
    "installBlocked": null,
    "lastSeenCheck": 0,
    "seenFirmware": "",
    "seenWebui": "",
    "pending": null,
    "stage": null
  }
}
```

| Field | Meaning |
|-------|---------|
| `state` | `"idle"` or `"running"`. Poll until it leaves `"running"`. |
| `everChecked` | `false` until a search has completed successfully. While it is `false`, no statement about updates has been made — this is not the same as "up to date". |
| `lastCheck` | Unix seconds of the last completed search, or `0` when never, or when the clock was not yet synchronised. |
| `cooldownRemainingSec` | Seconds until a new search may be triggered, `0` when none is active. The window starts at the accepted attempt (including one that later skips), so this — not `lastCheck` — is the basis for a "try again in X seconds" hint. |
| `latestFirmware` / `latestWebui` | Newest published versions on the selected channel. |
| `firmwareUpdateAvailable` / `webuiUpdateAvailable` | True only when the published version is strictly newer than the running one. A device on a pre-release is therefore never offered an older stable build. |
| `lastError` | Set when the search failed (network, TLS, malformed manifest). |
| `lastSkipReason` | Set when the search did not run, for example because too little memory was free. **A skip is not a result.** Never render it as "no update found". |

`lastError` and `lastSkipReason` are mutually exclusive and both are cleared by
a successful search.

The `install` block reports an online installation (`POST /api/update/install`):

| Field | Meaning |
|-------|---------|
| `state` | `idle`, `preparing`, `downloading`, `verifying`, `finalizing`, `success`, `error`. `finalizing` (firmware only) means the image is verified and selected and the restart is imminent. |
| `target` | `"firmware"` or `"webui"`. |
| `progress` | 0-100 while `downloading`. |
| `version` | Target version once the manifest was validated. |
| `error` | Reason when `state` is `error`. A failed install never changes what is running; the device stays fully operational without a reboot. |

The `schedule` block reports the automatic-update configuration and its state
(firmware ≥ 2.3.0; older devices have no block and every client-side default
applies):

| Field | Meaning |
|-------|---------|
| `mode` | `off`, `notify`, `auto_webui` or `auto_all`. `off` guarantees no scheduled network activity. |
| `channel` | Persisted channel used by scheduled searches and installs (`POST /api/update/check` without a body uses it too). |
| `intervalHours` | Search interval, 6–168 h. |
| `windowStart` / `windowLength` | Maintenance window in device local time (see the time zone setting); the window wraps midnight. |
| `idleOnly` | When `true`, unattended installs wait for a quiet CCU session (no raw-UART client for ≥ 5 minutes). |
| `nextCheckIn` | Estimated seconds until the next scheduled search (`0` when none is scheduled). Hourly granularity. |
| `installBlocked` | Why a *wanted* install is waiting: `no_valid_time` (clock unsynchronised — §4.3 postpones, never fails), `outside_window`, `session_active`, `busy`; `null` when nothing is blocked. |
| `lastSeenCheck` / `seenFirmware` / `seenWebui` | Persisted record of the last successful search, so a fresh boot can display something before the first fetch. |
| `pending` | `{"target": "firmware"\|"webui", "version": "…"}` when an operator-scheduled one-shot install is staged for the next window, else `null`. Survives reboots, expires after 7 days. |
| `stage` | `{"firmware": "…", "webui": "…"}` while a two-stage update is mid-flight (firmware installed, WebUI follows after the reboot), else `null`. |

---

### POST /api/update/install

Start one online installation. The device itself downloads the release
artifact named by its own manifest over HTTPS, verifies SHA-256 before
anything is activated, and streams it into flash with the monitoring workers
paused (their memory pays for the TLS session). Firmware installs end in an
automatic restart; WebUI installs remount the image without a restart.

The request **never carries a URL** — the download address comes exclusively
from the device manifest and is re-checked against a host allowlist
(`github.com`, `githubusercontent.com`) before the first byte is fetched.

**Authentication:** Required

**Request:**
```json
{ "target": "firmware" }
```

`target` is `"firmware"` or `"webui"`. The manifest channel is the channel of
the last search (the persisted channel before the first one).

**Response (202 Accepted):**
```json
{ "outcome": "accepted", "target": "firmware" }
```

Other outcomes: `busy` (503, an installation or device operation is already
running), `invalid_target` (400), `unavailable` (503, the worker could not be
started). Progress and result arrive through the `install` block of
`GET /api/update/status`.

---

### GET /api/update/config

Read the automatic-update configuration (all fields also appear in the
`schedule` block of the status endpoint).

**Authentication:** Required

**Response (200 OK):**
```json
{
  "mode": "off",
  "channel": "stable",
  "intervalHours": 24,
  "windowStart": 3,
  "windowLength": 2,
  "idleOnly": true
}
```

### POST /api/update/config

Change the automatic-update configuration. Fields are optional; anything
absent keeps its current value, and the whole effective configuration is
validated before anything is applied (settings discipline: validate →
snapshot → apply → save, with rollback on a failed durable write).

**Authentication:** Required

**Request (all fields optional):**
```json
{
  "mode": "auto_webui",
  "channel": "beta",
  "intervalHours": 24,
  "windowStart": 3,
  "windowLength": 2,
  "idleOnly": true
}
```

| Field | Values |
|-------|--------|
| `mode` | `off` (no scheduled activity — default after a firmware update), `notify` (scheduled search only, nothing is ever flashed; default on factory-fresh devices), `auto_webui` (search + install WebUI updates in the window), `auto_all` (search + install firmware, then WebUI after the reboot, in the window). |
| `channel` | `stable` or `beta`; used by every scheduled search and install. |
| `intervalHours` | 6–168. |
| `windowStart` | 0–23 (local hour). |
| `windowLength` | 1–24 hours. |
| `idleOnly` | `true`/`false`. |

**Response (200 OK):** the saved configuration (same shape as GET).

Errors: `400 invalid_mode` / `invalid_channel` / `invalid_config` (range
violation), `500 save_failed`.

What the scheduler does with it: the first search runs 10–70 minutes after
boot (MAC-derived jitter), then every `intervalHours`; failed searches back
off 1 h → 2 h → 4 h before waiting a full interval (skips never count as
failures). In an auto mode, an install starts only when the local clock is
synchronised, the window is open and (with `idleOnly`) no CCU client has been
connected for 5 minutes — otherwise `installBlocked` in the status names the
reason and the manual install remains available at any time.

---

### POST /api/update/schedule

Schedule exactly one install for the next maintenance window — the
operator-facing "Im Wartungsfenster installieren". Independent of the
automatic mode (works with `off` and `notify` too). The entry persists across
reboots and expires after 7 days.

**Authentication:** Required

**Request:**
```json
{ "target": "firmware" }
```

or cancel:

```json
{ "cancel": true }
```

The version is **not** part of the request: the device stages exactly the
version the last successful search reported, so an operator schedules what
they saw. At window time the installer re-fetches the manifest and re-verifies
version, host, size and digest — if the manifest meanwhile names a newer
release, that newer one installs (never a downgrade).

**Response (202 Accepted):**
```json
{ "outcome": "scheduled", "target": "firmware", "version": "2.3.0" }
```

**Response (200 OK):** `{"outcome":"cancelled"}` or
`{"outcome":"nothing_scheduled"}`.

**Response (409 Conflict):** `{"outcome":"no_search_result"}` — schedule
requires a completed search that found the target update. Errors: `400
invalid_target`.

A scheduled firmware install with a pending WebUI update becomes the same
two-stage transaction an automatic one is: firmware first, reboot, then the
WebUI (visible as `stage` in the status).

---

### POST /api/update/check

Start one search. Returns immediately; the work runs on its own task, so an
HTTP worker is never held for the duration of a TLS exchange. Poll
`GET /api/update/status` for the outcome.

**Authentication:** Required

**Request (optional):**
```json
{ "channel": "stable" }
```

`channel` is `"stable"` or `"beta"`. Any other value is rejected with
`400` and `invalid_channel`. Without a `channel` the persisted channel from
`POST /api/update/config` applies; an explicit value overrides it for this
search (the WebUI keeps the two in sync).

**Response (202 Accepted):**
```json
{ "outcome": "accepted", "channel": "stable" }
```

**Response (200 OK)** when the request was understood but no search was
started:

| `outcome` | Meaning |
|-----------|---------|
| `busy` | A search is already running. |
| `cooldown` | The last attempt was less than 60 seconds ago. The body then carries `cooldownRemainingSec`, the exact seconds until the next attempt is allowed. |

**Response (503 Service Unavailable):** `outcome` is `unavailable` when the
worker task could not be created.

A search is refused before any network activity when a firmware installation
is in progress, or when another outbound TLS operation holds the device-wide
network gate. (A WebUI upload does not gate the search; both were verified to
run concurrently on hardware.) When the free heap is below the fetch budget,
the search first releases the monitoring workers — the same transaction an
OTA restart uses — and measures again; only if the heap is still short does
the search skip, with the post-release figures in the reason. The reason then
appears in `lastSkipReason`.

---

## Firmware Management

### GET /api/ota_status

Report progress of an OTA firmware upload (manual `POST /ota_update`).

**Authentication:** Required

**Response (200 OK):**
```json
{
  "status": "downloading",
  "progress": 42,
  "error": null
}
```

`status` is one of `"idle"`, `"downloading"`, `"success"`, `"failed"`.

---

### POST /ota_update

Upload and install a firmware update from a local file. This is the only
firmware installation endpoint; the device does not fetch an image from a URL.

**Authentication:** Required

**Request:**
- Content-Type: `application/octet-stream`
- Body: raw firmware binary

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Firmware update completed, restarting in 3 seconds..."
}
```

**Response (400 Bad Request):**
```json
{
  "error": "Invalid firmware file"
}
```

**Note:** After a successful upload, the device restarts automatically after a short delay.

**Example:**
```bash
curl -X POST http://192.168.1.100/ota_update \
  -H "Authorization: Token YOUR_TOKEN_HERE" \
  -H "Content-Type: application/octet-stream" \
  --data-binary @firmware_2_1_0.bin
```

## System Log Management

### GET /api/log

Retrieve the system log buffer as plain text.

**Authentication:** Required

**Query Parameters:**
- `offset` (optional): Byte offset to retrieve logs from (for pagination)

**Response Headers:**
- `X-Log-Total`: Total bytes written to the log buffer

**Response (200 OK):**
```
text/plain - Raw log content

boot: Formatted one FS partition
I (23) esp_image: segment 0: paddr=0x001000 vaddr=0x40080000 size=0x02f4ac ( 194732) map
...
```

**Example:**
```bash
curl -X GET http://192.168.1.100/api/log \
  -H "Authorization: Token YOUR_TOKEN_HERE"

# With offset parameter
curl -X GET "http://192.168.1.100/api/log?offset=1024" \
  -H "Authorization: Token YOUR_TOKEN_HERE"
```

---

## System Control

### POST /api/restart

Restart the device.

**Authentication:** Required

**Request:** Empty POST request

**Response (200 OK):**
```json
{
  "status": "restarting"
}
```

**Note:** Device will restart immediately. The HTTP connection will be closed.

**Example:**
```bash
curl -X POST http://192.168.1.100/api/restart \
  -H "Authorization: Token YOUR_TOKEN_HERE"
```

---

## Error Responses

All endpoints may return the following error responses:

### 401 Unauthorized
```json
{
  "error": "Unauthorized"
}
```
Returned when authentication is required but not provided or invalid.

### 400 Bad Request
```json
{
  "error": "Invalid request"
}
```
Returned when request data is malformed or validation fails.

### 500 Internal Server Error
```json
{
  "error": "Internal server error"
}
```
Returned when an internal error occurs.

---

## Security Considerations

1. **Default Password**: The default admin password is `admin`. **Change this immediately after first login.**

2. **Token Storage**: Tokens are stored in `localStorage` and expire on device reboot or after inactivity-based logout.

3. **HTTPS**: The device does not use HTTPS by default. For production deployments, consider using a reverse proxy with SSL/TLS.

4. **Monitoring Access**: Restrict CheckMK access to trusted hosts and protect MQTT broker credentials appropriately.

5. **Rate Limiting**: Login attempts are rate-limited to prevent brute-force attacks.

6. **Network Access**: Restrict network access to the device's management interface using firewall rules.

---

## Complete Example Workflow

```bash
# 1. Login and get token
TOKEN=$(curl -s -X POST http://192.168.1.100/login.json \
  -H "Content-Type: application/json" \
  -d '{"password":"admin"}' | jq -r '.token')

# 2. Get system info
curl -X GET http://192.168.1.100/sysinfo.json \
  -H "Authorization: Token $TOKEN" | jq

# 3. Get current settings
curl -X GET http://192.168.1.100/settings.json \
  -H "Authorization: Token $TOKEN" | jq

# 4. Update LED brightness
curl -X POST http://192.168.1.100/settings.json \
  -H "Authorization: Token $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "hostname": "HB-RF-ETH",
    "useDHCP": true,
    "timesource": 0,
    "ntpServer": "pool.ntp.org",
    "ledBrightness": 50
  }'

# 5. Enable MQTT monitoring
curl -X POST http://192.168.1.100/api/monitoring \
  -H "Authorization: Token $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "mqtt": {
      "enabled": true,
      "server": "mqtt.local",
      "port": 1883,
      "topicPrefix": "hb-rf-eth"
    }
  }'
```

---

## WebSocket / Real-time Updates

### GET /api/log/stream (WebSocket upgrade)

Live log stream pushed from the device to one or more browser tabs. Each
log line that enters the on-device ring buffer is sent immediately as a
WebSocket TEXT frame. Up to 4 concurrent subscribers are supported.

The browser cannot attach `Authorization` headers to a WebSocket upgrade,
so the auth token is passed in the query string and validated before the
protocol upgrade is accepted:

```
ws://<device>/api/log/stream?token=<token>&offset=<absolute-byte-offset>
```

After a successful upgrade, the server sends an atomic catch-up snapshot as
four application-level frames:

1. `stream snapshot <end-offset>\n`
2. `stream backlog <byte-count>\n`
3. the raw backlog (omitted when byte-count is zero)
4. `stream connected <end-offset>\n`

Clients mark the stream ready only after the final frame. Subsequent log frames
use `stream data <end-offset>\n<raw-log-bytes>`. The absolute byte range lets a
client discard stale queued frames and detect a dropped range; reconnecting
with its last offset retrieves that range from the ring buffer without
duplicating already displayed lines.

The server unregisters subscribers when the underlying HTTP session closes;
queue overflow closes affected streams so clients recover from the ring
snapshot instead of silently losing data. The firmware supports up to four
acknowledged subscribers at once.

Older firmware versions do not have this endpoint — clients should fall
back to polling `GET /api/log` if the upgrade fails.

### GET /api/webui/status

Returns the standalone WebUI partition state and the authoritative
firmware/WebUI compatibility result. `version` is the external image version;
`effectiveVersion` and `source` identify what is actually served. Important
fields are `manifestValid`, `compatible`, `apiVersion`,
`supportedApiVersion`, `minFirmwareVersion`, `firmwareVersion`, and
`compatibilityStatus`.

An external image is served only when its API exactly matches the firmware API
and the running firmware is at least its declared minimum. Otherwise `source`
is `embedded`, and the embedded recovery UI displays a persistent warning.

### POST /api/webui/update

Uploads a raw 320-KiB SPIFFS WebUI image as `application/octet-stream`.
Release-driven clients should send:

```text
X-WebUI-SHA256: <64 hex characters>
X-WebUI-API-Version: <positive integer>
X-WebUI-Min-Firmware-Version: <semantic firmware version>
```

The two compatibility headers must be supplied together. They are checked
before flash is erased. The internal image manifest is checked again after
writing and remains authoritative. A mismatch returns `409 Conflict`; an image
that fails post-write validation is invalidated and the embedded WebUI remains
active.

### GET /metrics (Prometheus exporter, separate port)

Plain-text Prometheus exposition served on a dedicated HTTP listener
configured via `monitoring.prometheus.port` (default 9100). Auth is via
source-IP allowlist (`monitoring.prometheus.allowedHosts`) since Prometheus
cannot send bearer tokens.

Exposed metrics (non-exhaustive):
- `hbrfeth_info{version,project}` (gauge, =1)
- `hbrfeth_uptime_seconds` (counter)
- `hbrfeth_heap_free_bytes{type="internal|default"}` (gauge)
- `hbrfeth_heap_largest_free_block` (gauge)
- `hbrfeth_cpu_usage_percent`, `hbrfeth_memory_usage_percent` (gauge)
- `hbrfeth_eth_link_up`, `hbrfeth_mqtt_connected` (gauge)
- `hbrfeth_rf_module{type="..."}` (gauge)
- `hbrfeth_udp_rx_frames_total`, `hbrfeth_udp_tx_frames_total`,
  `hbrfeth_udp_keepalive_total`, `hbrfeth_udp_drop_total` (counter)
- `hbrfeth_notify_sent_total`, `hbrfeth_notify_failed_total`,
  `hbrfeth_notify_suppressed_total` (counter)
- `hbrfeth_udp_queue_wait_max_us` (gauge) — longest time a received CCU
  datagram waited between the lwIP receive callback and the handler task
  being scheduled. High-water mark since boot.
- `hbrfeth_udp_queue_depth_max` (gauge) — highest observed occupancy of the
  32-slot receive queue.
- `hbrfeth_udp_queue_wait_over_10ms_total`,
  `hbrfeth_udp_queue_wait_over_100ms_total`,
  `hbrfeth_udp_queue_wait_over_1s_total` (counter) — disjoint buckets, so one
  slow datagram is counted exactly once. Use these to tell a single outlier
  apart from sustained stalling.
- `hbrfeth_nvs_entries{state="used|free|available|total"}` (gauge) and
  `hbrfeth_nvs_namespaces` (gauge) — occupancy of the 16 KiB NVS partition,
  which holds the device settings together with MQTT credentials, TLS key
  material, theme state and the WebUI record. Exhausting it does not announce
  itself; writes simply start failing, which users experience as settings
  that will not save or that vanish after an update. Also published to MQTT
  as `status/nvs_used_entries`, `status/nvs_free_entries` and
  `status/nvs_usage` (percent, announced as a Home Assistant diagnostic
  entity).

### Diagnosing delayed switching commands

If commands to the CCU execute late, these metrics separate the two possible
causes. A rising `hbrfeth_udp_queue_wait_max_us` together with a non-zero
`hbrfeth_udp_queue_wait_over_1s_total` means the datagram reached the device
promptly but waited for the handler task — the delay is on the device. If
both stay near zero while the delay is still observed, the device forwarded
everything without hesitation and the delay is upstream of it.

The same four figures are published to MQTT as
`status/ccu_queue_wait_max_ms`, `status/ccu_queue_depth_max`,
`status/ccu_delayed_frames` and `status/ccu_dropped_frames`, and announced as
Home Assistant diagnostic entities, so no Prometheus scrape is required.

## Rate Limiting

- Login endpoint: Maximum 5 attempts per minute per IP address
- Other endpoints: No rate limiting (authenticated endpoints only)

## API Versioning

The current API version is **v2.0**. Breaking changes will be introduced in new major versions.

## Support

For issues, feature requests, or questions:
- GitHub: https://github.com/Xerolux/HB-RF-ETH-ng
- Original Project: https://github.com/alexreinert/HB-RF-ETH
