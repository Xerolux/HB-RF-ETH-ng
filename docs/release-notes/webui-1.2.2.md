## [1.2.2] - 2026-12-06

> ⭐ [Star the project on GitHub](https://github.com/Xerolux/HB-RF-ETH-ng/stargazers)

### ⚠️ Upgrade notes

- **Requires firmware 2.3.1 or newer and WebUI API 1.** Install the image under **System → WebUI**. This release contains WebUI changes only; the firmware is not touched.
- **Colours shift slightly.** Primary buttons, the active navigation item and the update chip use a shade of your accent that is darkened just enough for white text – hardly visible with dark accents, clearly visible with light ones such as the default orange. In dark mode, red, green, yellow and blue labels are lighter and muted grey text is a little brighter.

### 🐛 Fixes

- **The mobile action buttons and the notifications use their dark surface.** Both dark-mode rules never applied because their selector matched the page root instead of the buttons.
- **The log toolbar is readable in dark mode.** "Apply", "Clear" and the other tools had a light surface under light text.
- **Hex codes are readable in dark mode**, for example the current accent on the design picker.

### ✨ Improvements

- **Every field has a name.** On the settings, monitoring and system log pages all remaining labels are bound to their fields: a screen reader announces them, and tapping a label focuses its field. The log search and the level filter are named as well.
- **Dark mode meets WCAG AA for text** – on every page. Status colours, the brand labels in the sponsor dialog and muted text reach a contrast of 4.5:1, 3:1 for large text. An automated test now measures the contrast of every single text in dark mode, including the update chip in its finished and failed state and notifications.
- **White text on your accent always reaches 4.5:1**, in light and in dark mode, whichever accent you pick in the theme settings.

### 📌 Known limitations

- In light mode some status colours and muted grey labels remain below the 4.5:1 target. Dark mode is covered completely.

### 🧪 Verification

- Automated browser suite (80 tests) against a mocked device API, 12 unit tests, the translation parity check for de/en/fr/it, lint and a production build were run locally. The packaged image is 267,413 of 327,680 bytes.
- No on-device test was performed for this WebUI-only release.

### ☕ Support the project

[GitHub Sponsors](https://github.com/sponsors/xerolux) · [Buy Me a Coffee](https://buymeacoffee.com/xerolux)

---

[Full changelog: webui-v1.2.1...webui-v1.2.2](https://github.com/Xerolux/HB-RF-ETH-ng/compare/webui-v1.2.1...webui-v1.2.2)
