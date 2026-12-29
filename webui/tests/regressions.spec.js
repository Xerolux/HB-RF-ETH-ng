import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const BASE_URL = 'http://127.0.0.1:1234'

const settings = {
  adminUsername: 'admin',
  hostname: 'hb-rf-eth',
  useDHCP: true,
  localIP: '192.168.1.200',
  netmask: '255.255.255.0',
  gateway: '192.168.1.1',
  dns1: '192.168.1.1',
  dns2: '',
  ccuIP: '192.168.1.10',
  timesource: 0,
  dcfOffset: 0,
  gpsBaudrate: 9600,
  ntpServer: 'pool.ntp.org',
  ledBrightness: 50,
  ledPrograms: {},
  enableIPv6: false,
  ipv6Mode: 'auto',
  ipv6Address: '',
  ipv6PrefixLength: 64,
  ipv6Gateway: '',
  ipv6Dns1: '',
  ipv6Dns2: '',
  flashPause: false
}


const idleUpdateStatus = (overrides = {}) => ({
  state: 'idle',
  everChecked: false,
  channel: 'stable',
  lastCheck: 0,
  runningFirmware: '2.2.7-Beta.8',
  runningWebui: '1.0.0',
  latestFirmware: '',
  latestWebui: '',
  firmwareUpdateAvailable: false,
  webuiUpdateAvailable: false,
  notesUrl: '',
  lastError: '',
  lastSkipReason: '',
  ...overrides
})

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
    sessionStorage.setItem('hb-rf-eth-ng-pw', 'device-secret-token')
    sessionStorage.setItem('hb-rf-eth-ng-last-activity', String(Date.now()))
  })

  await page.route('**/sysinfo.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ sysInfo: { currentVersion: '2.2.4-Beta.3' } })
  }))
})

test('dashboard typography and summary-card footers stay aligned', async ({ page }) => {
  await page.route('**/sysinfo.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      sysInfo: {
        hostname: 'HB-RF-ETH-TestRoma',
        serial: '2805A5114784',
        currentVersion: '2.2.4-Beta.3',
        memoryUsage: 67,
        cpuUsage: 0,
        uptimeSeconds: 1397,
        boardRevision: 'REV 1.10/1.11 (PUB)',
        resetReason: 'Watchdog Reset (Interrupt Watchdog)',
        ethernetConnected: true,
        ethernetSpeed: 100,
        ethernetDuplex: 'Full',
        radioModuleType: 'RPI-RF-MOD',
        radioModuleSerial: '58A9A71150',
        radioModuleFirmwareVersion: '4.4.22',
        radioModuleBidCosRadioMAC: '0x123456',
        radioModuleHmIPRadioMAC: '0x654321',
        radioModuleSGTIN: '3014F711A0001F98A99AXXXX'
      }
    })
  }))

  await page.goto(`${BASE_URL}/`)
  await expect(page.locator('.dashboard .stats-grid')).toBeVisible()

  const typography = await page.locator('.dashboard').evaluate(element => {
    const bodyStyle = getComputedStyle(document.body)
    const values = [...element.querySelectorAll('.kv-value')].map(value => {
      const style = getComputedStyle(value)
      return { fontFamily: style.fontFamily, fontSize: style.fontSize }
    })
    return {
      bodyFontFamily: bodyStyle.fontFamily,
      bodyFontSize: bodyStyle.fontSize,
      values
    }
  })

  expect(typography.values.length).toBeGreaterThan(0)
  expect(typography.values.every(value => value.fontFamily === typography.bodyFontFamily)).toBe(true)
  expect(typography.values.every(value => value.fontSize === typography.bodyFontSize)).toBe(true)

  const footerBottoms = await page.locator('.dashboard .metric-footer').evaluateAll(footers =>
    footers.map(footer => footer.getBoundingClientRect().bottom)
  )
  expect(footerBottoms).toHaveLength(4)
  expect(Math.max(...footerBottoms) - Math.min(...footerBottoms)).toBeLessThan(1)
})

test('monitoring diagnostic rows use one consistent grey row size', async ({ page }) => {
  await page.route('**/api/monitoring', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      checkmk: { enabled: false, port: 6556 },
      mqtt: { enabled: false },
      prometheus: { enabled: false },
      syslog: { enabled: false },
      notify: { enabled: false, channels: 0 }
    })
  }))

  await page.goto(`${BASE_URL}/monitoring`)
  const rows = page.locator('.diagnostics-panel .diag-row')
  await expect(rows).toHaveCount(5)

  const rowStyles = await rows.evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element)
    return {
      height: element.getBoundingClientRect().height,
      paddingTop: style.paddingTop,
      paddingBottom: style.paddingBottom,
      backgroundColor: style.backgroundColor
    }
  }))

  expect(new Set(rowStyles.map(row => row.height)).size).toBe(1)
  expect(new Set(rowStyles.map(row => row.paddingTop)).size).toBe(1)
  expect(new Set(rowStyles.map(row => row.paddingBottom)).size).toBe(1)
  expect(new Set(rowStyles.map(row => row.backgroundColor)).size).toBe(1)
  expect(rowStyles[0].backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
})

test('monitoring repairs an empty-NVS CheckMK port before MQTT is saved', async ({ page }) => {
  let postedConfig = null
  await page.route('**/api/monitoring', route => {
    if (route.request().method() === 'POST') {
      postedConfig = route.request().postDataJSON()
      if (postedConfig.checkmk.port === 0) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Invalid CheckMK port' })
        })
      }
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ success: true })
      })
    }
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        checkmk: { enabled: false, port: 0, allowedHosts: '' },
        mqtt: {
          enabled: false,
          server: '',
          port: 1883,
          user: '',
          password: '',
          topicPrefix: 'hb-rf-eth-ng',
          haDiscoveryEnabled: false,
          haDiscoveryPrefix: 'homeassistant',
          tlsEnable: false,
          tlsSkipVerify: false,
          commandEnabled: true
        },
        prometheus: { enabled: false, port: 9100, allowedHosts: '*' },
        syslog: { enabled: false, server: '', port: 514, transport: 0, minSeverity: 6, hostname: '' },
        notify: { enabled: false, channels: 0, smtpPort: 587, smtpTls: 1, cooldownSeconds: 300 }
      })
    })
  })

  await page.goto(`${BASE_URL}/monitoring`)
  const mqttCard = page.locator('.settings-card', { has: page.getByRole('heading', { name: 'MQTT Client' }) })
  await mqttCard.locator('input[type="checkbox"]').first().check()
  await mqttCard.getByRole('textbox').first().fill('broker.example.test')
  await page.getByRole('button', { name: 'Save', exact: true }).click()

  await expect.poll(() => postedConfig).not.toBeNull()
  expect(postedConfig.checkmk.port).toBe(6556)
  expect(postedConfig.mqtt.server).toBe('broker.example.test')
  await expect(page.locator('.app-toast', { hasText: 'Configuration saved successfully' })).toBeVisible()
})

test('settings tabs and ping controls use desktop and mobile space responsively', async ({ page }) => {
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`${BASE_URL}/settings?tab=network`)
  await expect(page.getByRole('heading', { name: 'Network Settings' })).toBeVisible()

  const desktopTabs = await page.locator('.segment-btn').evaluateAll(buttons =>
    buttons.map(button => button.getBoundingClientRect().top)
  )
  expect(new Set(desktopTabs.map(top => Math.round(top))).size).toBe(1)

  const desktopPing = await page.locator('.ping-controls').evaluate(element => {
    const input = element.querySelector('input').getBoundingClientRect()
    const button = element.querySelector('button').getBoundingClientRect()
    return {
      inputBottom: input.bottom,
      buttonBottom: button.bottom,
      buttonWidth: button.width
    }
  })
  expect(Math.abs(desktopPing.inputBottom - desktopPing.buttonBottom)).toBeLessThan(1)
  expect(desktopPing.buttonWidth).toBeGreaterThanOrEqual(140)

  await page.setViewportSize({ width: 390, height: 844 })
  const mobilePing = await page.locator('.ping-controls').evaluate(element => {
    const input = element.querySelector('input').getBoundingClientRect()
    const button = element.querySelector('button').getBoundingClientRect()
    return {
      inputLeft: input.left,
      inputWidth: input.width,
      inputBottom: input.bottom,
      buttonLeft: button.left,
      buttonWidth: button.width,
      buttonTop: button.top
    }
  })
  expect(mobilePing.buttonTop).toBeGreaterThan(mobilePing.inputBottom)
  expect(Math.abs(mobilePing.inputLeft - mobilePing.buttonLeft)).toBeLessThan(1)
  expect(Math.abs(mobilePing.inputWidth - mobilePing.buttonWidth)).toBeLessThan(1)

  const mobileTabs = await page.locator('.segment-btn').evaluateAll(buttons => ({
    rows: new Set(buttons.map(button => Math.round(button.getBoundingClientRect().top))).size,
    clipped: buttons.some(button => button.scrollWidth > button.clientWidth)
  }))
  expect(mobileTabs.rows).toBe(3)
  expect(mobileTabs.clipped).toBe(false)
})

test('firmware update page follows the selected language completely', async ({ page }) => {
  await page.route('**/api/update/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify(idleUpdateStatus())
  }))
  await page.goto(`${BASE_URL}/updates/firmware`)

  await expect(page.locator('.firmware-page .hero-title')).toHaveText('Update device firmware')
  await expect(page.locator('.firmware-page')).toContainText('Update search')
  await expect(page.locator('.firmware-page')).toContainText('Install firmware manually')
  await expect(page.locator('.firmware-page')).not.toContainText('Firmware aktualisieren')
  await expect(page.locator('.firmware-page')).not.toContainText('Noch kein Prüfergebnis')

  await page.evaluate(() => localStorage.setItem('locale', 'de'))
  await page.reload()

  await expect(page.locator('.firmware-page .hero-title')).toHaveText('Geräte-Firmware aktualisieren')
  await expect(page.locator('.firmware-page')).toContainText('Update-Suche')
  await expect(page.locator('.firmware-page')).toContainText('Firmware manuell installieren')
})

test('language picker exposes only supported locales and migrates a retired selection', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('locale', 'es'))
  await page.goto(`${BASE_URL}/`)

  // The migration is written once the language is loaded, which is now an
  // asynchronous step before the app mounts.
  await expect.poll(async () => (
    ['de', 'en', 'fr', 'it'].includes(await page.evaluate(() => localStorage.getItem('locale')))
  )).toBe(true)
  const storedLocale = await page.evaluate(() => localStorage.getItem('locale'))
  expect(storedLocale).not.toBe('es')

  await page.locator('.locale-picker .utility-row').click()
  const localeOptions = page.locator('.locale-picker .locale-menu-item')
  await expect(localeOptions).toHaveCount(4)
  await expect(page.locator('.locale-picker .locale-menu')).toContainText('Deutsch')
  await expect(page.locator('.locale-picker .locale-menu')).toContainText('English')
  await expect(page.locator('.locale-picker .locale-menu')).toContainText('Français')
  await expect(page.locator('.locale-picker .locale-menu')).toContainText('Italiano')
  await expect(page.locator('.locale-picker .locale-menu')).not.toContainText('Español')
})

test('factory reset requires the exact non-copyable case-sensitive challenge', async ({ page }) => {
  let factoryResetRequests = 0
  await page.route('**/api/factory-reset', route => {
    factoryResetRequests += 1
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ success: true })
    })
  })
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'dark')
    localStorage.setItem('primaryColor', '#3971e8')
    localStorage.setItem('future-user-setting', 'must-be-erased')
    sessionStorage.setItem('future-session-setting', 'must-be-erased')
  })

  await page.goto(`${BASE_URL}/settings?tab=backup`)
  await page.locator('.system-action.danger').click()

  const dialog = page.getByRole('dialog', { name: 'Factory reset' })
  const challenge = dialog.getByTestId('factory-reset-challenge')
  const confirmation = dialog.getByLabel('Confirm security code')
  const resetButton = dialog.getByRole('button', { name: 'Reset to factory defaults' })

  await expect(dialog).toBeVisible()
  await expect(challenge).toHaveText(/^[A-Za-z0-9]{8}$/)
  await expect(resetButton).toBeDisabled()

  const challengeCode = (await challenge.textContent()).trim()
  expect(challengeCode).toMatch(/[A-Z]/)
  expect(challengeCode).toMatch(/[a-z]/)
  expect(challengeCode).toMatch(/[0-9]/)

  const copyProtection = await challenge.evaluate(element => {
    const copyEvent = new Event('copy', { bubbles: true, cancelable: true })
    element.dispatchEvent(copyEvent)
    return {
      copyPrevented: copyEvent.defaultPrevented,
      userSelect: getComputedStyle(element).userSelect
    }
  })
  expect(copyProtection.copyPrevented).toBe(true)
  expect(copyProtection.userSelect).toBe('none')

  const wrongCaseCode = challengeCode.replace(/[A-Z]/, character => character.toLowerCase())
  await confirmation.fill(wrongCaseCode)
  await expect(dialog.getByText('The entered code does not match exactly.')).toBeVisible()
  await expect(resetButton).toBeDisabled()
  expect(factoryResetRequests).toBe(0)

  await confirmation.fill(challengeCode)
  await expect(dialog.getByText('Code confirmed. Factory reset is now unlocked.')).toBeVisible()
  await expect(resetButton).toBeEnabled()

  await resetButton.click()
  await expect.poll(() => factoryResetRequests).toBe(1)
  await expect(page.locator('.restart-countdown-overlay')).toBeVisible()
  expect(await page.evaluate(() => ({
    theme: localStorage.getItem('theme'),
    primaryColor: localStorage.getItem('primaryColor'),
    token: sessionStorage.getItem('hb-rf-eth-ng-pw'),
    futureUserSetting: localStorage.getItem('future-user-setting'),
    futureSessionSetting: sessionStorage.getItem('future-session-setting')
  }))).toEqual({
    theme: null,
    primaryColor: null,
    token: null,
    futureUserSetting: null,
    futureSessionSetting: null
  })
})

test('downloaded backup keeps all sensitive device settings and browser preferences', async ({ page }) => {
  const completeDeviceBackup = {
    _format: 'hb-rf-eth-ng-backup',
    _version: 2,
    ...settings,
    adminPassword: 'Backup123',
    passwordChanged: true,
    theme: {
      colorScheme: 'dark',
      primaryColor: '#3971e8'
    },
    monitoring: {
      mqtt: {
        enabled: true,
        server: 'broker.example.test',
        port: 8883,
        user: 'mqtt-user',
        password: 'mqtt-secret',
        topicPrefix: 'home/gateway',
        haDiscoveryEnabled: true,
        haDiscoveryPrefix: 'homeassistant',
        tlsEnable: true,
        tlsSkipVerify: false,
        tlsCaCerts: 'CA CERTIFICATE',
        tlsCertfile: 'CLIENT CERTIFICATE',
        tlsKeyfile: 'CLIENT PRIVATE KEY',
        commandEnabled: true,
        commandToken: 'Command123'
      },
      notify: {
        smtpPassword: 'smtp-secret'
      }
    }
  }
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))
  await page.route('**/api/backup', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify(completeDeviceBackup)
  }))
  await page.addInitScript(() => {
    localStorage.setItem('locale', 'it')
    localStorage.setItem('showExperimental', '1')
  })

  await page.goto(`${BASE_URL}/settings?tab=backup`)
  await expect(page.locator('.segment-btn', { hasText: 'Backup e reset' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('credenziali in chiaro')
  const downloadPromise = page.waitForEvent('download')
  await page.locator('.backup-grid .action-tile').first().click()
  const download = await downloadPromise
  const downloadedBackup = JSON.parse(
    await readFile(await download.path(), 'utf8')
  )

  expect(download.suggestedFilename()).toBe('hb-rf-eth-ng-backup.json')
  expect(downloadedBackup.adminPassword).toBe('Backup123')
  expect(downloadedBackup.monitoring.mqtt).toEqual(completeDeviceBackup.monitoring.mqtt)
  expect(downloadedBackup.monitoring.notify.smtpPassword).toBe('smtp-secret')
  expect(downloadedBackup.theme).toEqual(completeDeviceBackup.theme)
  expect(downloadedBackup._security.containsPlaintextSecrets).toBe(true)
  expect(downloadedBackup._security.warning).toContain('in chiaro')
  expect(downloadedBackup._portability.editable).toBe(true)
  expect(downloadedBackup._portability.warning).toContain('hostname')
  expect(downloadedBackup.browserPreferences).toEqual({
    locale: 'it',
    showExperimental: true
  })
})

test('manual restart sends only one request and shows the synchronization countdown', async ({ page }) => {
  let restartRequests = 0
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))
  await page.route('**/api/restart', route => {
    restartRequests += 1
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ success: true })
    })
  })

  await page.goto(`${BASE_URL}/settings?tab=backup`)
  await page.locator('.system-action.warning').click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Restart Required' })).toBeVisible()
  const restartButton = dialog.getByRole('button', { name: 'Restart Now' })
  await expect(restartButton).toBeEnabled()
  await restartButton.evaluate(button => {
    button.click()
    button.click()
  })

  await expect.poll(() => restartRequests).toBe(1)
  await expect(page.locator('.restart-countdown-overlay')).toBeVisible()
  await expect(page.locator('.restart-countdown-overlay')).toContainText('Restart Sync')
})

test('settings restore is guarded against duplicates and enters restart synchronization', async ({ page }) => {
  let restoreRequests = 0
  let restoredPayload = null
  const completeBackup = {
    ...settings,
    hostname: 'template-device-02',
    adminPassword: 'Backup123',
    passwordChanged: true,
    _security: {
      containsPlaintextSecrets: true,
      warning: 'Contains plaintext credentials'
    },
    _portability: {
      editable: true,
      warning: 'Review device-specific values'
    },
    theme: {
      colorScheme: 'dark',
      primaryColor: '#3971e8'
    },
    monitoring: {
      mqtt: {
        password: 'mqtt-secret',
        commandToken: 'Command123'
      }
    },
    browserPreferences: {
      locale: 'de',
      showExperimental: true
    }
  }
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))
  await page.route('**/api/restore', route => {
    restoreRequests += 1
    restoredPayload = route.request().postDataJSON()
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ success: true })
    })
  })

  await page.goto(`${BASE_URL}/settings?tab=backup`)
  await page.evaluate(() => {
    window.confirm = () => true
  })
  await page.locator('input.file-input').setInputFiles({
    name: 'settings.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(completeBackup))
  })

  const restoreButton = page.getByRole('button', { name: 'Restore', exact: true })
  await restoreButton.evaluate(button => {
    button.click()
    button.click()
  })

  await expect.poll(() => restoreRequests).toBe(1)
  expect(restoredPayload.adminPassword).toBe('Backup123')
  expect(restoredPayload.monitoring.mqtt.password).toBe('mqtt-secret')
  expect(restoredPayload.theme).toEqual(completeBackup.theme)
  expect(restoredPayload.hostname).toBe('template-device-02')
  expect(restoredPayload._portability.editable).toBe(true)
  expect(await page.evaluate(() => ({
    locale: localStorage.getItem('locale'),
    showExperimental: localStorage.getItem('showExperimental')
  }))).toEqual({ locale: 'de', showExperimental: '1' })
  await expect(page.locator('.restart-countdown-overlay')).toBeVisible()
  await expect(page.locator('.restart-countdown-overlay')).toContainText('Restart Sync')
})

test('a restart that moves the gateway to another address leaves when the countdown ends', async ({ page }) => {
  // The backup carries a static IP, so the gateway answers at a new address
  // after the restart. The old one stays silent, which the waiting phase
  // would take for "still rebooting" — the page has to leave as before.
  const movedBackup = { ...settings, useDHCP: false, localIP: '192.168.1.201' }
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ settings })
  }))
  await page.route('**/api/restore', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ success: true })
  }))
  await page.route('http://192.168.1.201:1234/**', route => route.fulfill({
    contentType: 'text/html', body: '<html><body>moved</body></html>'
  }))
  await page.clock.install()

  await page.goto(`${BASE_URL}/settings?tab=backup`)
  await page.evaluate(() => { window.confirm = () => true })
  await page.locator('input.file-input').setInputFiles({
    name: 'settings.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(movedBackup))
  })
  await page.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.locator('.restart-countdown-overlay')).toBeVisible()

  await page.clock.runFor('01:05')
  await page.waitForURL('http://192.168.1.201:1234/')
})

test('recovery mirrors the current New Design shell and links back to the normal WebUI', async () => {
  const source = await readFile('../main/system_overview_api.cpp', 'utf8')
  const recoveryPage = source.slice(
    source.indexOf('constexpr char RECOVERY_PAGE[]'),
    source.indexOf(')HTML";')
  )
  const backLink = '<a class="back-link" href="/">← Zur normalen WebUI</a>'

  expect(recoveryPage).toContain(backLink)
  expect(recoveryPage.indexOf(backLink)).toBeLessThan(recoveryPage.indexOf('id="loginCard"'))
  expect(recoveryPage.indexOf(backLink)).toBeLessThan(recoveryPage.indexOf('id="tools"'))
  expect(recoveryPage).toContain('class="recovery-shell"')
  expect(recoveryPage).toContain('class="desktop-sidebar"')
  expect(recoveryPage).toContain('class="header-nav"')
  expect(recoveryPage).toContain('class="brand-logo"')
  expect(recoveryPage).toContain('class="hero-eyebrow"')
  expect(recoveryPage).toContain('--newdesign-sidebar-width:360px')
  expect(recoveryPage).toContain('--newdesign-header-height:88px')
  expect(recoveryPage).toContain('--newdesign-radius-card:4px')
  expect(recoveryPage).toContain('@media(prefers-color-scheme:dark)')
  expect(recoveryPage).toContain('--newdesign-panel:#fff')
  expect(recoveryPage).not.toContain('class="brand-mark">RF')
  expect(recoveryPage).not.toContain('class="recovery-header"')
  expect(recoveryPage).not.toContain('ohne New-Design-Bundle')
})

test('embedded recovery authenticates, adopts the device theme and reveals its tools', async ({ page }) => {
  const source = await readFile('../main/system_overview_api.cpp', 'utf8')
  const html = source.match(/R"HTML\(([\s\S]*?)\)HTML"/)?.[1]
  expect(html).toBeTruthy()

  await page.route('http://recovery.test/recovery', route => route.fulfill({
    contentType: 'text/html',
    body: html
  }))
  await page.route('http://recovery.test/api/theme', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ colorScheme: 'light', primaryColor: '#4fa36c' })
  }))
  await page.route('http://recovery.test/login.json', route => {
    expect(route.request().postDataJSON()).toEqual({
      username: 'admin',
      password: 'recovery-secret'
    })
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ isAuthenticated: true, token: 'recovery-token' })
    })
  })
  await page.route(/http:\/\/recovery\.test\/sysinfo\.json.*/, route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      sysInfo: {
        hostname: 'HB-RF-ETH-Recovery',
        currentVersion: '2.2.5-Beta.18',
        uptimeSeconds: 600
      }
    })
  }))
  await page.route('http://recovery.test/api/system/overview', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      totalInternalHeap: 320000,
      usedInternalHeap: 250000,
      internalHeapUsagePercent: 78.125,
      freeInternalHeap: 70000,
      minimumFreeHeap: 52000,
      largestFreeBlock: 32000,
      resetReasonText: 'Software reset',
      psramAvailable: false,
      webui: { version: '1.0.0-Beta.15' },
      logs: { crashTailAvailable: false, enabled: true, bufferBytes: 32768 }
    })
  }))

  await page.goto('http://recovery.test/recovery')
  await expect(page.locator('.desktop-sidebar')).toBeVisible()
  await expect(page.locator('.header-nav')).toBeVisible()
  await expect.poll(() => page.evaluate(
    () => getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()
  )).toBe('#4fa36c')

  await page.locator('#pass').fill('recovery-secret')
  await page.locator('#login').click()

  await expect(page.locator('#loginCard')).toBeHidden()
  await expect(page.locator('#tools')).toBeVisible()
  await expect(page.locator('#deviceName')).toHaveText('HB-RF-ETH-Recovery')
  await expect(page.locator('#topFirmware')).toHaveText('2.2.5-Beta.18')
  await expect(page.locator('#facts')).toContainText('32.0 KB')
  await expect(page.locator('#status')).toHaveText('Status aktualisiert.')
})

test('MQTT exposes restart only and retires old update entities', async () => {
  const mqttSource = await readFile('../main/mqtt_handler.cpp', 'utf8')
  const commandHandler = mqttSource.slice(
    mqttSource.indexOf('static void handle_mqtt_command'),
    mqttSource.indexOf('static void mqtt_event_handler')
  )
  const discovery = mqttSource.slice(
    mqttSource.indexOf('void mqtt_handler_publish_ha_discovery'),
    mqttSource.indexOf('esp_err_t mqtt_handler_init')
  )
  expect(commandHandler).toContain('strcmp(command, "restart")')
  expect(commandHandler).not.toContain('triggerManualFetch()')
  expect(discovery).toContain('remove_config("button", "check_update")')
  expect(discovery).toContain('remove_config("update", "firmware_update")')
})

test('MQTT defers every publish until the broker connection is established', async () => {
  const mqttSource = await readFile('../main/mqtt_handler.cpp', 'utf8')
  const publishTask = mqttSource.slice(
    mqttSource.indexOf('void mqtt_publish_task'),
    mqttSource.indexOf('void mqtt_handler_trigger_status_publish')
  )
  const connectedEvent = mqttSource.slice(
    mqttSource.indexOf('case MQTT_EVENT_CONNECTED:'),
    mqttSource.indexOf('case MQTT_EVENT_DISCONNECTED:')
  )

  const canPublish = mqttSource.slice(
    mqttSource.indexOf('static bool mqtt_can_publish()'),
    mqttSource.indexOf('static int mqtt_publish_connected(')
  )
  const publishWrapper = mqttSource.slice(
    mqttSource.indexOf('static int mqtt_publish_connected('),
    mqttSource.indexOf('// Serializes mqtt_handler_start / mqtt_handler_stop')
  )

  // The guard itself must consider both lifecycle bits. The NULL-client check
  // lives in the wrapper below rather than in this predicate, so assert each
  // where it actually is instead of pinning one combined expression.
  expect(canPublish).toContain('mqtt_running.load(std::memory_order_acquire)')
  expect(canPublish).toContain('mqtt_connected.load(std::memory_order_acquire)')

  // Exactly one raw publish call, and it sits inside the wrapper behind both
  // lifecycle bits and a non-NULL client. The wrapper repeats the checks with
  // seq_cst ordering instead of calling mqtt_can_publish(), so that the
  // publisher count pairs with cleanup's mqtt_running=false store.
  expect(mqttSource.match(/esp_mqtt_client_publish\(/g)).toHaveLength(1)
  expect(publishWrapper).toContain('esp_mqtt_client_publish(')
  expect(publishWrapper).toContain('mqtt_running.load(std::memory_order_seq_cst)')
  expect(publishWrapper).toContain('mqtt_connected.load(std::memory_order_acquire)')
  expect(publishWrapper).toContain('if (publish_client != NULL)')
  expect(publishWrapper).toContain('mqtt_active_publishers.fetch_add(1, std::memory_order_seq_cst)')
  expect(publishWrapper).toContain('mqtt_active_publishers.fetch_sub(1, std::memory_order_seq_cst)')

  // While disconnected the task must wait instead of formatting and
  // submitting a batch. The wait is a bounded, notifiable take rather than a
  // plain vTaskDelay so a reconnect wakes it immediately.
  expect(publishTask).toContain('if (!mqtt_can_publish())')
  expect(publishTask).toMatch(/if \(!mqtt_can_publish\(\)\) \{\s*\(void\)ulTaskNotifyTake\(pdTRUE, pdMS_TO_TICKS\(\d+\)\);\s*continue;/)
  expect(connectedEvent.indexOf('mqtt_connected.store(true)')).toBeLessThan(
    connectedEvent.indexOf('mqtt_handler_publish_status()')
  )
})

test('MQTT startup waits for Ethernet IPv4 readiness without losing the GOT_IP race', async () => {
  const monitoringSource = await readFile('../main/monitoring.cpp', 'utf8')
  const init = monitoringSource.slice(
    monitoringSource.indexOf('esp_err_t monitoring_init'),
    monitoringSource.indexOf('// Update configuration')
  )
  const networkReadyHandler = monitoringSource.slice(
    monitoringSource.indexOf('static void mqtt_network_ready_handler'),
    monitoringSource.indexOf('// Initialize monitoring subsystem')
  )
  const retryTask = monitoringSource.slice(
    monitoringSource.indexOf('static void mqtt_retry_task('),
    // Anchor on the definition, not the forward declaration above it.
    monitoringSource.indexOf('static void schedule_mqtt_retry()\n{')
  )

  expect(monitoringSource).toContain('static std::atomic<bool> mqtt_start_deferred{false}')
  expect(monitoringSource).toContain('static void start_mqtt_when_network_ready')
  expect(monitoringSource).toContain('IP_EVENT_ETH_GOT_IP')
  expect(monitoringSource).toContain('MQTT start deferred until IPv4 is ready')
  expect(monitoringSource).toContain('starting MQTT with reconnect fallback')

  // The GOT_IP handler runs on the default event loop, so it must only arm the
  // retry worker. Starting MQTT inline would hold mqtt_lifecycle_mutex for up
  // to 15 s and starve every other event subscriber (Ethernet link, NTP, ...).
  expect(networkReadyHandler).toContain('IP_EVENT_ETH_GOT_IP')
  expect(networkReadyHandler).toContain('mqtt_start_deferred.load(std::memory_order_acquire)')
  expect(networkReadyHandler).toContain('schedule_mqtt_retry()')
  expect(networkReadyHandler).not.toContain('mqtt_handler_start(')
  expect(networkReadyHandler).not.toContain('malloc(')

  // The worker owns the config snapshot. It must be heap-allocated rather than
  // a stack copy, because mqtt_config_t is far too large for the worker stack.
  expect(retryTask).toContain('malloc(sizeof(mqtt_config_t))')
  expect(retryTask).not.toContain('mqtt_config_t snapshot;')
  expect(retryTask).toContain('mqtt_handler_start(snapshot)')
  expect(retryTask).toContain('free(snapshot)')

  expect(init).toContain('esp_event_handler_instance_register(')
  expect(init).toContain('start_mqtt_when_network_ready(&current_config.mqtt)')
  expect(init).not.toContain('mqtt_handler_start(&current_config.mqtt)')
})

test('notification event selection stays consistent across firmware, API and WebUI', async () => {
  const monitoringHeader = await readFile('../include/monitoring.h', 'utf8')
  const eventsHeader = await readFile('../include/events.h', 'utf8')
  const eventsSource = await readFile('../main/events.cpp', 'utf8')
  const configSource = await readFile('../main/monitoring_config.cpp', 'utf8')
  const apiSource = await readFile('../main/monitoring_api.cpp', 'utf8')
  const componentSource = await readFile('src/monitoring.vue', 'utf8')

  // Every NOTIFY_EVENT_* bit the firmware defines must be mapped by
  // events_mask_bit() and offered by the WebUI. A bit defined but unmapped
  // would be permanently unfilterable; a bit mapped but not offered would be
  // impossible to switch off.
  const firmwareBits = [...monitoringHeader.matchAll(/#define (NOTIFY_EVENT_[A-Z0-9_]+)\s+\(1u << (\d+)\)/g)]
    .map(match => ({ name: match[1], shift: Number(match[2]) }))
  expect(firmwareBits.length).toBeGreaterThan(0)

  for (const bit of firmwareBits) {
    expect(eventsSource).toContain(`return ${bit.name};`)
    expect(componentSource).toContain(`{ bit: 1 << ${bit.shift},`)
  }

  const uiBits = [...componentSource.matchAll(/\{ bit: 1 << (\d+),/g)].map(match => Number(match[1]))
  expect(uiBits.sort((a, b) => a - b))
    .toEqual(firmwareBits.map(bit => bit.shift).sort((a, b) => a - b))

  // NOTIFY_EVENT_ALL must actually cover every defined bit, since it is both
  // the factory default and the value an upgrading device keeps.
  const allMatch = monitoringHeader.match(/#define NOTIFY_EVENT_ALL\s+\(\(uint16_t\)0x([0-9A-Fa-f]+)u\)/)
  expect(allMatch).not.toBeNull()
  const expectedAll = firmwareBits.reduce((mask, bit) => mask | (1 << bit.shift), 0)
  expect(parseInt(allMatch[1], 16)).toBe(expectedAll)

  // The test notification must stay unfilterable, otherwise the diagnostic
  // button silently does nothing once a user deselects everything.
  expect(eventsHeader).toContain('EVENT_TEST')
  expect(eventsSource).toMatch(/default:\s*return 0;/)

  // Defaults and migration: a fresh config selects everything, and the NVS
  // loader must allow a stored zero so "notify nothing" survives a reboot.
  expect(configSource).toContain('config->notify.event_mask = NOTIFY_EVENT_ALL')
  expect(configSource).toContain('config->notify.event_mask &= NOTIFY_EVENT_ALL')

  // The API both reports the selection and advertises what the firmware
  // supports, so a newer WebUI does not offer events the device cannot emit.
  expect(apiSource).toContain('cJSON_AddNumberToObject(notify, "eventMask"')
  expect(apiSource).toContain('cJSON_AddNumberToObject(notify, "eventMaskSupported", NOTIFY_EVENT_ALL)')
  expect(apiSource).toContain('Invalid notification event mask')
})

test('CCU connection changes and low heap are emitted as notifiable events', async () => {
  const listenerSource = await readFile('../main/rawuartudplistener.cpp', 'utf8')
  const monitoringSource = await readFile('../main/monitoring.cpp', 'utf8')

  // Both connect paths report the same event; both disconnect paths report
  // the same event with distinguishing detail. An explicit CCU disconnect and
  // a silent keep-alive timeout are very different failures and the
  // notification has to say which one happened.
  expect(listenerSource.match(/events_emit\(EVENT_CCU_CONNECTED/g)).toHaveLength(2)
  expect(listenerSource.match(/events_emit\(EVENT_CCU_DISCONNECTED/g)).toHaveLength(2)
  expect(listenerSource).toContain('CCU sent an explicit disconnect')
  expect(listenerSource).toContain('no keep-alive from the CCU for 10 seconds')

  // The low-heap warning has to leave the device before the watchdog reboots
  // it, so it is emitted on the first hit of the streak and not next to
  // esp_restart().
  expect(monitoringSource).toContain('events_emit(EVENT_LOW_HEAP')
  const watchdog = monitoringSource.slice(
    monitoringSource.indexOf('static void heap_watchdog_task'),
    monitoringSource.indexOf('static void schedule_mqtt_retry();')
  )
  const lowHeap = watchdog.slice(
    watchdog.indexOf('if (free_heap < HEAP_WATCHDOG_CRITICAL_BYTES)'),
    watchdog.indexOf('// ---- tcpip liveness sentinel')
  )
  const notification = lowHeap.indexOf('events_emit(EVENT_LOW_HEAP')
  const firstLowHeapHit = lowHeap.indexOf('if (low_heap_streak == 1)')
  expect(firstLowHeapHit).toBeGreaterThanOrEqual(0)
  expect(notification).toBeGreaterThan(firstLowHeapHit)
  expect(notification).toBeLessThan(lowHeap.indexOf('esp_restart()'))
})

test('CCU relay latency is measured in the receive path and reported to MQTT', async () => {
  const listenerSource = await readFile('../main/rawuartudplistener.cpp', 'utf8')
  const udpHelper = await readFile('../include/udphelper.h', 'utf8')
  const mqttSource = await readFile('../main/mqtt_handler.cpp', 'utf8')
  const metricsSource = await readFile('../main/metrics.cpp', 'utf8')

  // The timestamp has to be taken in the lwIP callback, not in the handler
  // task — taking it after dequeue would measure nothing at all, since the
  // whole point is the gap between those two moments.
  expect(udpHelper).toContain('uint32_t enqueued_us')
  const receiveCallback = listenerSource.slice(
    listenerSource.indexOf('bool RawUartUdpListener::_udpReceivePacket'),
    listenerSource.indexOf('Index 0 - Type:')
  )
  expect(receiveCallback).toContain('event.enqueued_us = (uint32_t)esp_timer_get_time()')

  // Unsigned subtraction, so the 32-bit microsecond wraparound is not a
  // special case. A signed or widened subtraction here would report absurd
  // latencies roughly every 71 minutes.
  expect(listenerSource).toContain('(uint32_t)esp_timer_get_time() - event.enqueued_us')
  expect(listenerSource).toContain('g_queue_wait_max.record(waited_us)')
  expect(listenerSource).toContain('g_queue_depth_max.record')

  // Disjoint buckets: an else-if chain, so one slow datagram counts once.
  expect(listenerSource).toMatch(
    /if \(waited_us > 1000000u\) \{[\s\S]*?\} else if \(waited_us > 100000u\) \{[\s\S]*?\} else if \(waited_us > 10000u\) \{/
  )

  // The gauge must be a genuine high-water mark, not a last-value store.
  expect(metricsSource).toContain('compare_exchange_weak')
  expect(metricsSource).toContain('while (value > observed)')
  expect(metricsSource).toContain('# TYPE %s gauge')

  // Reported to MQTT as well as Prometheus: the users hitting this are
  // watching Home Assistant, not scraping /metrics.
  expect(mqttSource).toContain('status/ccu_queue_wait_max_ms')
  expect(mqttSource).toContain('status/ccu_queue_depth_max')
  expect(mqttSource).toContain('status/ccu_delayed_frames')
  expect(mqttSource).toContain('status/ccu_dropped_frames')
  expect(mqttSource).toContain('publish_config("sensor", "ccu_queue_wait_max_ms"')
})

test('stack and NVS diagnostics report the whole picture, not a truncated prefix', async () => {
  const sysinfoSource = await readFile('../main/sysinfo.cpp', 'utf8')
  const webuiSource = await readFile('../main/webui.cpp', 'utf8')
  const prometheusSource = await readFile('../main/prometheus.cpp', 'utf8')
  const mqttSource = await readFile('../main/mqtt_handler.cpp', 'utf8')

  const stackInfo = sysinfoSource.slice(
    sysinfoSource.indexOf('bool SysInfo::writeTaskStackInfo('),
    sysinfoSource.indexOf('bool SysInfo::writeTaskStackInfo(') + 3000
  )

  // uxTaskGetSystemState returns 0 rather than a partial list when the array
  // is too small, so a fixed bound turns the whole diagnostic into
  // "no-tasks" once enough services are enabled to exceed it.
  expect(stackInfo).toContain('uxTaskGetNumberOfTasks()')
  expect(stackInfo).not.toContain('const size_t MAX_TASKS = 32')

  // Same API, same trap in the CPU-usage sampler: a zero count there does not
  // read as an error, it silently reports a fabricated 100% CPU forever.
  expect(sysinfoSource).not.toContain('static const UBaseType_t MAX_TASKS = 32')
  const cpuTask = sysinfoSource.slice(
    sysinfoSource.indexOf('void updateCPUUsageTask'),
    sysinfoSource.indexOf('uint32_t get_voltage(')
  )
  expect(cpuTask).toContain('if (taskCount == 0)')
  expect(cpuTask).toContain('continue;')

  // The list is sorted danger-first, so a fixed output buffer drops exactly
  // the over-provisioned tasks — the ones worth reclaiming stack from.
  expect(stackInfo).toContain('CONFIG_FREERTOS_MAX_TASK_NAME_LEN + 12')
  expect(stackInfo).not.toContain('char out[512]')

  // Same defect one layer up: /sysinfo.json escaped the string into a fixed
  // 640-byte buffer.
  expect(webuiSource).not.toContain('char stack_buf[640]')
  expect(webuiSource).not.toContain('stacks.size() * 2')
  expect(webuiSource).toContain('send_json_string_chunks')
  expect(webuiSource).toContain('writeTaskStackInfo')
  expect(stackInfo).toContain('alloc-failed')

  // NVS occupancy is exported: exhausting the 16 KiB partition presents as
  // settings that will not save, with no obvious error.
  expect(prometheusSource).toContain('hbrfeth_nvs_entries')
  expect(prometheusSource).toContain('nvs_get_stats(NULL, &nvs)')
  expect(mqttSource).toContain('status/nvs_usage')
  expect(mqttSource).toContain('publish_config("sensor", "nvs_usage"')
})

test('Raw-UART receive path avoids per-packet heap churn for ordinary frames', async () => {
  const source = await readFile('../main/rawuartudplistener.cpp', 'utf8')

  expect(source).not.toContain('#include <vector>')
  expect(source).not.toContain('malloc(sizeof(udp_event_t))')
  // The descriptor lives in the queue itself; the depth it is created with is
  // pinned by "the relay queue keeps the depth that 2.1.10 shipped" below.
  expect(source).toContain('unsigned char small_data[256]')
  expect(source).toContain('if (length > sizeof(small_data))')
  expect(source).toContain('if (!heap_data.value)')
})

test('the stored language is fetched from the device as its own file before the first render', async ({ page }) => {
  // Only English is inside main.js; every other language is a file under
  // /locales/ that the WebUI loads on demand (firmware >= 2.4.8). It has to
  // be there before the app mounts, or the interface comes up in English.
  const localeRequests = []
  // Only the device's own files, not Vite's source modules under /src/locales/.
  const isLocaleFile = url => new URL(url).pathname.startsWith('/locales/')
  await page.route(isLocaleFile, async route => {
    localeRequests.push(new URL(route.request().url()).pathname)
    await route.continue()
  })
  await page.addInitScript(() => localStorage.setItem('locale', 'de'))

  await page.goto(`${BASE_URL}/about`)
  await expect(page.locator('.hero-title')).toHaveText('Über')

  expect(localeRequests).toEqual(['/locales/de.js'])
  // English comes from the bundle: no second file.
  await page.locator('.locale-picker .utility-row').click()
  await page.locator('.locale-picker .locale-menu-item', { hasText: 'English' }).click()
  await expect(page.locator('.hero-title')).toHaveText('About')
  expect(localeRequests).toEqual(['/locales/de.js'])

  // Back to German: served from memory now, not from the device again.
  await page.locator('.locale-picker .utility-row').click()
  await page.locator('.locale-picker .locale-menu-item', { hasText: 'Deutsch' }).click()
  await expect(page.locator('.hero-title')).toHaveText('Über')
  expect(localeRequests).toEqual(['/locales/de.js'])
})

test('a language file the device does not deliver falls back to English', async ({ page }) => {
  await page.route('**/locales/de.js**', route => route.abort())
  await page.addInitScript(() => localStorage.setItem('locale', 'de'))

  await page.goto(`${BASE_URL}/about`)
  await expect(page.locator('.hero-title')).toHaveText('About')
  // Remembered, so the next load does not repeat the failed request.
  expect(await page.evaluate(() => localStorage.getItem('locale'))).toBe('en')
})

test('a failed language switch keeps the current language', async ({ page }) => {
  await page.route('**/locales/fr.js**', route => route.abort())

  await page.goto(`${BASE_URL}/about`)
  await expect(page.locator('.hero-title')).toHaveText('About')
  await page.locator('.locale-picker .utility-row').click()
  await page.locator('.locale-picker .locale-menu-item', { hasText: 'Français' }).click()

  await expect(page.locator('.app-toast')).toBeVisible()
  await expect(page.locator('.hero-title')).toHaveText('About')
  expect(await page.evaluate(() => localStorage.getItem('locale'))).toBe('en')
})

test('project documentation advertises exactly the four shipped locales', async () => {
  const localeIndex = await readFile('src/locales/index.js', 'utf8')
  const localeCodes = [...localeIndex.matchAll(/\{ code: '([a-z]{2})'/g)].map(match => match[1])
  expect(localeCodes).toEqual(['de', 'en', 'fr', 'it'])

  const documentation = await Promise.all([
    readFile('../README.md', 'utf8'),
    readFile('../CHANGELOG.md', 'utf8'),
    readFile('../docs/WIKI.md', 'utf8'),
    readFile('../generate_release_notes.py', 'utf8'),
    readFile('../release/RELEASE_NOTES.md', 'utf8')
  ])
  const combined = documentation.join('\n')

  expect(combined).not.toMatch(/10[ -]?(?:Sprachen|languages|locales)/i)
  expect(documentation[0]).toContain('Deutsch, Englisch, Französisch und Italienisch')
  expect(documentation[2]).toContain('4 Sprachen: Deutsch, Englisch, Französisch und Italienisch')
})

test('settings and system actions do not overflow a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))

  await page.goto(`${BASE_URL}/settings?tab=backup`)
  await expect(page.getByRole('heading', { name: 'System actions' })).toBeVisible()

  const layout = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    actionBounds: [...document.querySelectorAll('.system-action')].map(element => {
      const rect = element.getBoundingClientRect()
      return { left: rect.left, right: rect.right }
    })
  }))

  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth)
  expect(layout.actionBounds).toHaveLength(3)
  expect(layout.actionBounds.every(bounds =>
    bounds.left >= 0 && bounds.right <= layout.viewportWidth
  )).toBe(true)
})

test('a phone hides the settings save bar while there is nothing to save', async ({ page }) => {
  // Stacked as two large rows the bar covered the lower fifth of the screen
  // for good, although both of its buttons were disabled.
  await page.setViewportSize({ width: 375, height: 740 })
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))

  await page.goto(`${BASE_URL}/settings?tab=network`)
  const hostname = page.locator('label.form-label').filter({ hasText: /^Hostname$/ }).locator('..').locator('input')
  const bar = page.locator('.floating-footer')
  await expect(hostname).toHaveValue('hb-rf-eth')
  await expect(bar).toBeHidden()

  // The first edit slides the bar in; discarding the edit hides it again.
  await hostname.fill('changed-host')
  await expect(bar).toBeVisible()
  await expect(bar.locator('.save-btn')).toBeEnabled()
  await bar.locator('.discard-btn').click()
  await expect(hostname).toHaveValue('hb-rf-eth')
  await expect(bar).toBeHidden()
})

test('network ping sends authentication and shows structured results', async ({ page }) => {
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))
  let authorization = ''
  await page.route('**/api/ping', route => {
    authorization = route.request().headers().authorization || ''
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ success: true, latency_ms: 7 })
    })
  })

  await page.goto(`${BASE_URL}/settings?tab=network`)
  await page.getByPlaceholder('192.168.1.1').fill('192.168.1.1')
  await page.getByRole('button', { name: 'Ping', exact: true }).click()

  await expect(page.getByText('Ping successful. Latency: 7 ms')).toBeVisible()
  expect(authorization).toBe('Token device-secret-token')
})

test('settings show field-level network and NTP validation messages', async ({ page }) => {
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings: { ...settings, useDHCP: false } })
  }))

  await page.goto(`${BASE_URL}/settings?tab=network`)
  const netmask = page.locator('label.form-label').filter({ hasText: /^Netmask$/ }).locator('..').locator('input')
  await netmask.fill('255.0.255.0')
  await page.locator('.floating-footer .save-btn').click()
  await expect(page.getByText('Invalid subnet mask. Its set bits must be contiguous.')).toBeVisible()

  await page.getByRole('button', { name: 'Time' }).click()
  const ntp = page.locator('label.form-label').filter({ hasText: /^NTP Server$/ }).locator('..').locator('input')
  await ntp.fill('bad host name')
  await expect(page.getByText('Invalid NTP server or port.')).toBeVisible()
})

test('wrong current password is shown in the active locale', async ({ page }) => {
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))
  await page.route('**/api/change-password', route => route.fulfill({
    status: 403,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: 'current_password_incorrect' })
  }))

  await page.goto(`${BASE_URL}/settings`)
  await page.getByRole('button', { name: 'Change Password' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[autocomplete="current-password"]').fill('Wrong123')
  const newPasswordInputs = dialog.locator('input[autocomplete="new-password"]')
  await newPasswordInputs.nth(0).fill('Correct123')
  await newPasswordInputs.nth(1).fill('Correct123')
  await dialog.getByRole('button', { name: 'Change Password' }).click()
  await expect(dialog.getByText('The current password is incorrect.')).toBeVisible()
})

test('updates sub-navigation uses the shared design and switches child routes', async ({ page }) => {
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))
  await page.route('**/api/webui/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      valid: true,
      version: '1.0.0-Beta.6',
      effectiveVersion: '1.0.0-Beta.6',
      partitionSize: 327680,
      usedBytes: 250000
    })
  }))

  await page.goto(`${BASE_URL}/updates/firmware`)

  const navigation = page.locator('.updates-page > .tabs-container')
  const control = navigation.locator('.segmented-control')
  const firmwareTab = control.getByRole('link', { name: /Device firmware/ })
  const webUiTab = control.getByRole('link', { name: /WebUI/ })

  await expect(navigation).toBeVisible()
  await expect(navigation).toHaveCSS('display', 'flex')
  await expect(control).toHaveCSS('display', 'grid')
  await expect(firmwareTab).toHaveClass(/active/)
  await expect(firmwareTab).toHaveCSS('min-height', '68px')
  await expect(firmwareTab).toContainText('ESP32, network and radio')
  await expect(webUiTab).toContainText('Browser-based controls')
  await expect(page.locator('.firmware-page')).toBeVisible()
  await expect(page.locator('.firmware-page .content-grid > .update-card')).toHaveCount(3)
  await expect(page.locator('.firmware-page .update-card > .card-header')).toHaveCount(3)
  await expect(page.locator('.firmware-page .update-card > .card-body')).toHaveCount(3)

  const tabSizes = await control.locator('.segment-btn').evaluateAll(tabs => tabs.map(tab => ({
    width: tab.getBoundingClientRect().width,
    height: tab.getBoundingClientRect().height
  })))
  expect(tabSizes).toHaveLength(2)
  expect(Math.abs(tabSizes[0].width - tabSizes[1].width)).toBeLessThan(1)
  expect(tabSizes.every(tab => tab.height >= 44)).toBe(true)

  await webUiTab.click()
  await expect(page).toHaveURL(`${BASE_URL}/updates/webui`)
  await expect(webUiTab).toHaveClass(/active/)
  await expect(page.locator('.www-page')).toBeVisible()
  await expect(page.locator('.www-page .content-grid > .update-card')).toHaveCount(2)
  await expect(page.locator('.www-page .update-card > .card-header')).toHaveCount(2)
  await expect(page.locator('.www-page .update-card > .card-body')).toHaveCount(2)

  await page.setViewportSize({ width: 390, height: 844 })
  const mobileBounds = await control.evaluate(element => {
    const rect = element.getBoundingClientRect()
    return { left: rect.left, right: rect.right, viewportWidth: window.innerWidth }
  })
  expect(mobileBounds.left).toBeGreaterThanOrEqual(0)
  expect(mobileBounds.right).toBeLessThanOrEqual(mobileBounds.viewportWidth)
})

test('automatic update configuration loads from and saves through the config endpoint', async ({ page }) => {
  const savedConfigs = []
  await page.route('**/api/update/config**', route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          mode: 'notify', channel: 'stable', intervalHours: 24,
          windowStart: 3, windowLength: 2, idleOnly: true
        })
      })
    }
    savedConfigs.push(route.request().postDataJSON())
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        mode: 'auto_webui', channel: 'stable', intervalHours: 12,
        windowStart: 3, windowLength: 2, idleOnly: false
      })
    })
  })
  await page.route('**/api/update/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify(idleUpdateStatus({
      schedule: {
        mode: 'notify', channel: 'stable', intervalHours: 24, windowStart: 3, windowLength: 2,
        idleOnly: true, nextCheckIn: 3600, installBlocked: null, lastSeenCheck: 0,
        seenFirmware: '', seenWebui: '', pending: null, stage: null
      }
    }))
  }))

  await page.goto(`${BASE_URL}/updates/firmware`)

  // The loaded device configuration renders into the form.
  const autoCard = page.locator('[data-testid="auto-update-card"]')
  await expect(autoCard).toContainText('Search & notify only')
  await expect(autoCard).toContainText('Next scheduled search')

  // Saving is disabled until something changes; one change produces exactly
  // one POST carrying the complete form.
  const saveButton = autoCard.getByRole('button', { name: 'Save automation' })
  await expect(saveButton).toBeDisabled()
  await page.locator('#auto-mode').selectOption('auto_webui')
  await expect(saveButton).toBeEnabled()
  await saveButton.click()
  await expect.poll(() => savedConfigs.length).toBe(1)
  expect(savedConfigs[0]).toMatchObject({ mode: 'auto_webui', intervalHours: 24, idleOnly: true })

  // The accepted answer re-populates the form, so the button disables again.
  await expect(autoCard).toContainText('Install WebUI automatically')
  await expect(saveButton).toBeDisabled()
})

test('incompatible installed WebUI is never presented as active and shows a persistent repair warning', async ({ page }) => {
  await page.route('**/api/webui/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      mounted: true,
      manifestValid: true,
      compatible: false,
      valid: false,
      version: '1.1.0',
      effectiveVersion: '1.0.0-Beta.8',
      source: 'embedded',
      apiVersion: 2,
      supportedApiVersion: 1,
      minFirmwareVersion: '2.2.5-Beta.1',
      firmwareVersion: '2.2.5-Beta.12',
      compatibilityStatus: 'api_mismatch',
      partitionSize: 327680,
      usedBytes: 260000
    })
  }))

  await page.goto(`${BASE_URL}/`)

  const warning = page.getByTestId('webui-compatibility-warning')
  await expect(warning).toBeVisible()
  await expect(warning).toContainText('WebUI compatibility problem')
  await expect(warning).toContainText('requires API 2')
  await expect(warning).toContainText('firmware supports API 1')
  await expect(warning).toContainText('embedded WebUI is active')

  await warning.getByRole('link', { name: 'Repair WebUI' }).click()
  await expect(page).toHaveURL(`${BASE_URL}/updates/webui`)
})

test('the firmware page never searches on its own and keeps the local upload path', async ({ page }) => {
  // The device searches only when asked. Opening the page must not trigger a
  // search, and the retired endpoint must stay retired.
  let retiredSearchRequests = 0
  await page.route('**/api/check_update**', route => {
    retiredSearchRequests++
    return route.abort()
  })
  let searchRequests = 0
  await page.route('**/api/update/check**', route => {
    searchRequests++
    return route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({ outcome: 'accepted', channel: 'stable' })
    })
  })
  await page.route('**/api/update/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify(idleUpdateStatus())
  }))

  await page.goto(`${BASE_URL}/updates/firmware`)
  await page.waitForTimeout(500)

  const firmwarePage = page.locator('.firmware-page')
  // Reading the stored result on load is fine; starting a search is not.
  expect(searchRequests).toBe(0)
  expect(retiredSearchRequests).toBe(0)

  // Without a previous result the link still points at the release overview.
  await expect(firmwarePage.getByRole('link', { name: 'View on GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/Xerolux/HB-RF-ETH-ng/releases'
  )
  // The manual upload stays the installation path; the search only reports.
  await expect(firmwarePage).toContainText('Install firmware manually')
  await expect(firmwarePage.locator('input[type="file"]')).toHaveCount(1)

  // And a search happens exactly when the button is pressed.
  await firmwarePage.getByRole('button', { name: 'Search for updates now' }).click()
  await expect.poll(() => searchRequests).toBe(1)
})

test('manual WebUI upload uses a raw local image without release metadata', async ({ page }) => {
  let uploadHeaders = null
  let retiredSearchRequests = 0

  await page.route('**/api/webui/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      mounted: true,
      manifestValid: true,
      compatible: true,
      valid: true,
      version: '1.0.0',
      effectiveVersion: '1.0.0',
      source: 'spiffs',
      apiVersion: 1,
      supportedApiVersion: 1,
      minFirmwareVersion: '2.2.5-Beta.1',
      firmwareVersion: '2.2.5-Beta.12',
      compatibilityStatus: 'compatible',
      partitionSize: 327680,
      usedBytes: 250000
    })
  }))
  await page.route('**/api/check_update**', route => {
    retiredSearchRequests++
    return route.abort()
  })
  await page.route('**/api/webui/update', route => {
    uploadHeaders = route.request().headers()
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ success: true, version: '1.0.1' })
    })
  })

  await page.goto(`${BASE_URL}/updates/webui`)
  await page.locator('input[type="file"]').setInputFiles({
    name: 'webui_1.0.1.bin',
    mimeType: 'application/octet-stream',
    buffer: Buffer.alloc(327680)
  })
  await page.getByRole('button', { name: 'Install WebUI' }).click()

  await expect.poll(() => uploadHeaders).not.toBeNull()
  expect(uploadHeaders['content-type']).toContain('application/octet-stream')
  expect(uploadHeaders['x-webui-sha256']).toBeUndefined()
  expect(uploadHeaders['x-webui-api-version']).toBeUndefined()
  expect(uploadHeaders['x-webui-min-firmware-version']).toBeUndefined()
  expect(retiredSearchRequests).toBe(0)
})

test('settings save/discard state follows the edited form immediately', async ({ page }) => {
  const persisted = { ...settings }
  const getUrls = []
  const postUrls = []

  await page.route('**/settings.json**', async route => {
    if (route.request().method() === 'POST') {
      postUrls.push(route.request().url())
      Object.assign(persisted, route.request().postDataJSON())
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true }) })
      return
    }
    getUrls.push(route.request().url())
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ settings: persisted })
    })
  })

  await page.goto(`${BASE_URL}/settings`)
  await page.getByRole('button', { name: 'Network' }).click()

  const hostname = page.locator('label.form-label').filter({ hasText: /^Hostname$/ }).locator('..').locator('input')
  const footer = page.locator('.floating-footer')

  await expect(hostname).toHaveValue('hb-rf-eth')
  await expect(footer).toBeVisible()
  await expect(footer.locator('.discard-btn')).toBeDisabled()
  await expect(footer.locator('.save-btn')).toBeDisabled()

  await hostname.fill('changed-host')
  await expect(footer).toBeVisible()
  await expect(footer.locator('.discard-btn')).toBeEnabled()
  await expect(footer.locator('.save-btn')).toBeEnabled()

  let discardDialogShown = false
  page.once('dialog', dialog => {
    discardDialogShown = true
    dialog.dismiss()
  })
  await footer.locator('.discard-btn').click()
  await expect(hostname).toHaveValue('hb-rf-eth')
  await expect(footer).toBeVisible()
  await expect(footer.locator('.discard-btn')).toBeDisabled()
  await expect(footer.locator('.save-btn')).toBeDisabled()
  expect(discardDialogShown).toBe(false)

  await hostname.fill('saved-host')
  await expect(footer).toBeVisible()
  await footer.locator('.save-btn').click()
  // Both buttons are disabled while the request is in flight, so that state
  // cannot stand for "saved": wait for the recorded request itself.
  await expect.poll(() => postUrls.length).toBe(1)
  await expect(footer).toBeVisible()
  await expect(footer.locator('.discard-btn')).toBeDisabled()
  await expect(footer.locator('.save-btn')).toBeDisabled()
  expect(persisted.hostname).toBe('saved-host')
  expect(getUrls.length).toBeGreaterThan(0)
  expect(getUrls.every(url => new URL(url).searchParams.has('t'))).toBe(true)
  expect(postUrls).toEqual([`${BASE_URL}/settings.json`])
})

test('late header initialization does not discard settings edits', async ({ page }) => {
  let releaseSysInfo
  const sysInfoGate = new Promise(resolve => {
    releaseSysInfo = resolve
  })
  let settingsGetCount = 0

  await page.route('**/sysinfo.json**', async route => {
    await sysInfoGate
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ sysInfo: { currentVersion: '2.2.4-Beta.3' } })
    })
  })
  await page.route('**/settings.json**', async route => {
    if (route.request().method() === 'GET') settingsGetCount++
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ settings })
    })
  })

  const sysInfoResponse = page.waitForResponse(response => response.url().includes('/sysinfo.json'))
  await page.goto(`${BASE_URL}/settings`)
  await page.getByRole('button', { name: 'Network' }).click()

  const hostname = page.locator('label.form-label').filter({ hasText: /^Hostname$/ }).locator('..').locator('input')
  await expect(hostname).toHaveValue('hb-rf-eth')
  await hostname.fill('edit-must-survive')
  await expect(page.locator('.floating-footer')).toBeVisible()

  releaseSysInfo()
  await sysInfoResponse
  await page.waitForTimeout(150)

  expect(settingsGetCount).toBe(1)
  await expect(hostname).toHaveValue('edit-must-survive')
  await expect(page.locator('.floating-footer')).toBeVisible()
})

for (const scenario of [
  {
    name: 'a firmware-valid hostname longer than 32 characters',
    overrides: { hostname: `hb-rf-eth-${'a'.repeat(30)}` }
  },
  {
    name: 'optional empty fields in static IPv6 mode',
    overrides: {
      enableIPv6: true,
      ipv6Mode: 'static',
      ipv6Address: '2001:db8::10',
      ipv6Gateway: '',
      ipv6Dns1: '',
      ipv6Dns2: ''
    }
  },
  {
    name: 'a firmware-valid IPv4-mapped IPv6 address',
    overrides: {
      enableIPv6: true,
      ipv6Mode: 'static',
      ipv6Address: '::ffff:192.168.1.10',
      ipv6Gateway: '2001:db8::1',
      ipv6Dns1: '2001:4860:4860::8888'
    }
  }
]) {
  test(`settings can still be saved with ${scenario.name}`, async ({ page }) => {
    const persisted = { ...settings, ...scenario.overrides }
    let postCount = 0

    await page.route('**/settings.json**', async route => {
      if (route.request().method() === 'POST') {
        postCount++
        Object.assign(persisted, route.request().postDataJSON())
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true }) })
        return
      }
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ settings: persisted })
      })
    })

    await page.goto(`${BASE_URL}/settings`)
    const ccuIp = page.locator('.form-group', { hasText: 'CCU IP address' }).locator('input')
    await ccuIp.fill('192.168.1.11')
    await page.locator('.floating-footer .save-btn').click()

    await expect.poll(() => postCount).toBe(1)
    await expect(page.locator('.floating-footer')).toBeVisible()
    await expect(page.locator('.floating-footer .save-btn')).toBeDisabled()
  })
}

test('invalid settings reveal the affected tab instead of silently ignoring save', async ({ page }) => {
  let postCount = 0
  await page.route('**/settings.json**', async route => {
    if (route.request().method() === 'POST') {
      postCount++
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true }) })
      return
    }
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ settings })
    })
  })

  await page.goto(`${BASE_URL}/settings`)
  await page.getByRole('button', { name: 'Network' }).click()
  await page.locator('label.form-label').filter({ hasText: /^Hostname$/ }).locator('..').locator('input').fill('invalid_hostname')
  await page.getByRole('button', { name: 'General' }).click()
  await page.locator('.form-group', { hasText: 'CCU IP address' }).locator('input').fill('192.168.1.11')
  await page.locator('.floating-footer .save-btn').click()

  await expect(page.getByRole('button', { name: 'Network' })).toHaveClass(/active/)
  await expect(page.locator('.floating-footer .footer-alert')).toContainText('Please correct the highlighted fields.')
  expect(postCount).toBe(0)
})

test('firmware update page does not load the retired release archive', async ({ page }) => {
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))

  let localRequests = 0
  let externalRequests = 0
  await page.route('**/api/firmware_archive**', async route => {
    localRequests++
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ releases: [] })
    })
  })
  await page.route('https://raw.githubusercontent.com/Xerolux/HB-RF-ETH-ng/main/archive.json**', async route => {
    externalRequests++
    await route.abort()
  })

  await page.goto(`${BASE_URL}/updates/firmware`)
  await page.waitForTimeout(250)
  expect(localRequests).toBe(0)
  expect(externalRequests).toBe(0)
  await expect(page.locator('.archive-refresh')).toHaveCount(0)
  await expect(page.locator('.archive-error')).toBeHidden()
})

test('crash log modal shows recovered tail once after a crash', async ({ page }) => {
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))
  await page.route('**/api/log/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ enabled: false, persistent: false })
  }))
  await page.route('**/api/crash_log**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      available: true,
      tail: '[heap_watchdog] low heap: free=18432 largest=16384 uptime=84213s\nI (84213) mqtt: published status'
    })
  }))

  await page.goto(`${BASE_URL}/systemlog`)

  // The crash recovery modal auto-opens and shows the recovered tail.
  const modal = page.locator('.modal.show')
  await expect(modal).toBeVisible({ timeout: 5000 })
  await expect(modal).toContainText('[heap_watchdog] low heap')
  await expect(modal).toContainText('published status')

  // Close it.
  await modal.locator('.btn-primary', { hasText: /close/i }).click()
  await expect(modal).toBeHidden()

  // The backend clears the snapshot after the first read — a reload without
  // re-stubbing must not re-show it. The page falls back to the default
  // (empty) route handler here, which returns a 404-ish body; the modal
  // stays hidden.
  await page.unroute('**/api/crash_log**')
  await page.route('**/api/crash_log**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ available: false, tail: '' })
  }))
  await page.goto(`${BASE_URL}/systemlog`)
  await page.waitForTimeout(400)
  await expect(page.locator('.modal.show')).toHaveCount(0)
})

test('live log waits for the authenticated WebSocket acknowledgement and closes cleanly', async ({ page }) => {
  await page.addInitScript(() => {
    class FakeWebSocket {
      static instances = []

      constructor(url) {
        this.url = url
        this.readyState = 0
        FakeWebSocket.instances.push(this)
        queueMicrotask(() => {
          if (this.readyState !== 0) return
          this.readyState = 1
          this.onopen?.({})
        })
      }

      close() {
        if (this.readyState === 3) return
        this.readyState = 3
        queueMicrotask(() => this.onclose?.({ code: 1000 }))
      }

      emit(data) {
        this.onmessage?.({ data })
      }
    }

    window.WebSocket = FakeWebSocket
    window.__fakeWebSockets = FakeWebSocket.instances
  })

  let logGetCount = 0
  await page.route('**/api/log/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ enabled: true, persistent: true, subscribers: 0 })
  }))
  await page.route(/\/api\/log(?:\?.*)?$/, route => {
    logGetCount++
    return route.fulfill({
      contentType: 'text/plain',
      headers: { 'X-Log-Total': '0' },
      body: ''
    })
  })
  await page.route('**/api/log/disable**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ enabled: false })
  }))
  await page.route('**/api/crash_log**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ available: false, tail: '' })
  }))

  await page.goto(`${BASE_URL}/systemlog`)
  const logSocketCount = () => page.evaluate(() =>
    window.__fakeWebSockets.filter(socket => socket.url.includes('/api/log/stream')).length
  )
  await expect.poll(logSocketCount).toBe(1)
  expect(await page.evaluate(() =>
    window.__fakeWebSockets.find(socket => socket.url.includes('/api/log/stream')).url
  )).toContain(
    '/api/log/stream?token=device-secret-token&offset=0'
  )

  // A transport-level open or arbitrary data must not mark the application
  // stream ready. Only the server's post-handshake acknowledgement does.
  await page.evaluate(() =>
    window.__fakeWebSockets.find(socket => socket.url.includes('/api/log/stream')).emit('I (1) premature: ignored\n')
  )
  await expect(page.locator('.log-container')).not.toContainText('premature')

  await page.evaluate(() => {
    const socket = window.__fakeWebSockets.find(socket => socket.url.includes('/api/log/stream'))
    const backlog = 'I (1) app: snapshot backlog\n'
    const backlogBytes = new TextEncoder().encode(backlog).length
    socket.emit(`stream snapshot ${backlogBytes}\n`)
    socket.emit(`stream backlog ${backlogBytes}\n`)
    socket.emit(backlog)
    socket.emit(`stream connected ${backlogBytes}\n`)

    const live = 'I (2) app: live frame\n'
    const liveEnd = backlogBytes + new TextEncoder().encode(live).length
    socket.emit(`stream data ${liveEnd}\n${live}`)

    const colored = [
      '\u001b[0;31mE (3) app: colored error\u001b[0m\n',
      '\u001b[0;33mW (4) app: colored warning\u001b[0m\n',
      '\u001b[0;32mI (5) app: colored info\u001b[0m\n',
      '\u001b[0;36mD (6) app: colored debug\u001b[0m\n'
    ]
    let coloredEnd = liveEnd
    for (const line of colored) {
      coloredEnd += new TextEncoder().encode(line).length
      socket.emit(`stream data ${coloredEnd}\n${line}`)
    }
  })
  await expect(page.locator('.log-container')).toContainText('snapshot backlog')
  await expect(page.locator('.log-container')).toContainText('live frame')
  await expect(page.locator('.log-container')).not.toContainText('stream connected')
  await expect(page.locator('.log-container')).not.toContainText('stream snapshot')

  await page.locator('.level-filter').selectOption('E')
  await expect(page.locator('.log-container')).toContainText('colored error')
  await expect(page.locator('.log-container')).not.toContainText('colored warning')
  await page.locator('.level-filter').selectOption('W')
  await expect(page.locator('.log-container')).toContainText('colored warning')
  await page.locator('.level-filter').selectOption('I')
  await expect(page.locator('.log-container')).toContainText('colored info')
  await page.locator('.level-filter').selectOption('D')
  await expect(page.locator('.log-container')).toContainText('colored debug')
  await page.locator('.level-filter').selectOption('all')

  // Once acknowledged, the offset-aware stream is authoritative. The old
  // setInterval captured the initial false state and kept polling every 5s.
  await page.waitForTimeout(5500)
  expect(logGetCount).toBe(1)

  // Intentional shutdown must not let the socket's late close event create a
  // new reconnect loop.
  await page.locator('.toggle-chip input').uncheck()
  await page.waitForTimeout(2200)
  expect(await logSocketCount()).toBe(1)
})

test('log lines render without raw ANSI escape sequences', async ({ page }) => {
  // The device log buffer captures ESP_LOG output with its color codes. The
  // page used to print them verbatim, so every line started with a literal
  // "\u001b[0;32m" — unreadable and breaking text selection.
  await page.addInitScript(() => {
    class FakeWebSocket {
      static instances = []

      constructor(url) {
        this.url = url
        this.readyState = 0
        FakeWebSocket.instances.push(this)
        queueMicrotask(() => {
          if (this.readyState !== 0) return
          this.readyState = 1
          this.onopen?.({})
        })
      }

      close() {
        if (this.readyState === 3) return
        this.readyState = 3
        queueMicrotask(() => this.onclose?.({ code: 1000 }))
      }

      emit(data) {
        this.onmessage?.({ data })
      }
    }

    window.WebSocket = FakeWebSocket
    window.__fakeWebSockets = FakeWebSocket.instances
  })

  await page.route('**/api/log/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ enabled: true, persistent: true, subscribers: 0 })
  }))
  await page.route(/\/api\/log(?:\?.*)?$/, route => route.fulfill({
    contentType: 'text/plain',
    headers: { 'X-Log-Total': '0' },
    body: ''
  }))
  await page.route('**/api/crash_log**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ available: false, tail: '' })
  }))

  await page.goto(`${BASE_URL}/systemlog`)

  // The socket is created asynchronously after the status check resolves.
  await expect.poll(() => page.evaluate(() =>
    window.__fakeWebSockets.filter(s => s.url.includes('/api/log/stream')).length
  )).toBe(1)

  await page.evaluate(() => {
    const socket = window.__fakeWebSockets.find(s => s.url.includes('/api/log/stream'))
    const backlog = '\u001b[0;32mI (718) LogManager: Log buffering enabled (4096 bytes)\u001b[0m\n'
    const backlogBytes = new TextEncoder().encode(backlog).length
    socket.emit(`stream snapshot ${backlogBytes}\n`)
    socket.emit(`stream backlog ${backlogBytes}\n`)
    socket.emit(backlog)
    socket.emit(`stream connected ${backlogBytes}\n`)
  })

  await expect(page.locator('.log-container')).toContainText('Log buffering enabled')
  const renderedText = await page.locator('.log-container').innerText()
  expect(renderedText).not.toContain('\u001b')
  // Level detection still works off the cleaned line.
  await expect(page.locator('.log-line.info')).toHaveCount(1)
})

test('a skipped update search is never presented as an up-to-date result', async ({ page }) => {
  // The defect this guards against: a search that never ran because memory was
  // low used to surface as "no update found", which reads as a reassurance the
  // device never actually earned.
  await page.route('**/api/update/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify(idleUpdateStatus({
      everChecked: false,
      lastSkipReason: 'Too little free memory (free=51 KB, largest block=17 KB)'
    }))
  }))

  await page.goto(`${BASE_URL}/updates/firmware`)

  const card = page.locator('.firmware-page')
  await expect(card).toContainText('Search skipped')
  // The raw firmware reason is localized; the figures survive the mapping.
  await expect(card).toContainText('too little free memory (free: 51 KB, largest block: 17 KB)')
  await expect(card).not.toContainText('Everything is current')
})

test('a cooldown names the seconds until the next attempt', async ({ page }) => {
  await page.route('**/api/update/check', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ outcome: 'cooldown', channel: 'stable', cooldownRemainingSec: 42 })
  }))
  await page.route('**/api/update/status**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify(idleUpdateStatus({}))
  }))

  await page.goto(`${BASE_URL}/updates/firmware`)
  await page.getByRole('button', { name: /search for updates now/i }).click()

  const card = page.locator('.firmware-page')
  // The countdown ticks once per second, so match the wording with the figure
  // rather than pinning one specific second.
  await expect(card).toContainText(/try again in 4\d seconds/)
})

test('the update search reports its result durably, not only as a toast', async ({ page }) => {
  await page.route('**/api/update/status**', route => {
    // Before the check: nothing known yet. After it was triggered the device
    // reports a real finding.
    const body = !checkBody
      ? idleUpdateStatus()
      : idleUpdateStatus({
          everChecked: true,
          channel: 'beta',
          lastCheck: 1789012345,
          latestFirmware: '2.3.0',
          latestWebui: '1.0.0',
          firmwareUpdateAvailable: true,
          notesUrl: 'https://github.com/Xerolux/HB-RF-ETH-ng/releases/tag/v2.3.0'
        })
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) })
  })

  let checkBody = null
  await page.route('**/api/update/check**', route => {
    checkBody = route.request().postDataJSON()
    route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({ outcome: 'accepted', channel: 'beta' })
    })
  })

  await page.goto(`${BASE_URL}/updates/firmware`)
  const card = page.locator('.firmware-page')

  // Before any search the page says so explicitly rather than implying currency.
  await expect(card).toContainText('No search has been run yet')

  await page.locator('#update-channel').selectOption('beta')
  await card.getByRole('button', { name: 'Search for updates now' }).click()

  // The finding stays on the page; it does not disappear after a few seconds.
  await expect(card).toContainText('New firmware available: 2.3.0')
  await page.waitForTimeout(6000)
  await expect(card).toContainText('New firmware available: 2.3.0')

  // The selected channel is what the device was actually asked for.
  expect(checkBody).toEqual({ channel: 'beta' })
})

test('the relay statistics page shows the whole relay picture and can reset its peaks', async ({ page }) => {
  let resetCalls = 0
  let overviewCalls = 0
  await page.route('**/api/system/overview**', route => {
    overviewCalls += 1
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        totalInternalHeap: 320000,
        usedInternalHeap: 180000,
        freeInternalHeap: 140000,
        minimumFreeHeap: 120000,
        largestFreeBlock: 90000,
        resetReasonText: 'Power on',
        psramAvailable: false,
        ccuRelay: {
          queueWaitMaxMs: 142,
          queueWaitMaxUs: 142000,
          queueDepthMax: 61,
          queueCapacity: 64,
          waitOver10ms: 37,
          waitOver100ms: 9,
          waitOver1s: 2,
          drops: 4,
          rxFrames: 20000,
          txFrames: 19996,
          keepalives: 512,
          sessionActive: true,
          lastRxAgeMs: 240
        }
      })
    })
  })
  await page.route('**/api/system/relay-stats/reset', route => {
    resetCalls += 1
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true }) })
  })

  await page.goto(`${BASE_URL}/diagnostics`)
  const shell = page.locator('.diagnostics-page')

  // Every figure the issue asked users for has to be readable here — the
  // reporters have neither MQTT nor a Prometheus scrape.
  await expect(shell).toContainText('142 ms')
  await expect(shell).toContainText('61 / 64')
  await expect(shell).toContainText('CCU connected')
  for (const value of [/20[.,]000/, /19[.,]996/, /512/]) {
    await expect(shell).toContainText(value)
  }

  // A drop count is meaningless without the traffic it happened in, so the
  // page states the rate alongside the absolute number.
  await expect(shell.locator('.stat', { hasText: 'Dropped' })).toContainText('%')

  // Occupancy at 61 of 64, drops, and delays past 100 ms are exactly the
  // situation this page exists to surface, so they must stand out, not blend in.
  await expect(shell.locator('.stat-warn')).toHaveCount(5)

  await shell.getByRole('button', { name: 'Reset peak values' }).click()
  await expect.poll(() => resetCalls).toBe(1)
  await expect.poll(() => overviewCalls).toBeGreaterThan(1)
  // The reset has to be confirmed visibly; a silent no-op toast call leaves
  // the user unable to tell whether anything happened.
  await expect(page.locator('.app-toast-stack')).toContainText('Peak values reset')
})

test('the radio-module card tells reset breaks apart from real line errors and can be reset', async ({ page }) => {
  let resetCalls = 0
  await page.route('**/api/system/overview**', route => {
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        totalInternalHeap: 320000,
        freeInternalHeap: 140000,
        ccuRelay: {
          queueWaitMaxMs: 0, queueWaitMaxUs: 0, queueDepthMax: 0, queueCapacity: 64,
          waitOver10ms: 0, waitOver100ms: 0, waitOver1s: 0, drops: 0,
          rxFrames: 373, txFrames: 241, keepalives: 12, sessionActive: true, lastRxAgeMs: 1000
        },
        radioUart: {
          fifoOverflows: 0, bufferFull: 0, oversize: 0, flushedBytes: 0,
          breaks: 0, parityErrors: 0, frameErrors: 2,
          // The three breaks every boot produces (start, after detection,
          // CCU connect) used to show up as "3 line errors" in orange.
          resetLineEvents: 3,
          // Two boot resets plus one CCU start: normal. Only a CCU that
          // keeps resetting the module in steady state is highlighted.
          moduleResets: 7, moduleResetsCcu: 5,
          readTimeouts: 0, txErrors: 0,
          rxBacklogMax: 39, rxRingSize: 2048, txRingSize: 2048, rxFullThreshold: 64,
          rxFrames: 373, txFrames: 241, rxBytes: 9000, txBytes: 6000
        }
      })
    })
  })
  await page.route('**/api/system/relay-stats/reset', route => {
    resetCalls += 1
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true }) })
  })

  await page.goto(`${BASE_URL}/diagnostics`)
  const shell = page.locator('.diagnostics-page')

  // The summed "line errors" figure only carries the real ones; the reset
  // breaks are shown on their own and never highlighted, because three per
  // boot are the normal signature, not lost traffic.
  await expect(shell.locator('.stat', { hasText: 'Line errors' })).toContainText('2')
  const resetStat = shell.locator('.stat', { hasText: 'After module reset' })
  await expect(resetStat).toContainText('3')
  await expect(resetStat).not.toHaveClass(/stat-warn/)

  // The resets themselves are named, split by requester, and a handful per
  // CCU start stays plain.
  const ccuResets = shell.locator('.stat', { hasText: 'Module resets by CCU' })
  await expect(ccuResets).toContainText('5')
  await expect(ccuResets).not.toHaveClass(/stat-warn/)
  await expect(shell.locator('.stat', { hasText: 'Module resets total' })).toContainText('7')

  // A break and a framing error point at different things (cable / reset
  // line vs. baud rate / timing), so the page names each kind.
  await expect(shell.locator('.stat', { hasText: 'Framing errors' })).toContainText('2')
  await expect(shell.locator('.stat', { hasText: 'Framing errors' })).toHaveClass(/stat-warn/)
  await expect(shell.locator('.stat', { hasText: 'Break conditions' })).toContainText('0')
  await expect(shell.locator('.stat', { hasText: 'Break conditions' })).not.toHaveClass(/stat-warn/)
  await expect(shell).toContainText('three to five')

  // The one reset button covers both halves of the bridge, and the page
  // says so - "you cannot reset the UART values" was the first field report.
  await expect(shell).toContainText('also clears the counters on this card')
  await shell.getByRole('button', { name: 'Reset peak values' }).click()
  await expect.poll(() => resetCalls).toBe(1)
})

test('a CCU that keeps resetting the module is highlighted as the finding', async ({ page }) => {
  await page.route('**/api/system/overview**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      totalInternalHeap: 320000, freeInternalHeap: 140000,
      ccuRelay: {
        queueWaitMaxMs: 0, queueWaitMaxUs: 0, queueDepthMax: 0, queueCapacity: 64,
        waitOver10ms: 0, waitOver100ms: 0, waitOver1s: 0, drops: 0,
        rxFrames: 28008, txFrames: 59372, keepalives: 25736, sessionActive: true, lastRxAgeMs: 96
      },
      // The field picture from #447 on Beta.13: 238 line events after resets
      // in seven hours, 2 real breaks, nothing else - which is only readable
      // once the resets themselves are on the page.
      radioUart: {
        fifoOverflows: 0, bufferFull: 0, oversize: 0, flushedBytes: 0,
        breaks: 2, parityErrors: 0, frameErrors: 0, resetLineEvents: 238,
        moduleResets: 240, moduleResetsCcu: 238,
        readTimeouts: 0, txErrors: 0,
        rxBacklogMax: 64, rxRingSize: 2048, txRingSize: 2048, rxFullThreshold: 64,
        rxFrames: 9028, txFrames: 3286, rxBytes: 90000, txBytes: 30000
      }
    })
  }))

  await page.goto(`${BASE_URL}/diagnostics`)
  const shell = page.locator('.diagnostics-page')

  const ccuResets = shell.locator('.stat', { hasText: 'Module resets by CCU' })
  await expect(ccuResets).toContainText('238')
  await expect(ccuResets).toHaveClass(/stat-warn/)
  // The events those resets caused stay plain: they are the consequence.
  await expect(shell.locator('.stat', { hasText: 'After module reset' })).not.toHaveClass(/stat-warn/)
  await expect(shell).toContainText('the CCU keeps re-opening the link')
})

test('module resets are excluded from the UART line-error counters in firmware', async () => {
  const connector = await readFile('../main/radiomoduleconnector.cpp', 'utf8')
  const header = await readFile('../include/radiomoduleconnector.h', 'utf8')
  const overview = await readFile('../main/system_overview_api.cpp', 'utf8')

  // resetModule() stamps the window before it pulls the reset line, and the
  // UART task classifies break/parity/framing events against that stamp.
  const stamp = connector.indexOf('s_module_reset_ms.store(nowMs()')
  const pull = connector.indexOf('gpio_set_level(HM_RST_PIN, 1)')
  expect(stamp).toBeGreaterThan(-1)
  expect(pull).toBeGreaterThan(stamp)
  expect(connector).toContain('if (insideModuleResetWindow(window_ms))')
  expect(connector).toContain('g_uart_reset_line_events.inc()')
  // Breaks get the long window (the module firmware's start-up pulls the
  // line low seconds after the reset); parity and framing errors the short one.
  expect(connector).toContain('HM_UART_RESET_BREAK_WINDOW_MS = 10000')
  expect(connector).toContain('HM_UART_RESET_LINE_WINDOW_MS  = 500')
  // Resets are counted by requester, and the CCU's raw-uart command says so.
  expect(connector).toContain('g_module_resets_ccu.inc()')
  const listener = await readFile('../main/rawuartudplistener.cpp', 'utf8')
  expect(listener).toContain('resetModule(RadioModuleConnector::RESET_BY_CCU)')

  // Real line errors leave a timestamped, rate-limited trace like overflows do.
  expect(connector).toContain('on the radio module link, discarding partial frame')

  // The reset endpoint rebases the UART failure counters, not only the gauge.
  expect(header).toContain('void radio_uart_reset_window(void)')
  expect(overview).toContain('radio_uart_reset_window();')
  expect(overview).toContain('"resetLineEvents"')
  expect(overview).toContain('"moduleResetsCcu"')
})

test('firmware without relay counters is named as such, not rendered as all-clear', async ({ page }) => {
  await page.route('**/api/system/overview**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ totalInternalHeap: 320000, freeInternalHeap: 140000 })
  }))

  await page.goto(`${BASE_URL}/diagnostics`)
  const shell = page.locator('.diagnostics-page')

  // Zeros from an initial client-side state would read as "no drops, no
  // delays" — exactly the wrong conclusion on firmware that reports nothing.
  await expect(shell).toContainText('does not report relay statistics yet')
  await expect(shell.getByRole('button', { name: 'Reset peak values' })).toBeDisabled()
})

test('the relay queue keeps the depth that 2.1.10 shipped', async () => {
  const header = await readFile('../include/rawuartudplistener.h', 'utf8')
  const listenerSource = await readFile('../main/rawuartudplistener.cpp', 'utf8')

  // Halving this to 32 was measured on an idle bench, not on an installation
  // with dozens of devices, and it is the one relay-path regression against
  // 2.1.10 that reporters could actually feel.
  expect(header).toContain('#define RAW_UART_UDP_QUEUE_DEPTH 64')
  expect(listenerSource).toContain('xQueueCreate(RAW_UART_UDP_QUEUE_DEPTH, sizeof(udp_event_t))')

  // Frame totals give the drop count a denominator; without them a "4 drops"
  // reading cannot be judged at all.
  for (const field of ['rx_frames', 'tx_frames', 'keepalives']) {
    expect(header).toContain(field)
    expect(listenerSource).toContain(`out->${field}`)
  }
})

test('the restart countdown names the same duration it counts down', async ({ page }) => {
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ settings })
  }))
  await page.route('**/api/restart', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ success: true })
  }))

  await page.goto(`${BASE_URL}/settings?tab=backup`)
  await page.locator('.system-action.warning').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Restart Now' }).click()

  const overlay = page.locator('.restart-countdown-overlay')
  await expect(overlay).toBeVisible()

  // The hint used to claim a fixed "~35 s" while the firmware-update path
  // counted 120 — the text now takes its number from the running counter, so
  // the two cannot disagree again.
  const counter = Number(await overlay.locator('.countdown-value').innerText())
  expect(counter).toBeGreaterThan(0)
  const hint = await overlay.locator('.countdown-text').innerText()
  const stated = Number(hint.match(/~(\d+) s/)[1])
  expect(stated).toBeGreaterThanOrEqual(counter)
  expect(stated).toBeLessThanOrEqual(counter + 2)
})

test('the firmware upload countdown matches the firmware link-down window', async () => {
  const firmwarePage = await readFile('../webui/src/firmwareupdate.vue', 'utf8')
  const resetSource = await readFile('../main/system_reset.cpp', 'utf8')
  const app = await readFile('../webui/src/app.vue', 'utf8')

  // The countdown names the firmware's exact 35 s link-down window —
  // same constant, no invented margin. 120/40 were both wrong.
  expect(resetSource).toContain('Ethernet off for 35 s');
  expect(firmwarePage).toContain('syncSeconds: FLASH_PAUSE_SECONDS')
  expect(firmwarePage).not.toContain('syncSeconds: 120')
  expect(firmwarePage).not.toContain('syncSeconds: 40')
  expect(app).toContain("t('firmware.restartFlashPauseHint', { seconds: restartUiStore.phaseDuration })")
})

// ---------------------------------------------------------------------------
// Session token, login and form-state hardening
// ---------------------------------------------------------------------------

// Both update pages share one device-side search; these mocks put them in the
// "update available" state in which the install confirmation can be opened.
const availableUpdate = {
  state: 'idle', everChecked: true, channel: 'stable', lastCheck: 1794400000,
  runningFirmware: '2.3.1', runningWebui: '1.1.1', latestFirmware: '2.3.2', latestWebui: '1.1.2',
  firmwareUpdateAvailable: true, webuiUpdateAvailable: true,
  notesUrl: 'https://github.com/Xerolux/HB-RF-ETH-ng/releases/tag/v2.3.2'
}

async function mockUpdateCenter(page, { onUpdateStatus } = {}) {
  const respond = data => route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
  await page.route('**/api/**', respond({}))
  await page.route('**/settings.json**', respond({ settings }))
  await page.route('**/api/update/config**', respond({ mode: 'off', channel: 'stable' }))
  await page.route('**/api/update/status**', async route => {
    if (onUpdateStatus) await onUpdateStatus(route.request())
    await respond(availableUpdate)(route)
  })
  await page.route('**/api/webui/status**', respond({
    effectiveVersion: '1.1.1', valid: true, version: '1.1.1', partitionSize: 327680
  }))
}

test('release notes are fetched without the admin token', async ({ page }) => {
  // GitHub Pages rejects the CORS preflight that an Authorization header
  // forces, so attaching the device token here never leaked it - it just made
  // the changelog-before-install view fail on every real device.
  const deviceAuth = []
  const notesAuth = []
  await mockUpdateCenter(page, {
    onUpdateStatus: async request => { deviceAuth.push((await request.allHeaders()).authorization) }
  })
  await page.route('**/updates/notes/*.md', async route => {
    notesAuth.push((await route.request().allHeaders()).authorization)
    await route.fulfill({ body: '# Improvements\n- Clearer status' })
  })

  await page.goto(`${BASE_URL}/updates/firmware`)
  await page.getByRole('button', { name: 'Install now', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Improvements', exact: true })).toBeVisible()

  expect(notesAuth).toHaveLength(1)
  expect(notesAuth[0]).toBeUndefined()
  expect(deviceAuth.length).toBeGreaterThan(0)
  expect(deviceAuth.every(value => value === 'Token device-secret-token')).toBe(true)
})

test('a logged request failure never prints the admin token', async ({ page }) => {
  // An AxiosError carries the request config, headers included. Anyone pasting
  // a console log into an issue would hand out the session.
  await page.addInitScript(() => {
    window.__loggedAuthorizations = []
    for (const level of ['warn', 'error']) {
      const original = console[level].bind(console)
      console[level] = (...args) => {
        for (const arg of args) {
          const headers = arg?.config?.headers
          for (const name of Object.keys(headers || {})) {
            if (name.toLowerCase() === 'authorization' && headers[name]) {
              window.__loggedAuthorizations.push(String(headers[name]))
            }
          }
        }
        original(...args)
      }
    }
  })
  const fail = route => route.fulfill({ status: 500, body: '' })
  await page.route('**/sysinfo.json**', fail)
  await page.route('**/settings.json**', fail)

  await page.goto(`${BASE_URL}/about`)
  await page.waitForTimeout(1500)

  expect(await page.evaluate(() => window.__loggedAuthorizations)).toEqual([])
})

test('the header update poll stays silent in a hidden tab and catches up on return', async ({ page }) => {
  // The header polls /api/update/status every 8 s on every page. A hidden tab
  // cannot show the install chip, so polling there only loaded the ESP32 for
  // nothing; the poll now skips the request and reads once when the tab is
  // shown again.
  let statusReads = 0
  await mockUpdateCenter(page, { onUpdateStatus: async () => { statusReads++ } })
  await page.addInitScript(() => {
    // document.hidden is read-only on the instance; shadow it for this document.
    window.__tabHidden = true
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__tabHidden })
  })
  await page.clock.install()

  await page.goto(`${BASE_URL}/about`)
  await page.getByRole('heading', { name: 'About' }).waitFor()

  await page.clock.runFor('00:30')
  expect(statusReads).toBe(0)

  await page.evaluate(() => {
    window.__tabHidden = false
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => statusReads).toBe(1)

  // Visible again: the next 8 s tick polls like before. One tick at a time,
  // because the status search folds a tick that lands while the previous
  // request is still in flight into that request.
  await page.clock.runFor('00:08')
  await expect.poll(() => statusReads).toBeGreaterThanOrEqual(2)
})

test('the login error banner can be dismissed', async ({ page }) => {
  await page.route('**/login.json', route => route.fulfill({
    status: 401, contentType: 'application/json', body: JSON.stringify({ isAuthenticated: false })
  }))

  await page.goto(`${BASE_URL}/login`)
  await page.fill('input[name="username"]', 'admin')
  await page.fill('input[type="password"]', 'Wrong123')
  await page.click('.login-btn')
  await expect(page.locator('.login-alert')).toContainText('Login was not successful.')

  await page.locator('.login-alert .btn-close').click()
  await expect(page.locator('.login-alert')).toHaveCount(0)
})

// Visible controls without an accessible name: neither aria-label,
// aria-labelledby or title, nor a wrapping or `for`-bound label, nor a
// placeholder or button value names them (element text only for buttons and
// links).
const unnamedControls = () => [...document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea')]
  .filter(el => {
    const { width, height } = el.getBoundingClientRect()
    return width > 0 && height > 0 && getComputedStyle(el).visibility !== 'hidden'
  })
  .filter(el => {
    if (el.getAttribute('aria-label')?.trim() || el.getAttribute('title')?.trim()) return false
    const references = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
    if (references.map(id => document.getElementById(id)?.textContent.trim()).join(' ').trim()) return false
    if ([...(el.labels || [])].some(label => label.textContent.trim())) return false
    if (['INPUT', 'TEXTAREA'].includes(el.tagName) && el.getAttribute('placeholder')?.trim()) return false
    if (el.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(el.type) && el.value.trim()) return false
    if (el.tagName === 'BUTTON' || el.tagName === 'A') return !el.textContent.trim()
    return true
  })
  .map(el => `${el.tagName.toLowerCase()}${el.type ? `[${el.type}]` : ''}.${String(el.className).split(' ').slice(0, 2).join('.')}`)

test('every visible control carries an accessible name', async ({ page }) => {
  // Switches next to a loose label, icon-only buttons and nearly every text
  // field of the settings and monitoring forms were announced without a name.
  const respond = data => route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
  await page.route('**/settings.json**', respond({ settings }))
  await page.route('**/api/monitoring', respond({
    checkmk: { enabled: true, port: 6556, allowedHosts: '' },
    mqtt: {
      enabled: true, tlsEnable: true, tlsSkipVerify: false, haDiscoveryEnabled: true, commandEnabled: true
    },
    prometheus: { enabled: true, port: 9100 },
    syslog: { enabled: true, server: '' },
    notify: { enabled: true, channels: 3, eventMask: 0xfff, eventMaskSupported: 0xfff }
  }))
  await page.route('**/api/loglevel**', respond({ tags: [{ tag: 'main', level: 'INFO' }, { tag: 'net', level: 'WARN' }] }))

  // Third element: settings the route needs to render the state in question.
  const cases = [
    ['/', 1280], ['/about', 1280], ['/system-overview', 1280], ['/diagnostics', 1280],
    ['/updates/firmware', 1280], ['/updates/webui', 1280], ['/systemlog', 1280], ['/monitoring', 1280],
    ['/settings', 1280], ['/settings?tab=time', 1280], ['/settings?tab=backup', 1280], ['/settings?tab=design', 1280],
    ['/settings?tab=network', 1280, { ...settings, useDHCP: false, enableIPv6: true }],
    ['/theme', 1280], ['/change-password', 1280], ['/login', 1280],
    ['/', 375], ['/settings', 375]
  ]
  for (const [route, width, override] of cases) {
    if (override) await page.route('**/settings.json**', respond({ settings: override }))
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`${BASE_URL}${route}`)
    await page.waitForTimeout(800)
    expect(await page.evaluate(unnamedControls), route).toEqual([])
  }

  // The open phone navigation adds its own close button.
  await page.locator('.mobile-menu-toggle').click()
  await expect(page.locator('.mobile-panel')).toBeVisible()
  expect(await page.evaluate(unnamedControls)).toEqual([])
})

test('the dismiss button of an alert is named in the active language', async ({ page }) => {
  // BAlert rendered the German "Schließen" as the accessible name of its close
  // button into every language.
  await page.route('**/login.json', route => route.fulfill({
    status: 401, contentType: 'application/json', body: JSON.stringify({ isAuthenticated: false })
  }))
  await page.goto(`${BASE_URL}/login`)
  await page.fill('input[name="username"]', 'admin')
  await page.fill('input[type="password"]', 'Wrong123')
  await page.click('.login-btn')

  const dismiss = page.locator('.login-alert').getByRole('button', { name: 'Close', exact: true })
  await expect(dismiss).toBeVisible()
  await dismiss.click()
  await expect(page.locator('.login-alert')).toHaveCount(0)
})

test('a login lockout is named instead of reported as wrong credentials', async ({ page }) => {
  await page.route('**/login.json', route => route.fulfill({
    status: 429, contentType: 'application/json',
    body: JSON.stringify({ isAuthenticated: false, error: 'Too many login attempts. Please try again later.' })
  }))

  await page.goto(`${BASE_URL}/login`)
  await page.fill('input[name="username"]', 'admin')
  await page.fill('input[type="password"]', 'Secret123')
  await page.click('.login-btn')

  await expect(page.locator('.login-alert')).toContainText('Too many login attempts. Please wait a minute and try again.')
  await expect(page.locator('.login-alert')).not.toContainText('Login was not successful.')
})

test('the login footer shows the loading label without a version prefix', async ({ page }) => {
  await page.route('**/sysinfo.json**', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ sysInfo: {} })
  }))
  await page.goto(`${BASE_URL}/login`)
  await expect(page.locator('.version-text')).toHaveText('Loading...')

  // With a known version the "v" prefix belongs to the number, not the label.
  await page.route('**/sysinfo.json**', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ sysInfo: { currentVersion: '2.4.4' } })
  }))
  await page.reload()
  await expect(page.locator('.version-text')).toHaveText('v2.4.4')
})

test('the forced password change page names a wrong current password', async ({ page }) => {
  await page.route('**/api/change-password', route => route.fulfill({
    status: 403, contentType: 'application/json',
    body: JSON.stringify({ success: false, error: 'current_password_incorrect' })
  }))

  await page.goto(`${BASE_URL}/change-password`)
  const inputs = page.locator('.change-password-card input')
  await inputs.nth(0).fill('Wrong123')
  await inputs.nth(1).fill('Correct123')
  await inputs.nth(2).fill('Correct123')
  await page.locator('.change-password-card button[type="submit"]').click()

  const alert = page.locator('.change-password-card .alert-danger')
  await expect(alert).toContainText('The current password is incorrect.')
  await expect(alert).not.toContainText('status code')
})

test('settings save disables both footer buttons while the request is in flight', async ({ page }) => {
  let releaseSave = () => {}
  const saveGate = new Promise(resolve => { releaseSave = resolve })
  let posts = 0
  await page.route('**/settings.json**', async route => {
    if (route.request().method() === 'POST') {
      posts++
      await saveGate
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true }) })
      return
    }
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ settings }) })
  })

  await page.goto(`${BASE_URL}/settings`)
  await page.getByRole('button', { name: 'Network' }).click()
  const hostname = page.locator('label.form-label').filter({ hasText: /^Hostname$/ }).locator('..').locator('input')
  const footer = page.locator('.floating-footer')
  await hostname.fill('saved-host')
  await footer.locator('.save-btn').click()

  await expect(footer.locator('.save-btn')).toBeDisabled()
  await expect(footer.locator('.discard-btn')).toBeDisabled()

  releaseSave()
  await expect.poll(() => posts).toBe(1)
  await expect(footer.locator('.save-btn')).toBeDisabled()
  await page.waitForTimeout(300)
  expect(posts).toBe(1)
})

test('monitoring warns before leaving with unsaved changes', async ({ page }) => {
  await page.route('**/api/monitoring', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({
      checkmk: { enabled: true, port: 6556, allowedHosts: '' },
      mqtt: { enabled: false },
      prometheus: { enabled: false },
      syslog: { enabled: false },
      notify: { enabled: false, channels: 0 }
    })
  }))

  await page.goto(`${BASE_URL}/monitoring`)
  const port = page.locator('input[type="number"]').first()
  await port.fill('6557')
  await expect(page.locator('.floating-footer .save-btn')).toBeVisible()

  let dialogMessage = ''
  page.once('dialog', dialog => { dialogMessage = dialog.message(); dialog.dismiss() })
  await page.locator('a.nav-item[href="/"]').click()
  expect(dialogMessage).toBe('You have unsaved changes. Leave this page anyway?')
  await expect(page).toHaveURL(/\/monitoring$/)
  await expect(port).toHaveValue('6557')

  page.once('dialog', dialog => dialog.accept())
  await page.locator('a.nav-item[href="/"]').click()
  await expect(page).toHaveURL(`${BASE_URL}/`)
})

for (const target of ['firmware', 'webui']) {
  test(`${target}: Escape closes the install confirmation`, async ({ page }) => {
    await mockUpdateCenter(page)
    await page.route('**/updates/notes/*.md', route => route.fulfill({ body: '# Improvements\n- Clearer status' }))

    await page.goto(`${BASE_URL}/updates/${target}`)
    await page.getByRole('button', { name: 'Install now', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}

test('Escape closes the mobile navigation panel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ settings })
  }))

  await page.goto(`${BASE_URL}/`)
  await page.locator('.mobile-menu-toggle').click()
  await expect(page.locator('.mobile-panel')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.locator('.mobile-panel')).toHaveCount(0)
})

test('the WebUI image picker can be reused after clearing the selection', async ({ page }) => {
  await mockUpdateCenter(page)
  await page.goto(`${BASE_URL}/updates/webui`)
  const input = page.locator('.file-drop input[type="file"]')
  const image = { name: 'webui_1.1.2.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(327680) }
  await input.setInputFiles(image)
  await expect(page.locator('.file-drop')).toContainText('webui_1.1.2.bin')

  await page.getByRole('button', { name: 'Clear selection' }).click()
  await expect(page.locator('.file-drop')).not.toContainText('webui_1.1.2.bin')
  // A browser fires no change event for the file that is still selected, so
  // the picker has to forget it as well.
  await expect(input).toHaveValue('')

  await input.setInputFiles(image)
  await expect(page.locator('.file-drop')).toContainText('webui_1.1.2.bin')
})

// Both session-loss paths must hand the current page to the login route, so
// the next login returns to it instead of dropping the user on the dashboard.
async function expectReturnToNetworkSettings(page, loseSession) {
  const respond = data => route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
  let expired = false
  await page.route('**/settings.json**', route => (expired ? route.fulfill({ status: 401, body: '' }) : respond({ settings })(route)))
  await page.route('**/login.json', respond({ isAuthenticated: true, token: 'fresh-token', passwordChanged: true }))

  await page.goto(`${BASE_URL}/settings?tab=network`)
  await expect(page.locator('.floating-footer')).toBeVisible()
  await loseSession(() => { expired = true })
  await expect(page).toHaveURL(/\/login\?redirect=/)

  expired = false
  await page.fill('input[name="username"]', 'admin')
  await page.fill('input[type="password"]', 'Secret123')
  await page.click('.login-btn')
  await expect(page).toHaveURL(`${BASE_URL}/settings?tab=network`)
  await expect(page.locator('.floating-footer')).toBeVisible()
}

test('an expired session returns to the page after the next login', async ({ page }) => {
  // The next authenticated request answers 401: the device forgot the token.
  await expectReturnToNetworkSettings(page, async expire => {
    expire()
    await page.reload()
  })
})

test('an idle timeout returns to the page after the next login', async ({ page }) => {
  await page.clock.install()
  await expectReturnToNetworkSettings(page, async expire => {
    expire()
    // The session stamps its last activity at document start. Jump past the
    // idle timeout so the periodic check ends the session without any request.
    await page.clock.fastForward('06:00')
  })
})

// ---- Inactivity timeout (issue #541) --------------------------------------
// The timeout is a browser-local preference from 1 to 1440 minutes with a
// five-minute default. logout() drops the session token synchronously, so the
// token is the reliable signal for "still logged in" under a faked clock.
const IDLE_TIMEOUT_KEY = 'idleTimeoutMinutes'
const storedIdleTimeout = page => page.evaluate(key => localStorage.getItem(key), IDLE_TIMEOUT_KEY)
const sessionToken = page => page.evaluate(() => sessionStorage.getItem('hb-rf-eth-ng-pw'))
const mockSettings = page => page.route('**/settings.json**', route => route.fulfill({
  contentType: 'application/json', body: JSON.stringify({ settings })
}))

test('the inactivity timeout defaults to five minutes and offers presets up to 24 hours', async ({ page }) => {
  await mockSettings(page)
  await page.goto(`${BASE_URL}/settings`)

  const select = page.locator('#settings-idleTimeout')
  await expect(select).toBeVisible()
  await expect(select).toHaveValue('5')
  expect(await select.locator('option').evaluateAll(options => options.map(option => option.value)))
    .toEqual(['5', '15', '30', '60', '120', '480', '1440', 'custom'])
  await expect(select.locator('option:checked')).toHaveText('5 minutes (default)')
  await expect(select.locator('option[value="1440"]')).toHaveText('1440 minutes (24 hours)')
  await expect(page.locator('#settings-idleTimeoutCustom')).toHaveCount(0)
  // Nothing is written until the user makes a choice: the default is the
  // absence of a preference.
  expect(await storedIdleTimeout(page)).toBeNull()
})

test('a chosen inactivity timeout is kept in the browser and out of the device settings', async ({ page }) => {
  await page.clock.install()
  let deviceSaves = 0
  await page.route('**/settings.json**', route => {
    if (route.request().method() === 'POST') deviceSaves++
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ settings }) })
  })
  await page.goto(`${BASE_URL}/settings`)

  await page.locator('#settings-idleTimeout').selectOption('120')
  await expect(page.locator('.app-toast', { hasText: 'Automatic logout after 120 minutes without input' })).toBeVisible()
  expect(await storedIdleTimeout(page)).toBe('120')
  // The preference is browser-local: it never travels to the device.
  expect(deviceSaves).toBe(0)

  // It survives a reload and governs the running session: six idle minutes end
  // the five-minute default (see the test above) but not this one.
  await page.reload()
  await expect(page.locator('#settings-idleTimeout')).toHaveValue('120')
  await page.clock.fastForward('06:00')
  expect(await sessionToken(page)).toBe('device-secret-token')
  await expect(page).toHaveURL(/\/settings(\?|$)/)
})

test('a custom inactivity timeout is validated and stored as entered', async ({ page }) => {
  await mockSettings(page)
  await page.goto(`${BASE_URL}/settings`)

  await page.locator('#settings-idleTimeout').selectOption('custom')
  const input = page.locator('#settings-idleTimeoutCustom')
  await expect(input).toBeVisible()
  // The free entry opens with the value in force.
  await expect(input).toHaveValue('5')

  for (const rejected of ['0', '1441', '12.5', '']) {
    await input.fill(rejected)
    await input.blur()
    await expect(page.getByText('Enter a whole number from 1 to 1440 minutes.')).toBeVisible()
    expect(await storedIdleTimeout(page)).toBeNull()
  }

  await input.fill('45')
  await input.blur()
  await expect(page.getByText('Enter a whole number from 1 to 1440 minutes.')).toHaveCount(0)
  await expect(page.locator('.app-toast', { hasText: 'Automatic logout after 45 minutes without input' })).toBeVisible()
  await expect(page.locator('#settings-idleTimeout')).toHaveValue('custom')
  expect(await storedIdleTimeout(page)).toBe('45')

  // The accepted value survives a reload as a custom entry.
  await page.reload()
  await expect(page.locator('#settings-idleTimeout')).toHaveValue('custom')
  await expect(input).toHaveValue('45')

  // Picking a preset replaces it.
  await page.locator('#settings-idleTimeout').selectOption('30')
  expect(await storedIdleTimeout(page)).toBe('30')
  await expect(page.locator('#settings-idleTimeoutCustom')).toHaveCount(0)
})

for (const stored of ['abc', '', '0', '-5', '1441', '12.5']) {
  test(`an invalid stored inactivity timeout (${JSON.stringify(stored)}) falls back to five minutes`, async ({ page }) => {
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [IDLE_TIMEOUT_KEY, stored])
    await mockSettings(page)
    await page.goto(`${BASE_URL}/settings`)
    await expect(page.locator('#settings-idleTimeout')).toHaveValue('5')
    // The rejected value is not repaired behind the user's back; the session
    // simply runs on the default until a valid choice is made.
    expect(await storedIdleTimeout(page)).toBe(stored)
  })
}

for (const [stored, shown, idleTime, staysLoggedIn] of [
  ['1440', '1440', '23:00', true],
  ['1', 'custom', '06:00', false]
]) {
  test(`a stored inactivity timeout of ${stored} minute(s) governs the running session`, async ({ page }) => {
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [IDLE_TIMEOUT_KEY, stored])
    await page.clock.install()
    await mockSettings(page)
    await page.goto(`${BASE_URL}/settings`)
    await expect(page.locator('#settings-idleTimeout')).toHaveValue(shown)

    await page.clock.fastForward(idleTime)
    expect(await sessionToken(page)).toBe(staysLoggedIn ? 'device-secret-token' : null)
    if (!staysLoggedIn) await expect(page).toHaveURL(/\/login\?redirect=/)
  })
}

test('a session that is already open in another tab follows the new inactivity timeout', async ({ page }) => {
  // The timeout belongs to the browser, not to one tab. This tab keeps the
  // default until the other tab changes it; it must follow without a reload.
  const other = await page.context().newPage()
  await other.addInitScript(() => {
    if (!localStorage.getItem('locale')) localStorage.setItem('locale', 'en')
    sessionStorage.setItem('hb-rf-eth-ng-pw', 'device-secret-token')
    sessionStorage.setItem('hb-rf-eth-ng-last-activity', String(Date.now()))
  })
  await other.route('**/sysinfo.json**', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ sysInfo: { currentVersion: '2.2.4-Beta.3' } })
  }))
  await mockSettings(other)
  await other.clock.install()
  await other.goto(`${BASE_URL}/`)
  await expect(other.locator('a[href="/settings"]').first()).toBeVisible()

  await mockSettings(page)
  await page.goto(`${BASE_URL}/settings`)
  await page.locator('#settings-idleTimeout').selectOption('120')

  // Six idle minutes end a five-minute session; this one now lasts two hours.
  await other.clock.fastForward('06:00')
  expect(await sessionToken(other)).toBe('device-secret-token')

  await other.locator('a[href="/settings"]').first().click()
  await expect(other.locator('#settings-idleTimeout')).toHaveValue('120')
})

for (const surface of ['page', 'modal']) {
  test(`${surface}: a new password longer than 32 characters is rejected before it is sent`, async ({ page }) => {
    // The firmware caps passwords at 32 characters; the client used to accept
    // more and let the device reject it with a misleading "too short" text.
    let posts = 0
    await page.route('**/api/change-password', route => {
      posts++
      return route.fulfill({
        status: 400, contentType: 'application/json',
        body: JSON.stringify({ success: false, error: 'invalid_new_password' })
      })
    })
    await page.route('**/settings.json**', route => route.fulfill({
      contentType: 'application/json', body: JSON.stringify({ settings })
    }))

    if (surface === 'modal') {
      await page.goto(`${BASE_URL}/settings`)
      await page.getByRole('button', { name: 'Change Password' }).click()
    } else {
      await page.goto(`${BASE_URL}/change-password`)
    }
    const scope = surface === 'modal' ? page.getByRole('dialog') : page.locator('.change-password-card')
    const tooLong = `A1${'a'.repeat(33)}`
    await scope.locator('input[autocomplete="current-password"]').fill('Correct123')
    const newPasswords = scope.locator('input[autocomplete="new-password"]')
    await newPasswords.nth(0).fill(tooLong)
    await newPasswords.nth(1).fill(tooLong)

    // The modal keeps its Save button disabled for an invalid form; the page
    // validates on submit.
    const submit = scope.getByRole('button', { name: 'Change Password', exact: true })
    if (surface === 'modal') await expect(submit).toBeDisabled()
    else await submit.click()

    await expect(scope.getByText('Use 8 to 32 characters with uppercase, lowercase, and a number.')).toBeVisible()
    expect(posts).toBe(0)
  })
}

test('the header restart names the link-down pause for a legacy flashPause=false', async ({ page }) => {
  // The firmware applies the 35-second link-down window on every restart; the
  // setting only survives in old devices and backups and cannot turn it off.
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ settings: { ...settings, flashPause: false } })
  }))
  await page.route('**/api/restart', route => route.fulfill({ body: '{"success":true}' }))

  await page.goto(`${BASE_URL}/about`)
  await page.locator('.restart-row').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Restart Sync is active')

  await dialog.getByRole('button', { name: 'Restart', exact: true }).click()
  const overlay = page.locator('.restart-countdown-overlay')
  await expect(overlay).toBeVisible()
  // 35 s link-down plus the restart itself; without the pause this reads 30.
  const counter = Number(await overlay.locator('.countdown-value').innerText())
  expect(counter).toBeGreaterThan(34)
})

// The overlay used to reload the page the moment its 65 s countdown ended.
// The firmware first stops the monitoring workers, then holds the link down
// for 35 s and boots, and some switches keep a port in listening/learning
// after the link flap — so the device can answer later than the countdown
// covers (issue #538). The browser then showed its "unreachable" page, which
// reads as "no reboot" although the device simply was not back yet. The
// overlay now asks the device and reloads once it answers.
//
// The clock is only jumped over the countdown itself. From the waiting phase
// on, time flows normally: runFor() would also fire the probe's own 4 s
// request timeout while a real request is still in flight.
async function startHeaderRestart(page, health) {
  await page.route('**/api/restart', route => route.fulfill({ body: '{"success":true}' }))
  await page.route('**/api/health**', health)
  await page.clock.install()
  await page.goto(`${BASE_URL}/about`)
  await page.locator('.restart-row').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Restart', exact: true }).click()
  await expect(page.locator('.restart-countdown-overlay')).toBeVisible()
  await page.evaluate(() => { window.__beforeRestart = true })
}

const health = (uptimeSeconds) => ({
  contentType: 'application/json',
  body: JSON.stringify({ hostname: 'hb-rf-eth', version: '2.4.7', uptimeSeconds })
})
const offline = route => route.abort('connectionrefused')
const stillOnOldPage = page => page.evaluate(() => window.__beforeRestart === true)

test('the restart overlay waits for a device that comes back late instead of reloading blindly', async ({ page }) => {
  let online = false
  let probes = 0
  await startHeaderRestart(page, route => {
    probes++
    return online ? route.fulfill(health(12)) : offline(route)
  })

  await page.clock.runFor('01:05')
  const overlay = page.locator('.restart-countdown-overlay')
  await expect(overlay).toContainText('Waiting for the device')
  await expect(overlay.locator('.countdown-value')).toHaveCount(0)

  // The device is asked every two seconds. Four unanswered probes later the
  // user still has the page they were on.
  await expect.poll(() => probes, { timeout: 15000 }).toBeGreaterThanOrEqual(4)
  expect(await stillOnOldPage(page)).toBe(true)

  online = true
  const reloaded = page.waitForEvent('load')
  await reloaded
  expect(await page.evaluate(() => window.__beforeRestart)).toBeUndefined()
})

test('the restart overlay does not mistake a device that has not restarted yet for the rebooted one', async ({ page }) => {
  // "finishing": the firmware is still stopping its workers, the old session
  // answers with a large uptime. A reload here would load the page right
  // into the link-down window that follows.
  let stage = 'finishing'
  let probes = 0
  let failures = 0
  await startHeaderRestart(page, route => {
    probes++
    if (stage === 'finishing') return route.fulfill(health(93741))
    if (stage === 'offline') {
      failures++
      return offline(route)
    }
    return route.fulfill(health(4))
  })

  await page.clock.runFor('01:05')
  await expect(page.locator('.restart-countdown-overlay')).toContainText('Waiting for the device')
  await expect.poll(() => probes).toBeGreaterThanOrEqual(3)
  expect(await stillOnOldPage(page)).toBe(true)

  stage = 'offline'
  await expect.poll(() => failures).toBeGreaterThanOrEqual(2)
  expect(await stillOnOldPage(page)).toBe(true)

  stage = 'back'
  const reloaded = page.waitForEvent('load')
  await reloaded
  expect(await page.evaluate(() => window.__beforeRestart)).toBeUndefined()
})

test('the restart overlay offers a manual reload when the device stays silent', async ({ page }) => {
  await startHeaderRestart(page, offline)

  // The countdown plus the whole five-minute wait.
  await page.clock.runFor('06:10')
  const overlay = page.locator('.restart-countdown-overlay')
  await expect(overlay).toContainText('is still not answering')
  expect(await stillOnOldPage(page)).toBe(true)

  const reloaded = page.waitForEvent('load')
  await overlay.getByRole('button', { name: 'Reload page' }).click()
  await reloaded
  expect(await page.evaluate(() => window.__beforeRestart)).toBeUndefined()
})

test('leaving with the mobile menu and restart dialog open releases the body scroll lock', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/settings.json**', route => route.fulfill({
    contentType: 'application/json', body: JSON.stringify({ settings })
  }))

  await page.goto(`${BASE_URL}/`)
  await page.locator('.mobile-menu-toggle').click()
  await page.locator('.mobile-restart').click()
  await expect(page.getByRole('dialog')).toBeVisible()

  // In-app navigation to the bare login layout unmounts the header while
  // both the menu and the dialog are open (the idle timeout does exactly this).
  await page.evaluate(() => {
    window.history.pushState({}, '', '/login')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page).toHaveURL(/\/login$/)
  await expect.poll(() => page.evaluate(() => document.body.style.position)).not.toBe('fixed')
})

test('leaving during the install request does not restart status polling', async ({ page }) => {
  let releaseInstall = () => {}
  const installGate = new Promise(resolve => { releaseInstall = resolve })
  let reads = 0
  await mockUpdateCenter(page, {
    onUpdateStatus: async () => { reads++ }
  })
  await page.route('**/updates/notes/*.md', route => route.fulfill({ body: '# Improvements\n- Fix' }))
  await page.route('**/api/update/install', async route => {
    await installGate
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ outcome: 'accepted' }) })
  })

  await page.goto(`${BASE_URL}/about`)
  await page.locator('a.nav-item[href^="/updates"]').click()
  await expect(page).toHaveURL(`${BASE_URL}/updates/firmware`)
  await page.getByRole('button', { name: 'Install now', exact: true }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Install now', exact: true }).click()

  // The request is still in flight and the dialog blocks the page: the only
  // way out is the browser's back button. Leave, then let the device answer.
  await page.goBack()
  await expect(page).toHaveURL(`${BASE_URL}/about`)
  await page.waitForTimeout(1500)
  const settledReads = reads
  releaseInstall()
  await page.waitForTimeout(2500)
  expect(reads).toBe(settledReads)
})

// WCAG contrast of an element's text against the first opaque background
// behind it; for a selector with several matches the lowest ratio is returned.
const contrastOf = (selectors) => `(() => {
  // Accepts rgb()/rgba() and the color(srgb ...) form browsers report for
  // derived colors such as color-mix().
  const parse = c => {
    const rgb = c.match(/^rgba?\\(([^)]+)\\)$/)
    if (rgb) {
      const p = rgb[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }
    }
    const srgb = c.match(/^color\\(srgb ([^)]+)\\)$/)
    if (srgb) {
      const p = srgb[1].trim().split(/[\\s/]+/).map(Number)
      return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 }
    }
    return null
  }
  const lum = c => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
  }
  const background = el => {
    const stack = []
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor)
      if (c && c.a > 0) { stack.push(c); if (c.a >= 0.99) break }
    }
    let base = { r: 255, g: 255, b: 255 }
    if (stack.length) base = stack.pop()
    for (const c of stack.reverse()) {
      base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) }
    }
    return base
  }
  return ${JSON.stringify(selectors)}.map(selector => {
    const elements = [...document.querySelectorAll(selector)]
    const ratios = elements.map(el => {
      const [hi, lo] = [lum(parse(getComputedStyle(el).color)), lum(background(el))].sort((a, b) => b - a)
      return (hi + 0.05) / (lo + 0.05)
    })
    return { selector, count: elements.length, ratio: ratios.length ? Math.min(...ratios) : null }
  })
})()`

test('the idle-only install switch keeps its label and help text apart', async ({ page }) => {
  // The shared .form-switch is a right-aligned row for the toggle alone. With
  // the label and the help text inside that row the label was squeezed between
  // both into a three-line column.
  const respond = data => route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
  await page.route('**/api/update/config**', respond({
    mode: 'notify', channel: 'stable', intervalHours: 24, windowStart: 3, windowLength: 2, idleOnly: true
  }))
  await page.route('**/api/update/status**', respond(idleUpdateStatus()))
  await page.goto(`${BASE_URL}/updates/firmware`)

  const toggle = page.getByRole('switch', { name: 'Install only with a quiet CCU session' })
  await expect(toggle).toBeVisible()
  const layout = () => toggle.evaluate(input => {
    const label = document.querySelector(`label[for="${input.id}"]`)
    const help = [...input.closest('[data-testid="auto-update-card"]').querySelectorAll('.form-text')]
      .find(el => el.textContent.includes('5 minutes'))
    const box = el => el.getBoundingClientRect()
    const centre = el => box(el).top + box(el).height / 2
    const lines = el => Math.round(box(el).height / (parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.5))
    return {
      labelLines: lines(label),
      helpBelowLabel: box(help).top >= box(label).bottom - 1,
      sameRow: Math.abs(centre(input) - centre(label)) < box(input).height
    }
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  expect(await layout()).toEqual({ labelLines: 1, helpBelowLabel: true, sameRow: true })

  // A phone keeps the label next to the switch and wraps it to two lines at most.
  await page.setViewportSize({ width: 375, height: 900 })
  const mobile = await layout()
  expect(mobile.labelLines).toBeLessThanOrEqual(2)
  expect(mobile.helpBelowLabel).toBe(true)
})

// Line breaks in the middle of a word: positions where the text continues on
// the next line although the character before the break is neither a space
// nor a hyphen (the soft hyphen U+00AD included).
async function midWordWraps(locator) {
  return locator.evaluate(el => {
    const allowed = ' ' + '-' + String.fromCharCode(173)
    const wraps = []
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange()
      let previous = null
      for (let i = 0; i < node.data.length; i++) {
        range.setStart(node, i); range.setEnd(node, i + 1)
        // Chrome reports the hyphen glyph of a soft-hyphen break together with
        // the first character of the next line: the lowest glyph rect is the
        // character's own.
        const glyph = [...range.getClientRects()].filter(rect => rect.width > 0).pop()
        if (!glyph) continue
        const { top, left } = glyph
        if (previous && top > previous.top && left < previous.left && !allowed.includes(node.data[i - 1])) {
          wraps.push(`${node.data.slice(i - 8, i)}|${node.data.slice(i, i + 6)}`)
        }
        previous = { top, left }
      }
    }
    return wraps
  })
}

test('the German summary-card labels wrap only at word boundaries', async ({ page }) => {
  // Next to the sidebar the cards are narrow and "Speicherauslastung" did not
  // fit its column: the anywhere-wrap left a single orphaned letter.
  await page.addInitScript(() => localStorage.setItem('locale', 'de'))
  await page.goto(`${BASE_URL}/`)
  await page.evaluate(() => document.fonts.ready)

  for (const width of [1440, 1100]) {
    await page.setViewportSize({ width, height: 900 })
    const labels = page.locator('.metric-label')
    await expect(labels).toHaveCount(4)
    for (let index = 0; index < 4; index++) {
      expect(await midWordWraps(labels.nth(index)), `${width}px, label ${index}`).toEqual([])
    }
  }
})

test('the event journal description keeps room for its words on a phone', async ({ page }) => {
  // The refresh button shared the header row with the description and left it
  // a 120px column, too narrow for "Absturzereignisse".
  await page.addInitScript(() => localStorage.setItem('locale', 'de'))
  await page.setViewportSize({ width: 375, height: 760 })
  await page.goto(`${BASE_URL}/diagnostics`)

  const description = page.locator('.stat-card', { hasText: 'Letzte Ereignisse' }).locator('.header-text p')
  await expect(description).toContainText('Absturzereignisse')
  // The wrap positions are only final once the web font is in.
  await page.evaluate(() => document.fonts.ready)
  expect(await midWordWraps(description)).toEqual([])
})

test('the header update chip stays readable on its accent fill', async ({ page }) => {
  // The generic New Design link colour overrode the chip's white label, so the
  // text took the accent colour on the accent fill (1:1 in light mode).
  const respond = data => route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
  await page.route('**/api/**', respond({}))
  await page.route('**/api/update/status**', respond(idleUpdateStatus({
    state: 'installing', install: { state: 'installing', target: 'firmware', progress: 40 }
  })))

  for (const scheme of ['light', 'dark']) {
    await page.addInitScript(value => { localStorage.setItem('theme', value); localStorage.setItem('primaryColor', '#2F8B57') }, scheme)
    await page.goto(`${BASE_URL}/updates/firmware`)
    const chip = page.locator('.ota-chip')
    await expect(chip).toContainText('OTA')
    // White on the accent is the pair the primary buttons use as well.
    const [result] = await page.evaluate(contrastOf(['.ota-chip']))
    expect(result.count, scheme).toBe(1)
    expect(result.ratio, scheme).toBeGreaterThanOrEqual(3)
  }
})

test('dark mode keeps accent-coloured text readable', async ({ page }) => {
  // The accent tokens are tuned for fills and light surfaces. Used as text on
  // the dark panels they fell to 1.5:1 for section chips and active tabs.
  await page.addInitScript(() => { localStorage.setItem('theme', 'dark'); localStorage.setItem('primaryColor', '#2F8B57') })
  const respond = data => route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
  await page.route('**/api/**', respond({}))
  await page.route('**/settings.json**', respond({ settings }))
  await page.route('**/api/update/config**', respond({ mode: 'notify', channel: 'stable' }))
  await page.route('**/api/monitoring', respond({
    checkmk: { enabled: true, port: 6556, allowedHosts: '' }, mqtt: { enabled: false }
  }))

  const readable = async (route, selectors) => {
    await page.goto(`${BASE_URL}${route}`)
    await page.waitForTimeout(1200)
    return (await page.evaluate(contrastOf(selectors)))
      .filter(result => result.count === 0 || result.ratio < 4.5)
      .map(result => `${route} ${result.selector}: ${result.count} matches, ${result.ratio && result.ratio.toFixed(2)}:1`)
  }

  // Third element: settings the route needs to render the state in question.
  const cases = [
    ['/', ['.hero-eyebrow', '.metric-value']],
    ['/login', ['.forgot-link']],
    ['/settings', ['.hero-eyebrow', '.segment-btn.active']],
    ['/settings?tab=time', ['.source-card.active .source-label']],
    ['/settings?tab=network', ['.mode-btn.active'], { ...settings, enableIPv6: true }],
    ['/settings?tab=design', ['.scheme-option.active']],
    ['/updates/firmware', ['.kicker', '.segment-btn.active']],
    ['/monitoring', ['.diag-test-btn']],
    ['/diagnostics', ['.kicker', '.btn-outline-secondary']],
    ['/settings?tab=backup', ['.action-tile.system-action[href="/recovery"] h4']]
  ]
  const failures = []
  for (const [route, selectors, override] of cases) {
    if (override) await page.route('**/settings.json**', respond({ settings: override }))
    failures.push(...await readable(route, selectors))
  }

  // States that only appear while an update runs or a password reset is open.
  await page.route('**/api/update/status**', respond(idleUpdateStatus({
    state: 'installing', install: { state: 'downloading', target: 'firmware', progress: 40 }
  })))
  failures.push(...await readable('/updates/firmware', ['.install-steps .current', '.install-steps .current .step-marker']))
  await page.route('**/api/password-reset/start', respond({ success: true, expiresIn: 90 }))
  await page.goto(`${BASE_URL}/login`)
  await page.locator('.forgot-link').click()
  await expect(page.locator('.reset-countdown')).toBeVisible()
  failures.push(...(await page.evaluate(contrastOf(['.reset-countdown'])))
    .filter(result => result.ratio < 4.5)
    .map(result => `/login .reset-countdown: ${result.ratio.toFixed(2)}:1`))

  expect(failures).toEqual([])
})

// Text in dark mode below its WCAG threshold: 4.5:1, or 3:1 for large text.
// Disabled controls are exempt; opacity on the way up is folded into the
// foreground colour.
const lowContrastText = () => {
  const parse = colour => {
    const rgb = colour.match(/^rgba?\(([^)]+)\)$/)
    if (rgb) {
      const p = rgb[1].split(/[ ,/]+/).filter(Boolean).map(Number)
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }
    }
    const srgb = colour.match(/^color\(srgb ([^)]+)\)$/)
    if (srgb) {
      const p = srgb[1].trim().split(/[\s/]+/).map(Number)
      return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 }
    }
    return null
  }
  const luminance = c => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b)
  }
  const background = el => {
    const stack = []
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor)
      if (c && c.a > 0) { stack.push(c); if (c.a >= 0.99) break }
    }
    let base = { r: 255, g: 255, b: 255 }
    if (stack.length) base = stack.pop()
    for (const c of stack.reverse()) {
      base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) }
    }
    return base
  }
  // Behind an open dialog only the dialog itself is readable; decorative
  // glyphs such as a "•" separator carry no content.
  const dialog = document.querySelector('.modal-backdrop') ? document.querySelector('.modal.show') : null
  const rows = []
  for (const el of document.body.querySelectorAll('*')) {
    if (el.closest('script, style, svg, option, :disabled, .disabled, [aria-disabled="true"]')) continue
    if (dialog && !dialog.contains(el)) continue
    const own = [...el.childNodes].filter(node => node.nodeType === 3 && node.textContent.trim()).map(node => node.textContent.trim()).join(' ')
    if (!own || !/[\p{L}\p{N}]/u.test(own)) continue
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) continue
    // Only opacity above the nearest opaque surface counts: a card fading in
    // (dashboard-arrive) takes its text with it, so the contrast inside stays.
    let opacity = 1
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      const layer = getComputedStyle(node)
      const paint = parse(layer.backgroundColor)
      if (node !== el && paint && paint.a >= 0.99) break
      opacity *= Number(layer.opacity)
    }
    if (opacity === 0) continue
    const size = parseFloat(style.fontSize)
    const large = size >= 24 || (Number(style.fontWeight) >= 700 && size >= 18.66)
    const fg = parse(style.color), bg = background(el)
    if (!fg) continue
    const alpha = fg.a * opacity
    const effective = { r: fg.r * alpha + bg.r * (1 - alpha), g: fg.g * alpha + bg.g * (1 - alpha), b: fg.b * alpha + bg.b * (1 - alpha) }
    const [hi, lo] = [luminance(effective), luminance(bg)].sort((a, b) => b - a)
    const ratio = (hi + 0.05) / (lo + 0.05)
    if (ratio < (large ? 3 : 4.5)) {
      const name = typeof el.className === 'string' && el.className ? el.className.split(' ').slice(0, 2).join('.') : el.tagName
      rows.push(`${ratio.toFixed(2)}:1 ${name} "${own.slice(0, 30)}" ${style.color}`)
    }
  }
  return [...new Set(rows)]
}

test('dark mode keeps every text readable', async ({ page }) => {
  // Status colours, brand labels in the sponsor dialog and white labels on
  // accent fills were tuned for light surfaces.
  await page.addInitScript(() => { localStorage.setItem('theme', 'dark'); localStorage.setItem('primaryColor', '#2F8B57') })
  const respond = data => route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) })
  await page.route('**/api/**', respond({}))
  await page.route('**/settings.json**', respond({ settings }))
  await page.route('**/api/update/config**', respond({ mode: 'notify', channel: 'stable' }))
  await page.route('**/api/monitoring', respond({
    checkmk: { enabled: true, port: 6556, allowedHosts: '' },
    mqtt: { enabled: true, tlsEnable: true, tlsSkipVerify: false, haDiscoveryEnabled: true, commandEnabled: true },
    prometheus: { enabled: true, port: 9100 },
    syslog: { enabled: true, server: '' },
    notify: { enabled: true, channels: 3, eventMask: 0xfff, eventMaskSupported: 0xfff }
  }))
  await page.route('**/api/loglevel**', respond({ tags: [{ tag: 'main', level: 'INFO' }] }))
  await page.route('**/api/update/status**', respond(idleUpdateStatus({
    state: 'installing', install: { state: 'downloading', target: 'firmware', progress: 40 }
  })))
  await page.route('**/api/password-reset/start', respond({ success: true, expiresIn: 90 }))

  const failures = []
  const check = async label => failures.push(...(await page.evaluate(lowContrastText)).map(line => `${label} ${line}`))
  const routes = [
    '/', '/about', '/system-overview', '/diagnostics', '/updates/firmware', '/updates/webui', '/systemlog',
    '/monitoring', '/settings', '/settings?tab=time', '/settings?tab=design', '/settings?tab=backup',
    '/theme', '/change-password'
  ]
  for (const route of routes) {
    await page.goto(`${BASE_URL}${route}`)
    await page.waitForTimeout(1000)
    await check(route)
  }
  // Static addresses, IPv6 and a password reset add their own text.
  await page.route('**/settings.json**', respond({ settings: { ...settings, useDHCP: false, enableIPv6: true } }))
  await page.goto(`${BASE_URL}/settings?tab=network`)
  await page.waitForTimeout(1000)
  await check('/settings?tab=network')
  await page.goto(`${BASE_URL}/login`)
  await page.locator('.forgot-link').click()
  await expect(page.locator('.reset-countdown')).toBeVisible()
  await check('/login')
  // A finished and a failed installation colour the OTA chip themselves.
  for (const state of ['success', 'error']) {
    await page.route('**/api/update/status**', respond(idleUpdateStatus({ state: 'installing', install: { state, target: 'firmware' } })))
    await page.goto(`${BASE_URL}/`)
    await expect(page.locator('.ota-chip')).toHaveAttribute('data-state', state)
    await check(`OTA chip "${state}"`)
  }
  // Toasts used to keep their light surface in dark mode.
  await page.evaluate(() => {
    document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('ui')
      .pushToast({ type: 'success', title: 'Saved', message: 'Settings written to the device' })
  })
  await expect(page.locator('.app-toast')).toBeVisible()
  await check('toast')
  await page.getByRole('button', { name: 'Sponsor' }).last().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await check('sponsor dialog')

  expect(failures).toEqual([])
})

test('white text on accent fills stays readable in light mode', async ({ page }) => {
  // The default orange alone reaches 3.04:1 with white; the fill token is
  // darkened just far enough, in both modes.
  await page.route('**/api/**', route => route.fulfill({ contentType: 'application/json', body: '{}' }))
  await page.goto(`${BASE_URL}/change-password`)
  await page.waitForTimeout(1000)
  const ratios = await page.evaluate(contrastOf(['.btn-primary']))
  expect(ratios.filter(result => result.ratio < 4.5)).toEqual([])
})
