import { defineStore } from 'pinia'
import axios from 'axios'
import { safeLocal, safeSession } from './composables/useSafeStorage'
import { accentFillColor } from './composables/contrastFill'

// Inactivity timeout of the WebUI session, in minutes (issue #541). It is a
// browser-local preference on purpose: it only governs this client's automatic
// logout and never touches the device, the CCU connection or the radio link.
export const IDLE_TIMEOUT_MINUTES_DEFAULT = 5
export const IDLE_TIMEOUT_MINUTES_MIN = 1
export const IDLE_TIMEOUT_MINUTES_MAX = 24 * 60
export const IDLE_TIMEOUT_STORAGE_KEY = 'idleTimeoutMinutes'

export const isValidIdleTimeoutMinutes = (value) =>
  Number.isInteger(value) && value >= IDLE_TIMEOUT_MINUTES_MIN && value <= IDLE_TIMEOUT_MINUTES_MAX

const getStoredIdleTimeoutMinutes = () => {
  // Anything invalid (missing, corrupted, out of range) falls back to the
  // default, so a bad stored value can neither disable the logout nor cut it
  // below one minute.
  const stored = Number(safeLocal.get(IDLE_TIMEOUT_STORAGE_KEY))
  return isValidIdleTimeoutMinutes(stored) ? stored : IDLE_TIMEOUT_MINUTES_DEFAULT
}
const idleTimeoutMs = (minutes) => minutes * 60 * 1000

// The restart sync mirrors the firmware's fixed Ethernet link-down window
// (system_reset.cpp holds the PHY in reset for 7 x 5 s = 35 s so the CCU
// watchdog with its 30 s timeout sees the disconnect). Every countdown and
// every hint text must name this one value — 40/120 s drift is how the
// overlay ended up contradicting the device before.
export const FLASH_PAUSE_SECONDS = 35
// Once the countdown is over the overlay asks the device instead of reloading
// blindly. The firmware stops its monitoring workers before the link-down
// window (seconds to roughly 90 s) and some switches keep a port in
// listening/learning after the flap, so the device can answer well past the
// countdown - reloading then left the user on the browser's "unreachable"
// page, which reads as "no reboot" (issue #538).
export const RESTART_WAIT_HINT_AFTER_S = 60
export const RESTART_WAIT_MAX_S = 5 * 60
const RESTART_PROBE_INTERVAL_S = 2
const RESTART_PROBE_TIMEOUT_MS = 4000
// A rebooted device answers /api/health with a small uptime. The old session
// answers too while it is still stopping its workers, but with an uptime of at
// least the countdown; reloading then would load the page straight into the
// link-down window that follows.
const RESTART_FRESH_UPTIME_S = 60
const restartTargetIsSameOrigin = (url) => {
  try {
    return new URL(url, window.location.href).origin === window.location.origin
  } catch {
    return false
  }
}
const getStoredLastActivity = () => {
  const stored = Number(safeSession.get("hb-rf-eth-ng-last-activity"))
  return Number.isFinite(stored) && stored > 0 ? stored : Date.now()
}

const DEFAULT_PRIMARY_COLOR = '#f26a3d'
const isHexColor = (value) => /^#[0-9a-f]{6}$/i.test(value || '')
const shiftColor = (hex, amount) => {
  const value = parseInt(hex.slice(1), 16)
  const clamp = (part) => Math.max(0, Math.min(255, part + amount))
  const red = clamp((value >> 16) & 0xff)
  const green = clamp((value >> 8) & 0xff)
  const blue = clamp(value & 0xff)
  return `#${[red, green, blue].map((part) => part.toString(16).padStart(2, '0')).join('')}`
}
const rgbaColor = (hex, alpha) => {
  const value = parseInt(hex.slice(1), 16)
  return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${alpha})`
}

export const useThemeStore = defineStore('theme', {
  state: () => ({
    theme: safeLocal.get('theme') || 'system',
    primaryColor: isHexColor(safeLocal.get('primaryColor'))
      ? safeLocal.get('primaryColor')
      : DEFAULT_PRIMARY_COLOR,
    loadedFromDevice: false
  }),
  actions: {
    apply() {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches
      const resolved = this.theme === 'system'
        ? (prefersDark ? 'dark' : 'light')
        : this.theme
      document.documentElement.setAttribute('data-bs-theme', resolved)

      const color = isHexColor(this.primaryColor) ? this.primaryColor : DEFAULT_PRIMARY_COLOR
      const root = document.documentElement.style
      root.setProperty('--color-primary', color)
      root.setProperty('--color-primary-fill', accentFillColor(color))
      root.setProperty('--color-primary-hover', shiftColor(color, -20))
      root.setProperty('--color-primary-strong', shiftColor(color, -42))
      root.setProperty('--color-primary-dark', shiftColor(color, -42))
      root.setProperty('--color-primary-soft', rgbaColor(color, resolved === 'dark' ? 0.16 : 0.12))
      root.setProperty('--color-primary-light', rgbaColor(color, resolved === 'dark' ? 0.16 : 0.12))
    },
    persist() {
      axios.post('/api/theme', {
        colorScheme: this.theme,
        primaryColor: this.primaryColor
      }, { timeout: 5000, silent: true }).catch(() => {})
    },
    setTheme(newTheme, persist = true) {
      if (!['system', 'light', 'dark'].includes(newTheme)) return
      this.theme = newTheme
      safeLocal.set('theme', newTheme)
      this.apply()
      if (persist) this.persist()
    },
    setPrimaryColor(newColor, persist = true) {
      if (!isHexColor(newColor)) return
      this.primaryColor = newColor.toLowerCase()
      safeLocal.set('primaryColor', this.primaryColor)
      this.apply()
      if (persist) this.persist()
    },
    toggleTheme() {
      const currentlyDark = document.documentElement.getAttribute('data-bs-theme') === 'dark'
      this.setTheme(currentlyDark ? 'light' : 'dark')
    },
    resetForFactoryReset() {
      this.theme = 'system'
      this.primaryColor = DEFAULT_PRIMARY_COLOR
      this.loadedFromDevice = false
      safeLocal.remove('theme')
      safeLocal.remove('primaryColor')
      this.apply()
    },
    init() {
      this.apply()
      window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
        if (this.theme === 'system') this.apply()
      })
      axios.get('/api/theme', { timeout: 5000, silent: true })
        .then((response) => {
          const scheme = response.data?.colorScheme
          const color = response.data?.primaryColor
          if (['system', 'light', 'dark'].includes(scheme)) this.theme = scheme
          if (isHexColor(color)) this.primaryColor = color.toLowerCase()
          safeLocal.set('theme', this.theme)
          safeLocal.set('primaryColor', this.primaryColor)
          this.loadedFromDevice = true
          this.apply()
        })
        .catch(() => {})
    }
  }
})

export const useUiStore = defineStore('ui', {
  state: () => ({
    toasts: [],
    nextToastId: 1
  }),
  actions: {
    pushToast(payload) {
      const toast = {
        id: this.nextToastId++,
        type: payload.type || 'info',
        title: payload.title || '',
        message: payload.message || '',
        duration: payload.duration ?? 3000
      }

      this.toasts.push(toast)

      if (toast.duration > 0) {
        window.setTimeout(() => {
          this.removeToast(toast.id)
        }, toast.duration)
      }

      return toast.id
    },
    removeToast(id) {
      this.toasts = this.toasts.filter((toast) => toast.id !== id)
    }
  }
})

export const useRestartUiStore = defineStore('restartUi', {
  state: () => ({
    visible: false,
    countdown: 30,
    phase: 'restart',
    phaseIndex: 1,
    phaseTotal: 1,
    phaseDuration: 30,
    timer: null,
    waitTimer: null,
    waitedSeconds: 0,
    sawOffline: false,
    gaveUp: false,
    probing: false,
    reloadUrl: null
  }),
  actions: {
    setPhase(phase, seconds, index, total) {
      this.phase = phase
      this.countdown = seconds
      this.phaseDuration = seconds
      this.phaseIndex = index
      this.phaseTotal = total
    },
    clearTimers() {
      if (this.timer) {
        clearInterval(this.timer)
        this.timer = null
      }
      if (this.waitTimer) {
        clearInterval(this.waitTimer)
        this.waitTimer = null
      }
    },
    reload() {
      const url = this.reloadUrl
      this.stop()
      if (url) {
        window.location.assign(url)
      } else {
        window.location.reload()
      }
    },
    start(options = {}) {
      const includeFlashPause = !!options.includeFlashPause
      const restartSeconds = options.restartSeconds || 30
      const syncSeconds = options.syncSeconds || FLASH_PAUSE_SECONDS
      this.reloadUrl = options.reloadUrl || null

      this.clearTimers()
      this.waitedSeconds = 0
      this.sawOffline = false
      this.gaveUp = false
      this.probing = false

      this.visible = true
      if (includeFlashPause) {
        this.setPhase('sync', syncSeconds, 1, 2)
      } else {
        this.setPhase('restart', restartSeconds, 1, 1)
      }

      this.timer = setInterval(() => {
        this.countdown -= 1
        if (this.countdown <= 0) {
          if (this.phase === 'sync') {
            this.setPhase('restart', restartSeconds, 2, 2)
          } else {
            clearInterval(this.timer)
            this.timer = null
            this.beginWaiting()
          }
        }
      }, 1000)
    },
    // The countdown is an estimate; only the device knows when it is back.
    beginWaiting() {
      // A restart that moves the gateway to another address (a static IP
      // changed in the settings or in a restored backup) cannot be probed
      // here: this origin stays silent for good. Leave when the countdown
      // ends, as the overlay always did.
      if (this.reloadUrl && !restartTargetIsSameOrigin(this.reloadUrl)) {
        this.reload()
        return
      }
      this.phase = 'waiting'
      this.countdown = 0
      this.waitedSeconds = 0
      this.probe()
      this.waitTimer = setInterval(() => {
        this.waitedSeconds += 1
        if (this.waitedSeconds >= RESTART_WAIT_MAX_S) {
          clearInterval(this.waitTimer)
          this.waitTimer = null
          this.gaveUp = true
          return
        }
        if (this.waitedSeconds % RESTART_PROBE_INTERVAL_S === 0) this.probe()
      }, 1000)
    },
    async probe() {
      if (this.probing || this.gaveUp || !this.visible) return
      this.probing = true
      try {
        // /api/health needs no session and is sent with "no-store". Any HTTP
        // answer proves the server is up (firmware without the route answers
        // 404); only a refused connection or a timeout means "still away".
        let fresh = true
        try {
          const response = await axios.get('/api/health', { timeout: RESTART_PROBE_TIMEOUT_MS, silent: true })
          const uptime = Number(response.data?.uptimeSeconds)
          fresh = !Number.isFinite(uptime) || uptime <= RESTART_FRESH_UPTIME_S
        } catch (error) {
          if (!error.response) {
            this.sawOffline = true
            return
          }
        }
        if (this.visible && (this.sawOffline || fresh)) this.reload()
      } finally {
        this.probing = false
      }
    },
    stop() {
      this.clearTimers()
      this.visible = false
      this.reloadUrl = null
      this.probing = false
    }
  }
})

export const useExperimentalStore = defineStore('experimental', {
  state: () => ({
    testDesignEnabled: true,
    // Client-side visibility flag for experimental features (Korrekturauftrag
    // §7). Persisted per-browser in localStorage (NOT on the device, because
    // that would require a firmware-side field). Default false: experimental
    // entries are hidden until the user opts in via Settings → Allgemein.
    // Toggling only hides the UI — any stored experimental values remain.
    showExperimental: safeLocal.get('showExperimental') === '1'
  }),
  actions: {
    applyDesignClass() { document.body.classList.add('newdesign-active') },
    setTestDesignEnabled() { this.testDesignEnabled = true; this.applyDesignClass() },
    syncFromServer() { this.testDesignEnabled = true; this.applyDesignClass() },
    init() { this.applyDesignClass() },
    setShowExperimental(value) {
      this.showExperimental = !!value
      safeLocal.set('showExperimental', this.showExperimental ? '1' : '0')
    },
    resetForFactoryReset() {
      this.showExperimental = false
      safeLocal.remove('showExperimental')
    }
  }
})

export const useLoginStore = defineStore('login', {
  state: () => {
    const token = safeSession.get("hb-rf-eth-ng-pw") || ""
    const idleTimeoutMinutes = getStoredIdleTimeoutMinutes()
    const lastActivity = getStoredLastActivity()
    const sessionExpired = token && Date.now() - lastActivity > idleTimeoutMs(idleTimeoutMinutes)

    if (sessionExpired) {
      safeSession.remove("hb-rf-eth-ng-pw")
      safeSession.remove("hb-rf-eth-ng-last-activity")
    }

    return {
      isLoggedIn: !!token && !sessionExpired,
      token: sessionExpired ? "" : token,
      idleTimeoutMinutes,
      passwordChanged: true, // Default to true to avoid blocking if unknown
      lastActivity: sessionExpired ? Date.now() : lastActivity,
      // Why the last login attempt failed: '' (none), 'invalid' or 'locked'
      // (the device's login rate limit answered 429).
      lastLoginError: ''
    }
  },
  actions: {
    login(token) {
      // Persist FIRST. In iOS Safari private-browsing mode setItem throws
      // QuotaExceededError; if that propagates out of an already-accepted
      // server login the user is bounced back to the login screen despite
      // correct credentials. Set in-memory state regardless of persistence
      // success so the session stays valid for the lifetime of the tab.
      safeSession.set("hb-rf-eth-ng-pw", token)
      this.token = token
      this.isLoggedIn = true
      this.updateActivity()
    },
    logout() {
      this.isLoggedIn = false
      safeSession.remove("hb-rf-eth-ng-pw")
      safeSession.remove("hb-rf-eth-ng-last-activity")
      this.token = ""
    },
    setPasswordChanged(status) {
      this.passwordChanged = status
    },
    updateActivity() {
      if (this.isLoggedIn) {
        this.lastActivity = Date.now()
        safeSession.set("hb-rf-eth-ng-last-activity", this.lastActivity)
      }
    },
    // Applies and stores a new inactivity timeout. A value outside
    // 1..1440 minutes is rejected without touching the running session.
    setIdleTimeoutMinutes(minutes) {
      if (!isValidIdleTimeoutMinutes(minutes)) return false
      this.idleTimeoutMinutes = minutes
      safeLocal.set(IDLE_TIMEOUT_STORAGE_KEY, String(minutes))
      return true
    },
    // Re-reads the stored value: another tab of this browser changed it
    // (storage event) or a factory reset cleared the browser storage.
    syncIdleTimeout() {
      this.idleTimeoutMinutes = getStoredIdleTimeoutMinutes()
    },
    checkActivity() {
      if (this.isLoggedIn) {
        const now = Date.now()
        if (now - this.lastActivity > idleTimeoutMs(this.idleTimeoutMinutes)) {
          this.logout()
          return true
        }
      }
      return false
    },
    async tryLogin(username, password) {
      let serverAccepted = false
      let token = null
      let passwordChanged = true
      try {
        const response = await axios.post("/login.json", { username, password }, { timeout: 8000 })
        if (response.data?.isAuthenticated && response.data?.token) {
          serverAccepted = true
          token = response.data.token
          passwordChanged = response.data.passwordChanged !== false
        }
      } catch (error) {
        const status = error.response?.status || error.message
        console.error('Login failed:', status)
        // 429 is the device's login rate limit, not a wrong password: let the
        // page name it instead of reporting a failed attempt.
        this.lastLoginError = error.response?.status === 429 ? 'locked' : 'invalid'
        // Don't throw - let caller handle the error via response
        return false
      }

      if (serverAccepted) {
        // login() never throws now (storage writes are guarded), but keep the
        // outer guard so any future regression can't turn an accepted login
        // into a reported failure.
        try {
          this.login(token)
          this.setPasswordChanged(passwordChanged)
          this.lastLoginError = ''
        } catch (e) {
          console.error('login() state update failed:', e)
        }
        return true
      }
      return false
    }
  }
})

export const useSysInfoStore = defineStore('sysInfo', {
  state: () => ({
    serial: "",
    hostname: "",
    currentVersion: "",
    rawUartRemoteAddress: "",
    memoryUsage: 0.0,
    cpuUsage: 0.0,
    supplyVoltage: null,
    temperature: null,
    uptimeSeconds: 0,
    boardRevision: "",
    boardSenseVoltage: 0,
    resetReason: "",
    ethernetConnected: false,
    ethernetSpeed: 0,
    ethernetDuplex: "",
    localIP: "",
    netmask: "",
    gateway: "",
    dns1: "",
    dns2: "",
    ipv6Addresses: [],
    radioModuleType: "",
    radioModuleSerial: "",
    radioModuleFirmwareVersion: "",
    radioModuleBidCosRadioMAC: "",
    radioModuleHmIPRadioMAC: "",
    radioModuleSGTIN: ""
  }),
  actions: {
    async update() {
      try {
        // silent: polled periodically - failures must not flood the UI with
        // connection-error toasts while the device reboots or is offline.
        const response = await axios.get(`/sysinfo.json?t=${Date.now()}`, { timeout: 5000, silent: true })
        if (response.data?.sysInfo) {
          Object.assign(this.$state, response.data.sysInfo)
        } else {
          throw new Error('Invalid response format: missing sysInfo')
        }
      } catch (error) {
        console.error('Failed to load system info:', error.response?.status || error.message)
        throw error
      }
    }
  }
})

export const useSettingsStore = defineStore('settings', {
  state: () => ({
    hostname: "",
    adminUsername: "admin",
    systemLogEnabled: false,
    flashPause: false,
    // NOTE: testDesignEnabled is intentionally NOT in this store. It lives in
    // useExperimentalStore (single source of truth) and is persisted device-
    // wide via that store's setTestDesignEnabled(). Keeping it out of here
    // prevents the "toggle springs back" bug where a settings reload pushed
    // the server value back into the experimental store on every watcher fire.
    useDHCP: true,
    localIP: "",
    netmask: "",
    gateway: "",
    dns1: "",
    dns2: "",
    ccuIP: "",
    // IPv6 settings
    enableIPv6: false,
    ipv6Mode: "auto",
    ipv6Address: "",
    ipv6PrefixLength: 64,
    ipv6Gateway: "",
    ipv6Dns1: "",
    ipv6Dns2: "",
    timesource: 0,
    dcfOffset: 0,
    gpsBaudrate: 9600,
    ntpServer: "",
    // POSIX TZ string; "UTC0" preserves the historic device behaviour.
    timezone: "UTC0",
    ledBrightness: 100,
    ledPrograms: {
      idle: 1,
      ccu_disconnected: 5,
      ccu_connected: 6,
      update_available: 4,
      error: 10,
      booting: 4,
      update_in_progress: 5
    },
    // Tracks whether the device settings have been fetched at least once. Shell
    // components only need an initialized snapshot; settings.vue may still call
    // load() explicitly when the user opens the settings page.
    hasLoaded: false,
    // Internal: in-flight load() promise to dedupe concurrent callers.
    _loadInFlight: null,
  }),
  actions: {
    async ensureLoaded() {
      if (this.hasLoaded) return
      return this.load()
    },
    // The in-flight promise deduplicates concurrent callers. Once a request has
    // completed, shell components use ensureLoaded() so a delayed header mount
    // cannot overwrite edits already being made on the settings page.
    async load() {
      if (this._loadInFlight) return this._loadInFlight
      this._loadInFlight = (async () => {
        try {
          const response = await axios.get(`/settings.json?t=${Date.now()}`, { timeout: 5000 })
          if (response.data?.settings) {
            const incoming = { ...response.data.settings }
            // The test-design toggle is owned by useExperimentalStore. Pull it
            // out of the incoming settings payload and forward it there as a
            // ONE-TIME server→client sync (never push it back later). Then drop
            // it so it cannot leak into this store's state.
            const serverTestDesign = incoming.testDesignEnabled
            delete incoming.testDesignEnabled
            Object.assign(this.$state, incoming)
            this.hasLoaded = true
            if (serverTestDesign !== undefined) {
              useExperimentalStore().syncFromServer(!!serverTestDesign)
            }
          } else {
            throw new Error('Invalid response format: missing settings')
          }
        } catch (error) {
          console.error('Failed to load settings:', error.response?.status || error.message)
          throw error
        }
      })()
      try {
        return await this._loadInFlight
      } finally {
        this._loadInFlight = null
      }
    },
    async save(settings) {
      try {
        const response = await axios.post("/settings.json", settings, { timeout: 10000 })
        if (response.data?.success !== false) {
          // testDesignEnabled is not part of this store — drop it before
          // assigning so it cannot sneak into state. The experimental store
          // persists the toggle on its own (immediate POST on flip).
          const safe = { ...settings }
          delete safe.testDesignEnabled
          Object.assign(this.$state, safe)
        } else {
          throw new Error('Server rejected settings save')
        }
      } catch (error) {
        console.error('Failed to save settings:', error.response?.status || error.message)
        throw error
      }
    }
  }
})

export const useFirmwareUpdateStore = defineStore('firmwareUpdate', {
  state: () => ({
    progress: 0,
  }),
  actions: {
    async update(file, options = {}) {
      try {
        this.progress = 0

        const headers = {
          'Content-Type': 'application/octet-stream'
        }

        const externalProgressCb = options.onUploadProgress

        await axios.post("/ota_update", file, {
          headers,
          // Flash-write throttling makes a ~1.5 MB upload take well over the
          // global 10 s default timeout - allow up to 10 minutes. (Must be a
          // non-zero value: the request interceptor replaces falsy timeouts
          // with the 10 s default.)
          timeout: 600000,
          onUploadProgress: event => {
            if (event.lengthComputable) {
              this.progress = Math.ceil((event.loaded || event.position) / event.total * 100)
            }
            if (externalProgressCb) {
              externalProgressCb(event)
            }
          }
        })

        this.progress = 0
      } catch (error) {
        console.error('Firmware update failed:', error.response?.status || error.message)
        this.progress = 0
        throw error
      }
    }
  }
})

export const useMonitoringStore = defineStore('monitoring', {
  state: () => ({
    checkmk: {
      enabled: false,
      port: 6556,
      allowedHosts: '*'
    },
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
      tlsCaCerts: '',
      tlsCertfile: '',
      tlsKeyfile: '',
      tlsCaCertsSet: false,
      tlsCertfileSet: false,
      tlsKeyfileSet: false,
      // Phase A: command-topic security
      commandEnabled: true,
      commandToken: '',
      commandTokenSet: false
    },
    prometheus: {
      enabled: false,
      port: 9100,
      allowedHosts: '*'
    },
    syslog: {
      enabled: false,
      server: '',
      port: 514,
      transport: 0,
      minSeverity: 6,
      hostname: ''
    },
    notify: {
      enabled: false,
      channels: 0,
      webhookUrl: '',
      webhookSecret: '',
      webhookSecretSet: false,
      telegramToken: '',
      telegramTokenSet: false,
      telegramChatId: '',
      smtpServer: '',
      smtpPort: 587,
      smtpTls: 1,
      smtpUser: '',
      smtpPassword: '',
      smtpPasswordSet: false,
      smtpFrom: '',
      smtpTo: '',
      cooldownSeconds: 300,
      // Bitmask of NOTIFY_EVENT_* (see include/monitoring.h). Default to
      // everything so a firmware that predates the field keeps behaving as
      // it did. `eventMaskSupported` tells the UI which bits this firmware
      // actually knows, so the checkbox list follows the device.
      eventMask: 0x07FF,
      eventMaskSupported: 0x07FF
    },
    diagnostics: {
      checkmk: null,
      mqtt: null,
      prometheus: null,
      syslog: null,
      notify: null
    }
  }),
  actions: {
    async load() {
      try {
        const response = await axios.get("/api/monitoring")
        const data = response.data || {}

        // Merge section-by-section so defaults survive partial responses from
        // older firmware. In particular, an NVS namespace left empty by a
        // factory reset used to return CheckMK port 0; because the form saves
        // every monitoring section together, that unrelated value blocked
        // MQTT with "Invalid CheckMK port".
        for (const section of ['checkmk', 'mqtt', 'prometheus', 'syslog', 'notify']) {
          if (data[section] && typeof data[section] === 'object') {
            Object.assign(this[section], data[section])
          }
        }

        const validPort = (value, fallback) => {
          const port = Number(value)
          return Number.isInteger(port) && port >= 1 && port <= 65535
            ? port
            : fallback
        }
        this.checkmk.port = validPort(this.checkmk.port, 6556)
        this.mqtt.port = validPort(this.mqtt.port, 1883)
        this.prometheus.port = validPort(this.prometheus.port, 9100)
        this.syslog.port = validPort(this.syslog.port, 514)
        this.notify.smtpPort = validPort(this.notify.smtpPort, 587)
        if (![0, 1, 2].includes(Number(this.syslog.transport))) this.syslog.transport = 0
        if (!Number.isInteger(Number(this.syslog.minSeverity)) ||
            Number(this.syslog.minSeverity) < 0 ||
            Number(this.syslog.minSeverity) > 7) {
          this.syslog.minSeverity = 6
        }
        if (![0, 1, 2].includes(Number(this.notify.smtpTls))) this.notify.smtpTls = 1

        // Firmware without the event selection reports neither field. Treat
        // that as "everything supported and selected" rather than rendering
        // an empty list or, worse, saving a zero mask back and silencing all
        // notifications on a device that never had the feature.
        const mask = Number(this.notify.eventMask)
        const supported = Number(this.notify.eventMaskSupported)
        this.notify.eventMaskSupported =
          Number.isInteger(supported) && supported > 0 ? supported : 0x07FF
        this.notify.eventMask =
          Number.isInteger(mask) && mask >= 0
            ? mask & this.notify.eventMaskSupported
            : this.notify.eventMaskSupported
      } catch (error) {
        console.error('Failed to load monitoring config:', error.response?.status || error.message)
        throw error
      }
    },
    async save(config) {
      try {
        await axios.post("/api/monitoring", config)
        // Do NOT Object.assign the payload into $state here:
        // 1) The mqtt payload strips the *Set sentinel flags and adds *Clear
        //    flags — replacing the whole mqtt object would lose them.
        // 2) The backend applies the config asynchronously, so an immediate
        //    GET would return stale data. The caller is responsible for
        //    updating *Set flags / clearing sensitive text fields after save.
      } catch (error) {
        console.error('Failed to save monitoring config:', error.response?.status || error.message)
        throw error
      }
    },
    async test(target) {
      try {
        const response = await axios.get('/api/monitoring/test', { params: { target } })
        this.diagnostics[target] = response.data
        return response.data
      } catch (error) {
        console.error('Failed to test monitoring target:', error.response?.status || error.message)
        throw error
      }
    }
  }
})
