import { computed, ref } from 'vue'
import axios from 'axios'
import { safeLocal } from './useSafeStorage'

// Shared state and behaviour of the manual update search.
//
// Both update pages show the same search: the firmware page reports the
// firmware result, the WebUI page the WebUI one, and one device-side search
// answers both. Keeping the state at module scope means a search started on
// one page is already visible when the user switches to the other, and keeping
// the logic in one place means a defect here is fixed once rather than twice.
//
// The device only searches when asked - there is no polling loop here that
// would start one on its own.

const CHANNEL_STORAGE_KEY = 'hb-rf-eth-ng-update-channel'
const POLL_INTERVAL_MS = 1500
const POLL_TIMEOUT_MS = 45000
const INSTALL_POLL_INTERVAL_MS = 1000
// A firmware install ends in a device restart; polls fail while the device is
// down. Keep trying through that window instead of declaring failure.
const INSTALL_POLL_MAX_CONSECUTIVE_ERRORS = 30

// Release notes for the changelog-before-install view are mirrored on the
// Pages site (same origin policy does not apply here: GitHub Pages sends
// Access-Control-Allow-Origin: *). Older releases without a mirrored notes
// file simply fall back to the external release link.
const NOTES_BASE_URL = 'https://xerolux.github.io/HB-RF-ETH-ng/updates/notes/'

const emptyInstall = () => ({
  state: 'idle',
  target: '',
  progress: 0,
  version: '',
  error: ''
})

// Mirror of the "schedule" block of /api/update/status (firmware >= 2.3.0;
// older firmware has no block and these defaults apply).
const emptySchedule = () => ({
  mode: 'off',
  channel: 'stable',
  intervalHours: 24,
  windowStart: 3,
  windowLength: 2,
  idleOnly: true,
  nextCheckIn: 0,
  installBlocked: null,
  lastSeenCheck: 0,
  seenFirmware: '',
  seenWebui: '',
  pending: null,
  stage: null
})

const emptyStatus = () => ({
  state: 'idle',
  everChecked: false,
  channel: 'stable',
  lastCheck: 0,
  cooldownRemainingSec: 0,
  runningFirmware: '',
  runningWebui: '',
  latestFirmware: '',
  latestWebui: '',
  firmwareUpdateAvailable: false,
  webuiUpdateAvailable: false,
  notesUrl: '',
  lastError: '',
  lastSkipReason: '',
  install: emptyInstall(),
  schedule: emptySchedule()
})

// Skip reasons arrive as raw firmware strings. The known ones are mapped to
// localized texts so a German interface does not quote English mid-sentence;
// an unknown reason (newer firmware) is shown verbatim rather than hidden.
const MEMORY_SKIP = /^Too little free memory \(free=(\d+) KB, largest block=(\d+) KB\)$/
const KNOWN_SKIPS = {
  'An update installation is currently running': 'firmware.skipInstallRunning',
  'Network subsystem busy, please try again': 'firmware.skipNetworkBusy',
  'Not enough memory for the manifest buffer': 'firmware.skipManifestBuffer',
  'Monitoring workers could not be released, please try again': 'firmware.skipReleaseFailed'
}
const localizeSkipReason = (reason, t) => {
  const memory = MEMORY_SKIP.exec(reason)
  if (memory) return t('firmware.skipLowMemory', { free: memory[1], largest: memory[2] })
  return KNOWN_SKIPS[reason] ? t(KNOWN_SKIPS[reason]) : reason
}

const channel = ref(safeLocal.get(CHANNEL_STORAGE_KEY) === 'beta' ? 'beta' : 'stable')
const checking = ref(false)
const updateStatus = ref(emptyStatus())
const triggerOutcome = ref('')
const cooldownRemaining = ref(0)
// Automatic-update configuration from GET/POST /api/update/config. null until
// loaded (or on firmware without the endpoint); the pages keep their controls
// disabled rather than guessing defaults.
const updateConfig = ref(null)
const installConnectionLost = ref(false)
const statusLoading = ref(false)
const statusLoadError = ref(false)
const statusLoaded = ref(false)
let statusRequest = null
let pollingEpoch = 0
let pollTimer = null
let cooldownTimer = null

const setCooldown = seconds => {
  const value = Math.max(0, Math.ceil(Number(seconds) || 0))
  cooldownRemaining.value = value
  if (cooldownTimer) {
    clearInterval(cooldownTimer)
    cooldownTimer = null
  }
  if (value <= 0) return
  cooldownTimer = setInterval(() => {
    cooldownRemaining.value -= 1
    if (cooldownRemaining.value <= 0) {
      clearInterval(cooldownTimer)
      cooldownTimer = null
    }
  }, 1000)
}

const stopPolling = () => {
  pollingEpoch++
  if (pollTimer) {
    clearTimeout(pollTimer)
    pollTimer = null
  }
  stopInstallPolling()
  // Called from onBeforeUnmount: without this, leaving the page mid-search
  // keeps `checking` true forever and permanently disables the check buttons
  // on both update pages (the state is shared at module scope). The cooldown
  // timer keeps running — it mirrors device-side state and self-clears at 0.
  checking.value = false
}

// Concurrent consumers reuse one request; no additional device-side work.
const loadUpdateStatus = () => {
  if (statusRequest) return statusRequest
  statusLoading.value = true
  statusRequest = (async () => {
    try {
      const response = await axios.get(`/api/update/status?t=${Date.now()}`, {
        timeout: 8000,
        silent: true
      })
      if (response.data) {
        installConnectionLost.value = false
        statusLoaded.value = true
        statusLoadError.value = false
        // Older firmware has no "install" or "schedule" block; merge with
        // defaults so template access never hits undefined.
        updateStatus.value = {
          ...emptyStatus(),
          ...response.data,
          install: { ...emptyInstall(), ...(response.data.install || {}) },
          schedule: { ...emptySchedule(), ...(response.data.schedule || {}) }
        }
        // Entering the page while a cooldown is active (firmware that reports it):
        // adopt the device's remaining seconds instead of guessing.
        if (response.data.cooldownRemainingSec > 0 && cooldownRemaining.value === 0) {
          setCooldown(response.data.cooldownRemainingSec)
        }
      }
      return response.data
    } catch (error) {
      statusLoadError.value = true
      throw error
    } finally {
      statusLoading.value = false
      statusRequest = null
    }
  })()
  return statusRequest
}

// ---------------------------------------------------------------------------
// Online install. The device downloads and verifies the release artifact
// named by its own manifest; this side only names the target and tracks
// progress through the install block of /api/update/status.
// ---------------------------------------------------------------------------

let installPollTimer = null
let installPollErrors = 0

const INSTALL_ACTIVE_STATES = ['preparing', 'downloading', 'verifying']

const stopInstallPolling = () => {
  if (installPollTimer) {
    clearTimeout(installPollTimer)
    installPollTimer = null
  }
}

const scheduleInstallPoll = () => {
  if (installPollTimer) return
  const epoch = pollingEpoch
  installPollTimer = setTimeout(() => pollInstall(epoch), INSTALL_POLL_INTERVAL_MS)
}

const pollInstall = async epoch => {
  installPollTimer = null
  try {
    await loadUpdateStatus()
    installPollErrors = 0
  } catch {
    installPollErrors++
  }
  if (epoch !== pollingEpoch) return
  if (installPollErrors >= INSTALL_POLL_MAX_CONSECUTIVE_ERRORS) {
    // Keep the last device state: losing contact does not prove the install
    // failed, and must not enable a second installation request.
    installConnectionLost.value = true
    return
  }
  const state = updateStatus.value.install.state
  if (INSTALL_ACTIVE_STATES.includes(state)) {
    scheduleInstallPoll()
    return
  }
  // "finalizing" is terminal from the browser's perspective: the pages switch
  // to their restart overlay, whose countdown covers the link-down window.
  // A device that went unreachable without ever reporting a terminal state
  // (e.g. power loss mid-download, firmware rebooting) stops the loop after a
  // bounded error streak instead of polling forever.
  if (state === 'finalizing') return
  if (installPollErrors > 0 && installPollErrors < INSTALL_POLL_MAX_CONSECUTIVE_ERRORS) {
    scheduleInstallPoll()
  }
}

// Returns the outcome string from the device ('accepted', 'busy',
// 'unavailable', 'invalid_target') or 'network' when the request itself failed.
const startInstall = async target => {
  if (installBusy.value) return 'busy'
  // Leaving the page bumps the epoch while this request is in flight. The
  // device still starts the install, but an answer that arrives afterwards
  // must not restart polling on a page that is gone.
  const epoch = pollingEpoch
  try {
    const response = await axios.post('/api/update/install', { target }, { timeout: 8000, silent: true })
    const outcome = response.data?.outcome || 'unavailable'
    if (outcome === 'accepted') {
      installPollErrors = 0
      installConnectionLost.value = false
      updateStatus.value = { ...updateStatus.value, install: { ...emptyInstall(), state: 'preparing', target } }
      if (epoch === pollingEpoch) scheduleInstallPoll()
    }
    return outcome
  } catch {
    return 'network'
  }
}

const installBusy = computed(() =>
  INSTALL_ACTIVE_STATES.includes(updateStatus.value.install.state) ||
  updateStatus.value.install.state === 'finalizing'
)

// Changelog for the confirm dialog. Plain markdown text; rendering happens
// escaped by the caller (the project deliberately ships no HTML renderer).
const fetchReleaseNotes = async version => {
  if (!version) return null
  try {
    const response = await axios.get(`${NOTES_BASE_URL}${encodeURIComponent(version)}.md`, {
      timeout: 8000,
      responseType: 'text',
      transformResponse: [data => data],
      silent: true
    })
    return typeof response.data === 'string' && response.data.trim() ? response.data : null
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Automatic updates (stages B2/C/D). The device channel becomes the source of
// truth once the config endpoint answers; localStorage stays as the fallback
// for older firmware.
// ---------------------------------------------------------------------------

const applyConfigChannel = config => {
  if (!config || !config.channel) return
  channel.value = config.channel === 'beta' ? 'beta' : 'stable'
  safeLocal.set(CHANNEL_STORAGE_KEY, channel.value)
}

const loadUpdateConfig = async () => {
  try {
    const response = await axios.get(`/api/update/config?t=${Date.now()}`, {
      timeout: 8000,
      silent: true
    })
    if (response.data?.mode) {
      updateConfig.value = response.data
      applyConfigChannel(response.data)
    }
    return response.data || null
  } catch {
    return null
  }
}

// Throws on transport/server errors so the page can toast; resolves with the
// accepted configuration otherwise (the device answers with the saved state).
const saveUpdateConfig = async config => {
  const response = await axios.post('/api/update/config', config, { timeout: 10000, silent: true })
  if (response.data?.mode) {
    updateConfig.value = response.data
    applyConfigChannel(response.data)
    // Refresh the status so the schedule block reflects the saved config.
    await loadUpdateStatus().catch(() => {})
  }
  return response.data
}

// Stage exactly the update the last search found for the next maintenance
// window. Outcome: 'scheduled', 'no_search_result' (search first), 'network'.
const scheduleInstall = async target => {
  try {
    const response = await axios.post('/api/update/schedule', { target }, { timeout: 8000, silent: true })
    if (response.data?.outcome === 'scheduled') {
      await loadUpdateStatus().catch(() => {})
    }
    return response.data?.outcome || 'unavailable'
  } catch {
    return 'network'
  }
}

const cancelScheduledInstall = async () => {
  try {
    const response = await axios.post('/api/update/schedule', { cancel: true }, { timeout: 8000, silent: true })
    await loadUpdateStatus().catch(() => {})
    return response.data?.outcome || 'unavailable'
  } catch {
    return 'network'
  }
}

const checkForUpdates = async () => {
  if (checking.value) return
  const epoch = pollingEpoch
  checking.value = true
  triggerOutcome.value = ''
  safeLocal.set(CHANNEL_STORAGE_KEY, channel.value)

  try {
    const response = await axios.post(
      '/api/update/check',
      { channel: channel.value },
      { timeout: 8000, silent: true }
    )
    if (epoch !== pollingEpoch) return
    const outcome = response.data?.outcome || 'accepted'
    if (outcome !== 'accepted') {
      // Refused before any network activity: no result is coming, so there is
      // nothing to poll for. The cooldown outcome carries the device's exact
      // remaining seconds; older firmware has no field and gets the full
      // window as the safe upper bound.
      if (outcome === 'cooldown') {
        setCooldown(response.data?.cooldownRemainingSec ?? 60)
      }
      triggerOutcome.value = outcome
      await loadUpdateStatus().catch(() => {})
      checking.value = false
      return
    }
    // An accepted attempt (including one that later skips) starts the window
    // on the device right away.
    setCooldown(60)
  } catch {
    triggerOutcome.value = 'unavailable'
    checking.value = false
    return
  }

  // The device answers immediately and does the work on its own task, so the
  // outcome is polled rather than awaited on the request.
  const deadline = Date.now() + POLL_TIMEOUT_MS
  const poll = async () => {
    if (epoch !== pollingEpoch) return
    let status = null
    try {
      status = await loadUpdateStatus()
    } catch {
      // A transient read failure is not a failed search; keep polling until the
      // deadline and let the device's own state have the last word.
    }
    if (epoch !== pollingEpoch) return
    if ((status && status.state !== 'running') || Date.now() >= deadline) {
      checking.value = false
      return
    }
    pollTimer = setTimeout(poll, POLL_INTERVAL_MS)
  }
  pollTimer = setTimeout(poll, POLL_INTERVAL_MS)
}

const formatTimestamp = seconds => {
  const value = Number(seconds) || 0
  if (value <= 0) return '—'
  return new Date(value * 1000).toLocaleString()
}

export function useUpdateSearch(t) {
  // Why the press did not start a search. Kept apart from the result so a
  // cooldown never hides the finding the user is looking at.
  const triggerMessage = computed(() => {
    switch (triggerOutcome.value) {
      case 'cooldown':
        return cooldownRemaining.value > 0
          ? { variant: 'info', text: t('firmware.checkCooldownRetry', { seconds: cooldownRemaining.value }) }
          : { variant: 'info', text: t('firmware.checkCooldown') }
      case 'busy': return { variant: 'info', text: t('firmware.checkBusy') }
      case 'unavailable': return { variant: 'warning', text: t('firmware.checkUnavailable') }
      default: return { variant: '', text: '' }
    }
  })

  // A skip and a failure are shown as themselves and never collapse into the
  // reassuring "everything is current" case. `describe` supplies the
  // page-specific wording for the two success cases.
  const resultMessage = describe => computed(() => {
    const status = updateStatus.value
    if (checking.value || statusLoadError.value || status.channel !== channel.value) return { variant: '', text: '' }
    if (status.lastSkipReason) {
      return { variant: 'warning', text: t('firmware.checkSkipped', { reason: localizeSkipReason(status.lastSkipReason, t) }) }
    }
    if (status.lastError) {
      return { variant: 'danger', text: t('firmware.checkFailed', { reason: status.lastError }) }
    }
    if (!status.everChecked) return { variant: '', text: '' }
    return describe(status)
  })

  return {
    channel,
    checking,
    statusLoading,
    statusLoadError,
    statusLoaded,
    resumeInstallPolling: () => {
      if (INSTALL_ACTIVE_STATES.includes(updateStatus.value.install.state) && !installPollTimer) {
        installPollErrors = 0
        scheduleInstallPoll()
      }
    },
    updateStatus,
    updateConfig,
    triggerOutcome,
    triggerMessage,
    resultMessage,
    cooldownRemaining,
    checkForUpdates,
    loadUpdateStatus,
    stopPolling,
    formatTimestamp,
    startInstall,
    installBusy,
    installConnectionLost,
    fetchReleaseNotes,
    loadUpdateConfig,
    saveUpdateConfig,
    scheduleInstall,
    cancelScheduledInstall
  }
}
