<div align="center">

# HB-RF-ETH-ng

**Modernisierte HomeMatic Netzwerk-Firmware | ESP-IDF 6.1.1**

[![GitHub Release][releases-shield]][releases]
[![GitHub Activity][commits-shield]][commits]
[![License][license-shield]](LICENSE.md)

<p align="center">
  <strong>Funkverbindung steht? Dann schick mir einen Stern oder einen Kaffee über die Leitung. ☕</strong><br>
  <a href="https://github.com/Xerolux/HB-RF-ETH-ng"><img src="https://img.shields.io/github/stars/Xerolux/HB-RF-ETH-ng?style=for-the-badge&logo=github&logoColor=white&label=Stern%20geben&color=f7b52c" alt="Stern auf GitHub geben"></a>
  <a href="https://github.com/sponsors/xerolux"><img src="https://img.shields.io/badge/Sponsor%20on%20GitHub-ea4aaa?logo=githubsponsors&logoColor=white&style=for-the-badge" alt="Sponsor on GitHub"></a>
  <a href="https://www.patreon.com/c/Xerolux"><img src="https://img.shields.io/badge/Join%20on-Patreon-141518?logo=patreon&logoColor=white&style=for-the-badge" alt="Join on Patreon"></a>
  <a href="https://ko-fi.com/xerolux"><img src="https://img.shields.io/badge/Tip%20on-Ko--fi-ff5e5b?logo=ko-fi&logoColor=white&style=for-the-badge" alt="Tip on Ko-fi"></a>
  <a href="https://www.buymeacoffee.com/xerolux"><img src="https://img.shields.io/badge/Buy%20Me%20A%20Coffee-xerolux-ffdd00?logo=buy-me-a-coffee&logoColor=black&style=for-the-badge" alt="Buy Me A Coffee"></a>
  <a href="https://paypal.me/xerolux"><img src="https://img.shields.io/badge/PayPal-xerolux-0070ba?logo=paypal&logoColor=white&style=for-the-badge" alt="PayPal"></a>
  <a href="https://ts.la/sebastian564489"><img src="https://img.shields.io/badge/Tesla-Referral-cc0000?logo=tesla&logoColor=white&style=for-the-badge" alt="Tesla referral"></a>
</p>

[![Release Management](https://github.com/Xerolux/HB-RF-ETH-ng/actions/workflows/release.yml/badge.svg)](https://github.com/Xerolux/HB-RF-ETH-ng/actions/workflows/release.yml)

</div>

## Modernisierte Fork von Xerolux (2025)

Diese Version ist eine modernisierte und aktualisierte Fork der originalen HB-RF-ETH Firmware von Alexander Reinert. Die Firmware basiert auf ESP-IDF 6.1.1 und ist für moderne Toolchains optimiert.

> Alle detaillierten Änderungen pro Version finden Sie im [CHANGELOG.md](CHANGELOG.md).

### Worum es geht
Dieses Repository enthält die Firmware für die HB-RF-ETH Platine, welches es ermöglicht, ein Homematic Funkmodul HM-MOD-RPI-PCB oder RPI-RF-MOD per Netzwerk an eine debmatic oder piVCCU3 Installation anzubinden.

Hierbei gilt, dass bei einer debmatic oder piVCCU3 Installation immer nur ein Funkmodul angebunden werden kann, egal ob die Anbindung direkt per GPIO Leiste, USB mittels HB-RF-USB(-2) Platine oder per HB-RF-ETH Platine erfolgt.

---

📖 **Umfassende Dokumentation zu Funktionen, Installation, Home Assistant Integration und vielem mehr finden Sie im [offiziellen Wiki](https://github.com/Xerolux/HB-RF-ETH-ng/wiki).**

---

### Kurzüberblick
- Firmware für HB-RF-ETH mit Unterstützung für `HM-MOD-RPI-PCB`, `RPI-RF-MOD` und `HmIP-RFUSB`
- Moderne WebUI auf Basis von Vue 3, Vite und Bootstrap 5 (Dark/Light; Deutsch, Englisch, Französisch und Italienisch)
- Login mit Benutzername und Passwort: Standard-Benutzername `admin`, das bestehende Administrator-Passwort bleibt nach Updates erhalten und der Benutzername kann in den Einstellungen geändert werden.
- Dashboard, Kopfzeile und Browser-Tab zeigen den unter Einstellungen/Netzwerk gesetzten Hostnamen, damit mehrere HB-RF-ETH-ng Geräte sofort unterscheidbar sind.
- System-Log bleibt nach Aktivierung auch über einen Reboot aktiv; beim Deaktivieren bleibt es nach dem nächsten Start wieder aus.
- **Monitoring via MQTT** (mit Home Assistant Auto-Discovery, TLS/mTLS, Kommando-Token) und CheckMK
- Firmware-Updates per lokalem `.bin`-Upload oder geprüftem Online-Download
  in der WebUI; automatische Suche und Installation sind optional konfigurierbar.
- ESP-IDF 6.1.1 Toolchain (native `idf.py` Builds), GCC 15.2 (xtensa-esp-elf)

### Login nach Update
Nach dem Update auf eine Version mit Benutzername-Pflicht muss die Anmeldung einmalig mit dem Standard-Benutzernamen `admin` und dem bisherigen Administrator-Passwort erfolgen. Alte gespeicherte Browser-Sessions werden dabei aus Sicherheitsgründen ungültig. Der Benutzername kann anschließend unter **Einstellungen > Allgemein > Sicherheit** geändert werden, z.B. für Passwortmanager oder Installationen mit mehreren Geräten.

### Backup & Restore
Backups enthalten vollständig alle wiederherstellbaren Benutzereinstellungen: Administrator-Zugangsdaten, Netzwerk, Zeit, LED, Design/Akzentfarbe sowie sämtliche Monitoring-Konfigurationen einschließlich MQTT-/Benachrichtigungs-Zugangsdaten, Zertifikaten und privaten Schlüsseln. Die WebUI ergänzt die gewählte Sprache und die Experimentell-Präferenz.

> **Sicherheit:** Die JSON-Sicherung enthält Passwörter, Tokens, Zertifikate und gegebenenfalls private Schlüssel im Klartext. Die Datei muss wie ein Passwort sicher verwahrt und darf nicht veröffentlicht werden. Flüchtige Laufzeitdaten wie Sitzungs-Token, Update-Cache, Crash-Snapshot und letzter Resetgrund werden bewusst nicht gesichert.

> **Mehrere Geräte:** Die JSON-Datei darf mit einem Texteditor angepasst und anschließend auf weiteren Geräten eingespielt werden. Vor dem Import müssen insbesondere Hostname, statische IP-Adresse, Administrator-Passwort und gerätespezifische MQTT-Werte geprüft werden, damit keine Adress-, Login- oder Topic-Konflikte entstehen.

> Die vollständige MQTT-API-Referenz (alle Status-, Event- und Command-Topics,
> HA-Entitäten, TLS-Konfiguration, Sicherheitsmodell) findet sich im
> [Wiki – MQTT-Sektion](docs/WIKI.md#home-assistant-mqtt-integration).

### Entwickler-Build (ESP-IDF 6.1.1)
```bash
./scripts/setup_esp_idf.sh
. ~/esp-idf/export.sh

cd webui
npm ci
npm run build
cd ..
python3 rename_webui_files.py

./idf.py build
```

> **Wichtig — IDF-Patches (Issue #362):** Vor dem ersten Build einmalig
> `bash scripts/patch_idf_eco3_fix.sh ~/esp-idf` und
> `bash scripts/patch_idf_uart_rxfifo_rst.sh ~/esp-idf` ausführen. Das erste
> Skript aktiviert den ESP32-v3.x-Cache-Livelock-Watchdog-Workaround
> (`CONFIG_ESP32_ECO3_CACHE_LOCK_FIX`, Errata WDT-3.15) auch auf Boards ohne
> PSRAM (auf Silicon ≤ v2 ein No-Op). Das zweite begrenzt die unendliche
> RX-FIFO-Leerlaufschleife in `uart_ll_rxfifo_rst()` des ESP32-UART-Treibers
> (Errata UART-3.17: `rxfifo_cnt` ist unzuverlässig), die der Treiber bei jedem
> RX-FIFO-Überlauf innerhalb einer ISR-Critical-Section ausführt. Die CI wendet
> beide Patches automatisch an; beide sind idempotent.

> Vor jeder Styling-Änderung an der WebUI bitte [`docs/WEBUI_DESIGN_SYSTEM.md`](docs/WEBUI_DESIGN_SYSTEM.md) lesen — die verbindliche Design-Spezifikation (Zwei-Theme-System, Farbpaletten, Tokens).

### Update- und Release-Hinweise
- Automatische Installationen sind standardmäßig ausgeschaltet. Fabrikneue Geräte
  starten mit Suche und Benachrichtigung (`notify`); bestehende Geräte ohne
  gespeicherte Update-Auswahl bleiben beim Firmware-Upgrade auf `off`. Eine
  gespeicherte Auswahl bleibt erhalten. In der WebUI lassen sich
  Benachrichtigungen, automatische WebUI-Updates oder automatische
  Firmware- und WebUI-Updates aktivieren. Kanal, Suchintervall, Wartungsfenster
  und die Beschränkung auf eine inaktive CCU-Verbindung sind konfigurierbar.
- Online-Installationen verwenden die freigegebenen Release-Manifeste mit
  Versions-, Host-, Größen- und SHA-256-Prüfung. Einzelne Updates können für
  das nächste Wartungsfenster geplant werden. MQTT/Home Assistant bietet
  weiterhin keinen OTA-Befehl.
- Releases auf GitHub sind die Quelle für Release Notes und Artefakte. Laden Sie
  dort die gewünschte `firmware_*.bin` herunter und installieren Sie sie als
  lokale Datei über die WebUI.
- Für produktive Systeme sollten bevorzugt Stable-Releases verwendet werden; Pre-Releases eignen sich zum Vorabtesten neuer Fixes.

### Installation per Web-Flasher (USB, im Browser)
Der einfachste Weg für Ersteinrichtung, Migration und Reparatur: der
**Web-Flasher** flasht die Firmware direkt über das USB-Kabel im Browser —
ohne Python, ohne esptool, ohne Installation:

**→ [https://xerolux.github.io/HB-RF-ETH-ng/flash/](https://xerolux.github.io/HB-RF-ETH-ng/flash/)**

Benötigt werden nur ein Desktop-**Chrome oder Edge** (Web-Serial-Unterstützung),
ein Micro-USB-**Datenkabel** sowie das kurzzeitige Abziehen des Funkmoduls.
Release auswählen (Stabil/Beta/beliebig oder eigene Dateien), Installationsart
wählen — **Komplettinstallation** (Bootloader + Partitionstabelle + Firmware,
ersetzt auch eine Original-Firmware 1.3.x in einem Durchgang) oder **Nur
Firmware erneuern** — verbinden und flashen. Die Seite prüft SHA256-Prüfsummen
der Release-Dateien, zeigt den Fortschritt pro Datei und setzt die
OTA-Boot-Auswahl sauber zurück. Einstellungen bleiben erhalten.

### Migration von der Original-Firmware (1.3.x)
Der empfohlene Weg ist der **Web-Flasher** oben mit der Installationsart
„Komplettinstallation" — kein Python nötig. Alternativ die Migration über das
Skript:

Ein bestätigter Upload beweist noch nicht, dass die neue Firmware startet.
Wie in [Issue #461](https://github.com/Xerolux/HB-RF-ETH-ng/issues/461)
aufgeklärt, läuft die Ursache über die Rollback-Mechanik: Der Bootloader
startet die neue Firmware zunächst „zur Probe" und die Firmware bestätigt
sich erst nach einem **15-Sekunden-Selbsttestfenster** selbst. Jeder
Neustart oder Stromausfall **innerhalb** dieses Fensters — auch ein
ungeduldiges Stromlosmachen, weil die Weboberfläche noch nicht antwortet —
lässt den Bootloader automatisch auf die vorherige Version zurückfallen,
obwohl der Upload vollständig und aktiviert war. Deshalb: nach dem
angeforderten Neustart das Gerät **mindestens eine Minute in Ruhe lassen**.
Dies gilt für jedes Firmware-Update, nicht nur für die Migration.

Das Migrationsskript prüft die Firmware-Datei, lädt sie einmal hoch und wartet
anschließend auf einen **manuellen** Neustart. Erst wenn `/sysinfo.json` die
Version aus der Datei über mindestens 20 Sekunden meldet, endet es erfolgreich:

```bash
# Passwort wird interaktiv abgefragt; nach Aufforderung einmal stromlos machen
python3 migrate_original_firmware.py <GERÄTE-IP> firmware_<version>.bin

# Nach einem späteren Neustart nur prüfen, ohne erneutes Flashen oder Anmeldung
python3 migrate_original_firmware.py <GERÄTE-IP> firmware_<version>.bin --verify-only
```

Standardmäßig bleiben 180 Sekunden für Neustart und Prüfung; mit
`--wait-seconds 300` lässt sich das verlängern. Exit-Code 0 bedeutet, dass die
Zielversion über das Beobachtungsfenster erreichbar war. Bei weiterlaufender
alter Version, abweichender Version oder fehlender Erreichbarkeit endet das
Skript mit Exit-Code 1. Die interne OTA-Validierung wird damit nicht ausgelesen.

Falls nach dem Neustart weiterhin 1.3.x läuft, Uploads nicht ständig wiederholen:
Für die weitere Diagnose wird das serielle Startprotokoll mit 115200 Baud
benötigt. Vorgehen, Nachweisgrenzen und serielle Wiederherstellung stehen im
[Troubleshooting-Guide](docs/TROUBLESHOOTING.md#migration-from-the-original-firmware-13x-keeps-booting-the-old-version).

### Screenshots
Die Aufnahmen zeigen die aktuelle WebUI im NewDesign mit der smaragdgrünen
Akzentfarbe `#2F8B57` (helles Theme). Farbschema und Akzentfarbe lassen sich
unter *Einstellungen → Design* frei wählen — ein frisch geflashtes Gerät
startet mit dem orangen Markton `#f26a3d`.

| Anmeldung | Status (Dashboard) |
| :---: | :---: |
| ![Anmeldung](screenshots/01_Login.png) | ![Status](screenshots/02_Dashboard.png) |

| Einstellungen | Monitoring |
| :---: | :---: |
| ![Einstellungen](screenshots/04_Settings.png) | ![Monitoring](screenshots/05_Monitoring.png) |

| Updates (Geräte-Firmware) | System-Log |
| :---: | :---: |
| ![Updates](screenshots/06_FirmwareUpdate.png) | ![System-Log](screenshots/07_SystemLog.png) |

| Über |
| :---: |
| ![Über](screenshots/08_About.png) |

> Die Screenshots werden aus der laufenden WebUI erzeugt und nicht von Hand
> nachbearbeitet. Neu aufnehmen mit:
> `cd webui && npm install && npx playwright test tests/generate_assets.spec.js`

### Danksagung
Ein großer Dank geht an **Alexander Reinert** für die Entwicklung der originalen HB-RF-ETH Firmware und Hardware. Seine Arbeit bildet die Grundlage für diese modernisierte Version.

### Lizenz
Die Firmware steht unter Creative Commons Attribution-NonCommercial-ShareAlike 4.0 Lizenz.

<!-- Links -->
[releases-shield]: https://img.shields.io/github/release/Xerolux/HB-RF-ETH-ng.svg?style=for-the-badge
[releases]: https://github.com/Xerolux/HB-RF-ETH-ng/releases
[downloads-shield]: https://img.shields.io/github/downloads/Xerolux/HB-RF-ETH-ng/latest/total.svg?style=for-the-badge
[commits-shield]: https://img.shields.io/github/commit-activity/y/Xerolux/HB-RF-ETH-ng.svg?style=for-the-badge
[commits]: https://github.com/Xerolux/HB-RF-ETH-ng/commits/main
[license-shield]: https://img.shields.io/github/license/Xerolux/HB-RF-ETH-ng.svg?style=for-the-badge
