<template>
  <div class="page-shell dashboard">
    <section class="page-hero">
      <div class="hero-copy">
        <span class="hero-eyebrow">
          <AppIcon name="dashboard" />
          {{ t('sysinfo.dashboardTitle') }}
        </span>
        <h1 class="hero-title">{{ sysInfoStore.hostname || 'HB-RF-ETH-ng' }}</h1>
        <p class="hero-subtitle">{{ t('sysinfo.system') }} · {{ t('sysinfo.network') }} · {{ t('sysinfo.radioModule') }}</p>
      </div>

      <div class="hero-meta">
        <span class="status-chip" :class="sysInfoStore.ethernetConnected ? 'success' : 'danger'">
          <AppIcon :name="sysInfoStore.ethernetConnected ? 'ethernet' : 'alert'" />
          {{ sysInfoStore.ethernetConnected ? t('sysinfo.online') : t('sysinfo.offline') }}
        </span>
        <span class="meta-chip">
          <AppIcon name="time" />
          {{ uptimeFormatted }}
        </span>
      </div>
    </section>

    <div class="dashboard-toolbar" role="status">
      <span :class="{ 'text-danger': refreshFailed }"><span class="freshness-dot" :class="{ stale: refreshFailed || paused }"></span>{{ refreshFailed ? t('dashboard.failed') : paused ? t('dashboard.paused') : t('dashboard.live') }}<span v-if="lastRefresh"> · {{ lastRefresh.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }}</span></span>
      <div class="dashboard-controls">
        <button class="btn btn-sm btn-secondary" :aria-pressed="paused" @click="togglePolling"><AppIcon :name="paused ? 'refresh' : 'time'" /> {{ paused ? t('dashboard.resume') : t('dashboard.pause') }}</button>
        <button class="btn btn-sm btn-secondary" :disabled="refreshing" @click="refresh"><AppIcon name="refresh" :class="{ 'refresh-spin': refreshing }" /> {{ t('dashboard.refresh') }}</button>
      </div>
    </div>

    <div v-if="isLoading" class="stats-grid compact">
      <div v-for="index in 6" :key="index" class="card-glass skeleton-block skeleton"></div>
    </div>

    <template v-else>
      <section class="stats-grid">
        <article class="card-glass metric-card card-hover">
          <div class="metric-top">
            <div>
              <div class="metric-label">{{ t('sysinfo.cpuUsage') }}</div>
              <div class="metric-value">{{ safePercent(sysInfoStore.cpuUsage) }}%</div>
            </div>
            <span class="icon-badge soft"><AppIcon name="cpu" /></span>
          </div>
          <div class="metric-subtext">{{ t('sysinfo.system') }}</div>
          <div class="metric-progress info metric-footer">
            <span :style="{ width: safePercent(sysInfoStore.cpuUsage) + '%' }"></span>
          </div>
        </article>

        <article class="card-glass metric-card card-hover">
          <div class="metric-top">
            <div>
              <div class="metric-label">{{ t('sysinfo.memoryUsage') }}</div>
              <div class="metric-value">{{ safePercent(sysInfoStore.memoryUsage) }}%</div>
            </div>
            <span class="icon-badge success"><AppIcon name="memory" /></span>
          </div>
          <div class="metric-subtext">{{ t('sysinfo.system') }}</div>
          <div class="metric-progress success metric-footer">
            <span :style="{ width: safePercent(sysInfoStore.memoryUsage) + '%' }"></span>
          </div>
        </article>

        <article class="card-glass metric-card card-hover">
          <div class="metric-top">
            <div>
              <div class="metric-label">{{ t('sysinfo.ethernetStatus') }}</div>
              <div class="metric-value">{{ ethernetSummary }}</div>
            </div>
            <span class="icon-badge" :class="sysInfoStore.ethernetConnected ? 'info' : 'danger'">
              <AppIcon :name="sysInfoStore.ethernetConnected ? 'ethernet' : 'alert'" />
            </span>
          </div>
          <div class="metric-subtext">{{ ethernetStatus }}</div>
          <div class="status-chip metric-footer" :class="sysInfoStore.ethernetConnected ? 'success' : 'danger'">
            <AppIcon :name="sysInfoStore.ethernetConnected ? 'check' : 'close'" />
            {{ sysInfoStore.ethernetConnected ? t('sysinfo.connected') : t('sysinfo.disconnected') }}
          </div>
        </article>

        <article v-if="loginStore.isLoggedIn" class="card-glass metric-card card-hover">
          <div class="metric-top">
            <div>
              <div class="metric-label">{{ t('sysinfo.radioModule') }}</div>
              <div class="metric-value smaller">{{ sysInfoStore.radioModuleType || '-' }}</div>
            </div>
            <span class="icon-badge warning"><AppIcon name="board" /></span>
          </div>
          <div class="metric-subtext">{{ sysInfoStore.radioModuleFirmwareVersion || '-' }}</div>
          <span class="pill-chip metric-footer">{{ sysInfoStore.radioModuleSerial || '-' }}</span>
        </article>
      </section>

      <DashboardActivity :samples="samples" />
      <nav v-if="loginStore.isLoggedIn" class="quick-actions" :aria-label="t('dashboard.shortcuts')">
        <RouterLink v-for="item in shortcuts" :key="item.to" :to="item.to" class="card-glass quick-action"><span class="icon-badge soft"><AppIcon :name="item.icon" /></span><div><strong>{{ t(item.title) }}</strong><p>{{ t(item.description) }}</p></div><AppIcon name="arrowRight" /></RouterLink>
      </nav>
      <section class="info-grid">
        <article class="card-glass card-hover">
          <div class="card-section-title">
            <span class="icon-badge soft"><AppIcon name="board" /></span>
            <div>
              <h3>{{ t('sysinfo.system') }}</h3>
              <p>{{ t('sysinfo.serial') }} · {{ t('sysinfo.resetReason') }}</p>
            </div>
          </div>
          <div class="kv-list">
            <div class="kv-row">
              <span class="kv-label">{{ t('sysinfo.hostname') }}</span>
              <button class="copy-value" @click="copyValue(sysInfoStore.hostname, t('sysinfo.hostname'))">
                <span class="kv-value mono">{{ sysInfoStore.hostname || '-' }}</span>
                <AppIcon name="copy" />
              </button>
            </div>
            <div class="kv-row">
              <span class="kv-label">{{ t('sysinfo.serial') }}</span>
              <button class="copy-value" @click="copyValue(sysInfoStore.serial, t('sysinfo.serial'))">
                <span class="kv-value mono">{{ sysInfoStore.serial || '-' }}</span>
                <AppIcon name="copy" />
              </button>
            </div>
            <div class="kv-row">
              <span class="kv-label">{{ t('sysinfo.boardRevision') }}</span>
              <span class="kv-value">
                {{ sysInfoStore.boardRevision || '-' }}
                <span
                  v-if="sysInfoStore.boardRevision && sysInfoStore.boardRevision.startsWith('Unknown')"
                  class="board-sense-hint"
                  :title="t('sysinfo.boardSenseHint')"
                >
                  {{ sysInfoStore.boardSenseVoltage }} mV
                </span>
              </span>
            </div>
            <div class="kv-row">
              <span class="kv-label">{{ t('sysinfo.uptime') }}</span>
              <span class="kv-value">{{ uptimeFormatted }}</span>
            </div>
            <div class="kv-row">
              <span class="kv-label">{{ t('sysinfo.resetReason') }}</span>
              <span class="kv-value">{{ sysInfoStore.resetReason || '-' }}</span>
            </div>
          </div>
        </article>

        <article v-if="loginStore.isLoggedIn" class="card-glass card-hover">
          <div class="card-section-title">
            <span class="icon-badge info"><AppIcon name="network" /></span>
            <div>
              <h3>{{ t('sysinfo.network') }}</h3>
              <p>{{ t('sysinfo.ethernet') }} · {{ t('sysinfo.rawUartRemoteAddress') }}</p>
            </div>
          </div>
          <div class="kv-list">
            <div class="kv-row">
              <span class="kv-label">{{ t('sysinfo.ethernetStatus') }}</span>
              <span class="status-chip" :class="sysInfoStore.ethernetConnected ? 'success' : 'danger'">
                <AppIcon :name="sysInfoStore.ethernetConnected ? 'ethernet' : 'close'" />
                {{ ethernetStatus }}
              </span>
            </div>
            <div v-if="sysInfoStore.localIP" class="kv-row">
              <span class="kv-label">{{ t('sysinfo.localIP') }}</span>
              <button class="copy-value" @click="copyValue(sysInfoStore.localIP, t('sysinfo.localIP'))">
                <span class="kv-value mono">{{ sysInfoStore.localIP }}</span>
                <AppIcon name="copy" />
              </button>
            </div>
            <div v-if="sysInfoStore.netmask" class="kv-row">
              <span class="kv-label">{{ t('sysinfo.netmask') }}</span>
              <span class="kv-value mono">{{ sysInfoStore.netmask }}</span>
            </div>
            <div v-if="sysInfoStore.gateway" class="kv-row">
              <span class="kv-label">{{ t('sysinfo.gateway') }}</span>
              <button class="copy-value" @click="copyValue(sysInfoStore.gateway, t('sysinfo.gateway'))">
                <span class="kv-value mono">{{ sysInfoStore.gateway }}</span>
                <AppIcon name="copy" />
              </button>
            </div>
            <div v-if="sysInfoStore.dns1 || sysInfoStore.dns2" class="kv-row">
              <span class="kv-label">{{ t('sysinfo.dns') }}</span>
              <span class="kv-value mono">
                {{ sysInfoStore.dns1 || '-' }}<span v-if="sysInfoStore.dns2"> · {{ sysInfoStore.dns2 }}</span>
              </span>
            </div>
            <div v-if="sysInfoStore.ipv6Addresses && sysInfoStore.ipv6Addresses.length" class="kv-row ipv6-row">
              <span class="kv-label">{{ t('sysinfo.ipv6Addresses') }}</span>
              <div class="ipv6-list">
                <button v-for="addr in sysInfoStore.ipv6Addresses" :key="addr" class="copy-value" @click="copyValue(addr, t('sysinfo.ipv6Addresses'))">
                  <span class="kv-value mono">{{ addr }}</span>
                  <AppIcon name="copy" />
                </button>
              </div>
            </div>
            <div class="kv-row">
              <span class="kv-label">{{ t('sysinfo.rawUartRemoteAddress') }}</span>
              <button class="copy-value" :disabled="!sysInfoStore.rawUartRemoteAddress" @click="copyValue(sysInfoStore.rawUartRemoteAddress, t('sysinfo.rawUartRemoteAddress'))">
                <span class="kv-value mono">{{ sysInfoStore.rawUartRemoteAddress || '-' }}</span>
                <AppIcon name="copy" />
              </button>
            </div>
          </div>
        </article>

        <article v-if="loginStore.isLoggedIn" class="card-glass card-hover radio-card">
          <div class="card-section-title">
            <span class="icon-badge warning"><AppIcon name="firmware" /></span>
            <div>
              <h3>{{ t('sysinfo.radioModule') }}</h3>
              <p>{{ t('sysinfo.radioModuleFirmware') }} · {{ t('sysinfo.radioModuleSGTIN') }}</p>
            </div>
          </div>

          <div class="radio-grid">
            <div class="radio-stat">
              <span class="kv-label">{{ t('sysinfo.radioModuleType') }}</span>
              <strong>{{ sysInfoStore.radioModuleType || '-' }}</strong>
            </div>
            <div class="radio-stat">
              <span class="kv-label">{{ t('sysinfo.radioModuleFirmware') }}</span>
              <strong>{{ sysInfoStore.radioModuleFirmwareVersion || '-' }}</strong>
            </div>
            <div class="radio-stat wide">
              <span class="kv-label">{{ t('sysinfo.radioModuleSerial') }}</span>
              <button class="copy-value" :disabled="!sysInfoStore.radioModuleSerial" @click="copyValue(sysInfoStore.radioModuleSerial, t('sysinfo.radioModuleSerial'))">
                <span class="kv-value mono">{{ sysInfoStore.radioModuleSerial || '-' }}</span>
                <AppIcon name="copy" />
              </button>
            </div>
            <div class="radio-stat wide">
              <span class="kv-label">{{ t('sysinfo.radioModuleSGTIN') }}</span>
              <button class="copy-value" :disabled="!sysInfoStore.radioModuleSGTIN" @click="copyValue(sysInfoStore.radioModuleSGTIN, t('sysinfo.radioModuleSGTIN'))">
                <span class="kv-value mono">{{ sysInfoStore.radioModuleSGTIN || '-' }}</span>
                <AppIcon name="copy" />
              </button>
            </div>
            <div class="radio-stat wide">
              <span class="kv-label">{{ t('sysinfo.radioModuleBidCosRadioMAC') }}</span>
              <button class="copy-value" :disabled="!sysInfoStore.radioModuleBidCosRadioMAC" @click="copyValue(sysInfoStore.radioModuleBidCosRadioMAC, t('sysinfo.radioModuleBidCosRadioMAC'))">
                <span class="kv-value mono">{{ sysInfoStore.radioModuleBidCosRadioMAC || '-' }}</span>
                <AppIcon name="copy" />
              </button>
            </div>
            <div class="radio-stat wide">
              <span class="kv-label">{{ t('sysinfo.radioModuleHmIPRadioMAC') }}</span>
              <button class="copy-value" :disabled="!sysInfoStore.radioModuleHmIPRadioMAC" @click="copyValue(sysInfoStore.radioModuleHmIPRadioMAC, t('sysinfo.radioModuleHmIPRadioMAC'))">
                <span class="kv-value mono">{{ sysInfoStore.radioModuleHmIPRadioMAC || '-' }}</span>
                <AppIcon name="copy" />
              </button>
            </div>
          </div>
        </article>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSysInfoStore, useUiStore, useLoginStore } from './stores.js'
import DashboardActivity from './components/DashboardActivity.vue'
import { copyToClipboard } from './composables/useClipboard'

const { t, locale } = useI18n()
const sysInfoStore = useSysInfoStore()
const uiStore = useUiStore()
const loginStore = useLoginStore()
const isLoading = ref(true)
const refreshing = ref(false)
const refreshFailed = ref(false)
const paused = ref(false)
const lastRefresh = ref(null)
const samples = ref([])
const shortcuts = [
  { to: '/diagnostics', icon: 'radio', title: 'nav.diagnostics', description: 'dashboard.diagnosticsHint' },
  { to: '/systemlog', icon: 'logs', title: 'nav.systemlog', description: 'dashboard.logHint' },
  { to: '/updates/firmware', icon: 'firmware', title: 'nav.updates', description: 'dashboard.updatesHint' }
]
const refresh = async () => {
  if (refreshing.value || !mounted) return
  refreshing.value = true
  try {
    await sysInfoStore.update()
    if (!mounted) return
    lastRefresh.value = new Date()
    refreshFailed.value = false
    samples.value = [...samples.value, { time: Date.now(), cpu: Number(sysInfoStore.cpuUsage), memory: Number(sysInfoStore.memoryUsage) }].slice(-60)
  } catch {
    if (mounted) refreshFailed.value = true
  } finally {
    refreshing.value = false
    isLoading.value = false
  }
}
const togglePolling = () => {
  paused.value = !paused.value
  if (paused.value) stopPolling()
  else startPolling()
}

const ethernetStatus = computed(() => {
  if (!sysInfoStore.ethernetConnected) return t('sysinfo.disconnected')
  return `${sysInfoStore.ethernetSpeed} ${t('sysinfo.mbits')} · ${sysInfoStore.ethernetDuplex}`
})

const ethernetSummary = computed(() => {
  if (!sysInfoStore.ethernetConnected) return t('sysinfo.down')
  return `${sysInfoStore.ethernetSpeed}M`
})

const uptimeFormatted = computed(() => {
  const seconds = sysInfoStore.uptimeSeconds || 0
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60

  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m ${secs}s`
  return `${minutes}m ${secs}s`
})

const safePercent = (value) => Math.max(0, Math.min(100, Number(value || 0).toFixed(0)))

const copyValue = async (value, label) => {
  if (!value) return
  // The shared helper is iOS-Safari-safe: it prefers the async Clipboard API
  // on secure contexts and otherwise copies via a contentEditable span +
  // document-level Selection (which iOS honours, unlike a hidden textarea).
  try {
    await copyToClipboard(value)
    uiStore.pushToast({
      type: 'success',
      title: t('common.success'),
      message: t('sysinfo.copied', { label }),
      duration: 2200
    })
  } catch {
    uiStore.pushToast({ type: 'error', title: t('common.error'), message: t('common.copyFailed') })
  }
}

let updateTimer = null
let mounted = true
let pollStarting = false

const startPolling = async () => {
  if (updateTimer || pollStarting || paused.value || document.hidden) return
  pollStarting = true
  await refresh()
  pollStarting = false
  if (!mounted || updateTimer || paused.value || document.hidden) return
  updateTimer = setInterval(refresh, 5000)
}

const stopPolling = () => {
  if (updateTimer) {
    clearInterval(updateTimer)
    updateTimer = null
  }
}

const handleVisibilityChange = () => {
  if (document.hidden) {
    stopPolling()
  } else {
    startPolling()
  }
}

onMounted(() => {
  startPolling()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onBeforeUnmount(() => {
  mounted = false
  stopPolling()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<style scoped>
.dashboard {
  gap: var(--spacing-xl);
}

/* Inline badge showing the raw board-revision ADC voltage. Only renders when
 * boardRevision starts with "Unknown" so a clean detection stays visually
 * quiet. */
.board-sense-hint {
  display: inline-block;
  margin-left: 8px;
  padding: 1px 8px;
  border-radius: var(--radius-pill, 999px);
  background: var(--color-warning-soft);
  color: var(--color-warning-text-strong);
  font-size: var(--fs-2xs);
  font-weight: var(--font-weight-semibold);
  font-family: var(--font-mono);
  cursor: help;
}

.quick-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr));
  gap: var(--space-3);
}

.quick-action {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  text-decoration: none;
  color: inherit;
  padding: 16px 18px;
  min-width: 0;
}

.quick-action strong {
  display: block;
  font-size: var(--fs-sm);
  overflow-wrap: anywhere;
}

.quick-action p {
  margin: 4px 0 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-xs);
  overflow-wrap: anywhere;
}

.metric-value.smaller {
  font-size: var(--fs-lg);
  line-height: 1.2;
}

/* The four summary cards contain different footer controls (progress bar,
   status chip or serial-number chip). Pin each of them to the same baseline so
   the cards read as one row despite their different content lengths. */
.metric-footer {
  margin-top: auto;
}

/* Reserve the same two-line label area for every summary card. This keeps the
   values aligned when a translated label such as "Ethernet connection" wraps
   while shorter labels stay on one line. */
.dashboard .metric-label {
  display: flex;
  align-items: flex-end;
  min-height: 2.5rem;
  line-height: var(--line-height-normal);
}

.copy-value {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  border: none;
  background: transparent;
  color: var(--color-text);
  padding: 0;
  max-width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
  text-align: left;
}

.copy-value:disabled {
  opacity: 0.6;
}

.ipv6-row {
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-1);
}

.ipv6-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: 100%;
  min-width: 0;
}

.radio-card {
  grid-column: 1 / -1;
}

/* Detail cards (System / Network / Radio) always span the full content width
   so long values (uptime, hostnames, IPv6, "Letzter Neustart") have room and
   labels+values stay aligned. Side-by-side layout squeezed them and produced
   ugly wraps — see Korrekturauftrag §3. The summary stat cards above stay on
   the responsive .stats-grid (≤4 per row desktop, 2 tablet, 1 mobile). */
.dashboard .info-grid > article {
  grid-column: 1 / -1;
}

/* Status summary cards: cap at 4 columns on wide viewports (Korrekturauftrag
   says "Desktop: maximal vier Statuskarten pro Reihe"), then collapse 2→1. */
.dashboard .stats-grid {
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
}

@media (min-width: 1280px) {
  .dashboard .stats-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .dashboard .stats-grid {
    grid-template-columns: 1fr;
  }
}

.radio-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
  gap: var(--space-3);
}

.radio-stat {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-lg);
  background: var(--color-surface-2);
  border: 1px solid var(--color-border-light);
  min-width: 0;
}

[data-bs-theme="dark"] .radio-stat {
  background: var(--color-surface-2);
}

.radio-stat.wide {
  grid-column: span 2;
}

.radio-stat strong {
  font-size: var(--fs-md);
  overflow-wrap: anywhere;
}

@media (max-width: 768px) {
  .quick-actions {
    grid-template-columns: 1fr;
  }

  .radio-grid {
    grid-template-columns: 1fr;
  }

  .radio-stat.wide {
    grid-column: auto;
  }
}
</style>
