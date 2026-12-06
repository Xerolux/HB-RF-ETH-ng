<template>
  <div class="diagnostics-page page-shell">
    <section class="page-hero">
      <div class="hero-copy">
        <span class="hero-eyebrow"><AppIcon name="radio" /> {{ t('diagnostics.eyebrow') }}</span>
        <h1 class="hero-title">{{ t('diagnostics.pageTitle') }}</h1>
        <p class="hero-subtitle">{{ t('diagnostics.pageDescription') }}</p>
      </div>
      <div class="hero-meta">
        <span class="meta-chip" :class="relay.sessionActive ? 'chip-ok' : 'chip-idle'">
          <AppIcon name="network" />
          {{ relay.sessionActive ? t('diagnostics.sessionActive') : t('diagnostics.sessionIdle') }}
        </span>
      </div>
    </section>

    <BAlert v-if="loadError" variant="danger" :model-value="true">{{ loadError }}</BAlert>
    <BAlert v-else-if="unsupported" variant="warning" :model-value="true">
      {{ t('diagnostics.unsupported') }}
    </BAlert>

    <!-- Throughput first: every failure count below is only readable against
         these totals. A drop count without a denominator says nothing. -->
    <section class="stat-card">
      <div class="card-header">
        <div class="header-icon bg-primary-light text-primary"><AppIcon name="network" /></div>
        <div class="header-text">
          <span class="kicker">{{ t('diagnostics.throughputKicker') }}</span>
          <h2>{{ t('diagnostics.throughputHeading') }}</h2>
          <p>{{ t('diagnostics.throughputHelp') }}</p>
        </div>
      </div>
      <div class="card-body stat-grid">
        <div class="stat">
          <span class="stat-label">{{ t('diagnostics.rxFrames') }}</span>
          <span class="stat-value">{{ num(relay.rxFrames) }}</span>
        </div>
        <div class="stat">
          <span class="stat-label">{{ t('diagnostics.txFrames') }}</span>
          <span class="stat-value">{{ num(relay.txFrames) }}</span>
        </div>
        <div class="stat">
          <span class="stat-label">{{ t('diagnostics.keepalives') }}</span>
          <span class="stat-value">{{ num(relay.keepalives) }}</span>
        </div>
        <div class="stat" :class="{ 'stat-warn': relay.drops > 0 }">
          <span class="stat-label">{{ t('diagnostics.drops') }}</span>
          <span class="stat-value">{{ num(relay.drops) }}<small v-if="dropRate"> ({{ dropRate }})</small></span>
        </div>
        <div class="stat" :class="{ 'stat-warn': txFailed > 0 }">
          <span class="stat-label">{{ t('diagnostics.txFailed') }}</span>
          <span class="stat-value">{{ num(txFailed) }}</span>
        </div>
      </div>
    </section>

    <section class="stat-card">
      <div class="card-header">
        <div class="header-icon bg-primary-light text-primary"><AppIcon name="clock" /></div>
        <div class="header-text">
          <span class="kicker">{{ t('diagnostics.latencyKicker') }}</span>
          <h2>{{ t('diagnostics.latencyHeading') }}</h2>
          <p>{{ t('diagnostics.latencyHelp') }}</p>
        </div>
      </div>
      <div class="card-body">
        <div class="stat-grid">
          <div class="stat" :class="{ 'stat-warn': relay.queueWaitMaxMs >= 100 }">
            <span class="stat-label">{{ t('diagnostics.queueWaitMax') }}</span>
            <span class="stat-value">{{ num(relay.queueWaitMaxMs) }} ms</span>
          </div>
          <div class="stat" :class="{ 'stat-warn': queueNearFull }">
            <span class="stat-label">{{ t('diagnostics.queueDepthMax') }}</span>
            <span class="stat-value">{{ num(relay.queueDepthMax) }} / {{ num(relay.queueCapacity) }}</span>
          </div>
          <div class="stat" :class="{ 'stat-warn': relay.waitOver100ms > 0 }">
            <span class="stat-label">{{ t('diagnostics.waitOver100ms') }}</span>
            <span class="stat-value">{{ num(relay.waitOver100ms) }}</span>
          </div>
          <div class="stat" :class="{ 'stat-warn': relay.waitOver1s > 0 }">
            <span class="stat-label">{{ t('diagnostics.waitOver1s') }}</span>
            <span class="stat-value">{{ num(relay.waitOver1s) }}</span>
          </div>
        </div>

        <div class="stat-grid secondary">
          <div class="stat">
            <span class="stat-label">{{ t('diagnostics.waitOver10ms') }}</span>
            <span class="stat-value">{{ num(relay.waitOver10ms) }}</span>
          </div>
          <div class="stat">
            <span class="stat-label">{{ t('diagnostics.lastRx') }}</span>
            <span class="stat-value">{{ lastRxText }}</span>
          </div>
        </div>

        <!-- The high-water marks never decay, so a peak set days ago would
             otherwise mask a currently healthy device. -->
        <p class="muted-text">{{ t('diagnostics.highWaterNote') }}</p>
        <div class="actions">
          <BButton variant="outline-secondary" :disabled="resetting || unsupported" @click="resetStats">
            <span v-if="resetting" class="spinner-border spinner-border-sm me-2"></span>
            <AppIcon v-else name="refresh" /> {{ t('diagnostics.resetButton') }}
          </BButton>
          <BButton variant="outline-secondary" :disabled="loading" @click="load">
            <AppIcon name="refresh" /> {{ t('diagnostics.reloadButton') }}
          </BButton>
        </div>
      </div>
    </section>

    <!-- The radio-module half of the bridge. Everything above measures the
         CCU side; an overflow here discards frames the module already
         delivered, so the CCU repeats them and the duty cycle climbs without
         a single CCU-side counter moving. -->
    <section class="stat-card">
      <div class="card-header">
        <div class="header-icon bg-primary-light text-primary"><AppIcon name="radio" /></div>
        <div class="header-text">
          <span class="kicker">{{ t('diagnostics.uartKicker') }}</span>
          <h2>{{ t('diagnostics.uartHeading') }}</h2>
          <p>{{ t('diagnostics.uartHelp') }}</p>
        </div>
      </div>
      <div class="card-body">
        <BAlert v-if="uartUnsupported" variant="warning" :model-value="true">
          {{ t('diagnostics.uartUnsupported') }}
        </BAlert>
        <template v-else>
          <div class="stat-grid">
            <div class="stat" :class="{ 'stat-warn': uartOverflows > 0 }">
              <span class="stat-label">{{ t('diagnostics.uartOverflows') }}</span>
              <span class="stat-value">{{ num(uartOverflows) }}</span>
            </div>
            <div class="stat" :class="{ 'stat-warn': uart.flushedBytes > 0 }">
              <span class="stat-label">{{ t('diagnostics.uartLostBytes') }}</span>
              <span class="stat-value">{{ num(uart.flushedBytes) }}</span>
            </div>
            <div class="stat" :class="{ 'stat-warn': uartLineErrors > 0 }">
              <span class="stat-label">{{ t('diagnostics.uartLineErrors') }}</span>
              <span class="stat-value">{{ num(uartLineErrors) }}</span>
            </div>
            <div class="stat" :class="{ 'stat-warn': uart.txErrors > 0 }">
              <span class="stat-label">{{ t('diagnostics.uartTxErrors') }}</span>
              <span class="stat-value">{{ num(uart.txErrors) }}</span>
            </div>
          </div>

          <div class="stat-grid secondary">
            <div class="stat" :class="{ 'stat-warn': uartBacklogNearFull }">
              <span class="stat-label">{{ t('diagnostics.uartBacklogMax') }}</span>
              <span class="stat-value">{{ num(uart.rxBacklogMax) }} / {{ num(uart.rxRingSize) }} B</span>
            </div>
            <div class="stat">
              <span class="stat-label">{{ t('diagnostics.uartRxFrames') }}</span>
              <span class="stat-value">{{ num(uart.rxFrames) }}</span>
            </div>
            <div class="stat">
              <span class="stat-label">{{ t('diagnostics.uartTxFrames') }}</span>
              <span class="stat-value">{{ num(uart.txFrames) }}</span>
            </div>
            <div class="stat">
              <span class="stat-label">{{ t('diagnostics.uartOversize') }}</span>
              <span class="stat-value">{{ num(uart.oversize) }}</span>
            </div>
          </div>

          <!-- Line errors broken down by kind. A break points at the reset
               line or the cable, a framing error at baud rate or timing;
               summed they cannot be told apart. The last column is what
               arrived in the window after a module reset and is deliberately
               never highlighted: the resets themselves are, below. -->
          <div class="stat-grid secondary uart-line-breakdown">
            <div class="stat" :class="{ 'stat-warn': uart.breaks > 0 }">
              <span class="stat-label">{{ t('diagnostics.uartBreaks') }}</span>
              <span class="stat-value">{{ num(uart.breaks) }}</span>
            </div>
            <div class="stat" :class="{ 'stat-warn': uart.parityErrors > 0 }">
              <span class="stat-label">{{ t('diagnostics.uartParityErrors') }}</span>
              <span class="stat-value">{{ num(uart.parityErrors) }}</span>
            </div>
            <div class="stat" :class="{ 'stat-warn': uart.frameErrors > 0 }">
              <span class="stat-label">{{ t('diagnostics.uartFrameErrors') }}</span>
              <span class="stat-value">{{ num(uart.frameErrors) }}</span>
            </div>
            <div class="stat">
              <span class="stat-label">{{ t('diagnostics.uartResetLineEvents') }}</span>
              <span class="stat-value">{{ num(uart.resetLineEvents) }}</span>
            </div>
          </div>

          <!-- The resets themselves. A handful per CCU start is normal; a
               count that keeps climbing means the CCU keeps re-opening the
               link, and each reset takes the module off the air for seconds.
               That is the one figure here a device would actually notice, so
               it is highlighted past the number a couple of CCU starts
               produce. -->
          <div class="stat-grid secondary uart-reset-breakdown">
            <div class="stat" :class="{ 'stat-warn': ccuResetsExcessive }">
              <span class="stat-label">{{ t('diagnostics.uartModuleResetsCcu') }}</span>
              <span class="stat-value">{{ num(uart.moduleResetsCcu) }}</span>
            </div>
            <div class="stat">
              <span class="stat-label">{{ t('diagnostics.uartModuleResets') }}</span>
              <span class="stat-value">{{ num(uart.moduleResets) }}</span>
            </div>
          </div>

          <p class="muted-text">{{ t('diagnostics.uartNote') }}</p>
          <p class="muted-text">{{ t('diagnostics.uartResetNote') }}</p>
        </template>
      </div>
    </section>

    <!-- Reboot-surviving event journal (firmware >= 2.4.0). Older firmware
         omits the endpoint; the card degrades to a short hint. -->
    <section class="stat-card">
      <div class="card-header">
        <div class="header-icon bg-info-light text-info"><AppIcon name="activity" /></div>
        <div class="header-text">
          <span class="kicker">{{ t('diagnostics.journalKicker') }}</span>
          <h2>{{ t('diagnostics.journalHeading') }}</h2>
          <p>{{ t('diagnostics.journalHelp') }}</p>
        </div>
        <button class="tool-btn" type="button" :disabled="journalLoading" @click="loadJournal">
          <AppIcon name="refresh" />
          {{ t('diagnostics.journalRefresh') }}
        </button>
      </div>
      <div class="card-body">
        <BAlert v-if="journalUnsupported" variant="info" :model-value="true">
          {{ t('diagnostics.journalUnsupported') }}
        </BAlert>
        <template v-else>
          <p v-if="!journal.length" class="muted-text">{{ t('diagnostics.journalEmpty') }}</p>
          <ul v-else class="journal-list">
            <li v-for="(e, i) in journal" :key="i" class="journal-entry">
              <span class="journal-time">{{ formatJournalTime(e.time) }}</span>
              <span class="journal-type" :data-kind="e.type">{{ journalLabel(e.type) }}</span>
              <span v-if="e.detail" class="journal-detail">{{ e.detail }}</span>
            </li>
          </ul>
        </template>
      </div>
    </section>

    <section class="stat-card">
      <div class="card-body">
        <p class="muted-text">{{ t('diagnostics.interpretHint') }}</p>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import axios from 'axios'
import { useI18n } from 'vue-i18n'
import { useUiStore } from './stores.js'

const REFRESH_MS = 5000

const { t } = useI18n()
const uiStore = useUiStore()

const loading = ref(false)
const resetting = ref(false)
const loadError = ref('')
const unsupported = ref(false)
const relay = ref({
  queueWaitMaxMs: 0,
  queueDepthMax: 0,
  queueCapacity: 0,
  waitOver10ms: 0,
  waitOver100ms: 0,
  waitOver1s: 0,
  drops: 0,
  rxFrames: 0,
  txFrames: 0,
  keepalives: 0,
  txAllocFail: 0,
  txSendErrors: 0,
  sessionActive: false,
  lastRxAgeMs: -1
})

// Radio-module UART counters. Reported by firmware that carries the #447
// instrumentation; older builds omit the object entirely, which the
// uartUnsupported flag turns into a notice instead of a wall of zeros.
// resetLineEvents and the module-reset counters arrived in later releases and
// simply stay 0 on firmware that does not report them. The failure counters
// are windowed by the firmware: the reset button rebases them, the frame
// totals stay.
const uart = ref({
  fifoOverflows: 0,
  bufferFull: 0,
  oversize: 0,
  flushedBytes: 0,
  breaks: 0,
  parityErrors: 0,
  frameErrors: 0,
  resetLineEvents: 0,
  moduleResets: 0,
  moduleResetsCcu: 0,
  readTimeouts: 0,
  txErrors: 0,
  rxBacklogMax: 0,
  rxRingSize: 0,
  txRingSize: 0,
  rxFullThreshold: 0,
  rxFrames: 0,
  txFrames: 0,
  rxBytes: 0,
  txBytes: 0
})
const uartUnsupported = ref(false)
let timer = null

const num = value => new Intl.NumberFormat().format(Number(value) || 0)

// A drop count only means something next to the traffic it happened in.
const dropRate = computed(() => {
  const total = Number(relay.value.rxFrames) || 0
  const drops = Number(relay.value.drops) || 0
  if (!total || !drops) return ''
  const percent = (drops / total) * 100
  // Both branches go through the same formatter, so the decimal separator
  // does not switch between them depending on which one is taken.
  const fmt = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return percent >= 0.01 ? `${fmt.format(percent)} %` : `< ${fmt.format(0.01)} %`
})

// Frames towards the CCU that this firmware failed to hand to the network -
// no pbuf, or lwIP refused the datagram. Both were silent before.
const txFailed = computed(
  () => (Number(relay.value.txAllocFail) || 0) + (Number(relay.value.txSendErrors) || 0)
)

const queueNearFull = computed(() => {
  const cap = Number(relay.value.queueCapacity) || 0
  return cap > 0 && Number(relay.value.queueDepthMax) >= cap * 0.75
})

// Both overflow kinds have the same consequence - the driver buffer is
// flushed and received frames are destroyed - so they are one number here.
const uartOverflows = computed(
  () => (Number(uart.value.fifoOverflows) || 0) + (Number(uart.value.bufferFull) || 0)
)

const uartLineErrors = computed(
  () => (Number(uart.value.breaks) || 0)
    + (Number(uart.value.parityErrors) || 0)
    + (Number(uart.value.frameErrors) || 0)
)

// A CCU start issues a handful of resets (rfd, HmIPServer and the config
// scripts each open the link). Ten covers two or three starts inside one
// observation window; beyond that the CCU is resetting the module in steady
// state, which is a finding on the CCU side rather than on this board.
const CCU_RESETS_PER_START = 5
const ccuResetsExcessive = computed(
  () => (Number(uart.value.moduleResetsCcu) || 0) > CCU_RESETS_PER_START * 2
)

const uartBacklogNearFull = computed(() => {
  const cap = Number(uart.value.rxRingSize) || 0
  return cap > 0 && Number(uart.value.rxBacklogMax) >= cap * 0.75
})

const lastRxText = computed(() => {
  const age = Number(relay.value.lastRxAgeMs)
  if (!Number.isFinite(age) || age < 0) return '—'
  if (age < 1000) return `${age} ms`
  if (age < 60000) return `${(age / 1000).toFixed(1)} s`
  return `${Math.round(age / 60000)} min`
})

const load = async () => {
  loading.value = true
  try {
    const response = await axios.get(`/api/system/overview?t=${Date.now()}`, {
      timeout: 8000,
      silent: true
    })
    if (response.data?.ccuRelay) {
      relay.value = { ...relay.value, ...response.data.ccuRelay }
      unsupported.value = false
      loadError.value = ''
      // Firmware that has the CCU counters but not the radio-module ones is a
      // real combination during the beta, so this is checked separately.
      if (response.data?.radioUart) {
        uart.value = { ...uart.value, ...response.data.radioUart }
        uartUnsupported.value = false
      } else {
        uartUnsupported.value = true
      }
    } else {
      // Older firmware does not report these counters. Showing the initial
      // zeros would read as "everything is fine", which is the opposite of
      // what this page is for.
      unsupported.value = true
      uartUnsupported.value = true
      loadError.value = ''
    }
  } catch {
    loadError.value = t('diagnostics.loadError')
  } finally {
    loading.value = false
  }
}

const resetStats = async () => {
  resetting.value = true
  try {
    await axios.post('/api/system/relay-stats/reset', {}, { timeout: 8000 })
    uiStore.pushToast({ type: 'success', message: t('diagnostics.resetDone') })
    await load()
  } catch {
    uiStore.pushToast({ type: 'error', message: t('diagnostics.resetFailed'), duration: 6000 })
  } finally {
    resetting.value = false
  }
}

// Pause the poll while the tab is hidden so a background tab does not load
// the ESP32 every 5 s (same pattern as the sysinfo dashboard).
const handleVisibilityChange = () => {
  if (document.hidden) {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  } else if (!timer) {
    load()
    timer = setInterval(load, REFRESH_MS)
  }
}

// ---- Event journal (firmware >= 2.4.0) ---------------------------------
// The journal lives on the device and survives reboots; a manual refresh is
// enough (events are rare), so no timer competes with the counter polling.
const journal = ref([])
const journalLoading = ref(false)
const journalUnsupported = ref(false)

const JOURNAL_LOAD = async () => {
  journalLoading.value = true
  try {
    const { data } = await axios.get('/api/events')
    journal.value = Array.isArray(data.events) ? data.events : []
    journalUnsupported.value = false
  } catch (e) {
    // 404 = firmware without the endpoint; anything else keeps old entries.
    if (e?.response?.status === 404) journalUnsupported.value = true
  } finally {
    journalLoading.value = false
  }
}
const loadJournal = () => { JOURNAL_LOAD() }

const formatJournalTime = (epoch) => {
  if (!epoch) return '—'
  return new Date(epoch * 1000).toLocaleString([], {
    year: '2-digit', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  })
}

// Unknown event types (newer firmware) fall back to the raw wire name.
const journalLabel = (type) => {
  const key = 'events.' + type
  const localized = t(key)
  return localized === key ? type : localized
}

onMounted(() => {
  load()
  timer = setInterval(load, REFRESH_MS)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  loadJournal()
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<style scoped>
.stat-card { background:var(--color-surface); border:1px solid var(--color-border); border-radius:var(--radius-lg); overflow:hidden; margin-bottom:var(--card-padding); }
.card-header { display:flex; gap:14px; align-items:flex-start; padding:var(--card-padding); border-bottom:1px solid var(--color-border); }
.header-icon { width:44px; height:44px; flex:0 0 auto; border-radius:var(--radius-md); display:flex; align-items:center; justify-content:center; }
.header-text { min-width:0; flex:1; }
.header-text h2 { margin:2px 0 0; font-size:var(--fs-lg); font-weight:var(--font-weight-semibold); }
.header-text p { margin:.35rem 0 0; color:var(--color-text-secondary); }
.kicker { color:var(--color-primary-text-strong); font-size:var(--fs-2xs); font-weight:var(--font-weight-heavy); text-transform:uppercase; letter-spacing:.04em; }
.card-body { padding:var(--card-padding); }
.stat-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:var(--space-4); }
.stat-grid.secondary { margin-top:var(--space-4); }
.stat { display:flex; flex-direction:column; gap:var(--space-1); }
.stat-label { color:var(--color-text-secondary); font-size:var(--fs-xs); }
.stat-value { font-size:var(--fs-xl); font-weight:var(--font-weight-semibold); font-family:var(--font-mono); }
.stat-value small { font-size:var(--fs-xs); font-weight:var(--font-weight-medium); color:var(--color-text-secondary); }
.stat-warn .stat-value { color:var(--color-warning-text-strong); }
.chip-ok { color:var(--color-success-text); }
.chip-idle { color:var(--color-text-secondary); }
.actions { display:flex; flex-wrap:wrap; gap:var(--space-3); margin-top:var(--space-4); }
/* Phones: the refresh button moves under the description instead of sharing
   the header row, where it squeezed the text into a column too narrow for
   its longest words. 58px = icon width + header gap. */
@media(max-width:600px){
  .card-header { flex-wrap:wrap; }
  .header-text { flex-basis:calc(100% - 60px); }
  .card-header .tool-btn { margin-left:58px; }
}
.muted-text { color:var(--color-text-secondary); margin-top:var(--space-4); }

/* Event journal */
.journal-list { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:6px; }
.journal-entry { display:flex; flex-wrap:wrap; gap:10px; align-items:baseline; padding:6px 10px; border-radius:var(--radius-md,8px); background:var(--color-surface-2, rgba(0,0,0,.04)); font-size:.9rem; }
.journal-time { color:var(--color-text-secondary); font-variant-numeric:tabular-nums; white-space:nowrap; }
.journal-type { font-weight:600; white-space:nowrap; }
.journal-type[data-kind='ccu_disconnected'],
.journal-type[data-kind='eth_link_down'],
.journal-type[data-kind='rf_module_lost'],
.journal-type[data-kind='low_heap'],
.journal-type[data-kind='crash_transcript'] { color:var(--color-danger, #c0392b); }
.journal-type[data-kind='ccu_connected'],
.journal-type[data-kind='eth_link_up'],
.journal-type[data-kind='rf_module_detected'] { color:var(--color-success, #1e8e3e); }
.journal-detail { color:var(--color-text-secondary); word-break:break-word; }
</style>
