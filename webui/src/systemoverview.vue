<template>
  <div class="page-shell system-overview-page">
    <section class="page-hero">
      <div class="hero-copy">
        <span class="hero-eyebrow"><AppIcon name="cpu" /> {{ copy.eyebrow }}</span>
        <h1 class="hero-title">{{ copy.title }}</h1>
        <p class="hero-subtitle">{{ copy.subtitle }}</p>
      </div>
      <div class="hero-meta">
        <span class="meta-chip"><AppIcon name="firmware" /> {{ data.idfVersion || '—' }}</span>
        <span class="meta-chip"><AppIcon name="board" /> {{ data.target || 'ESP32' }}</span>
        <span class="meta-chip" :class="data.webui?.valid ? 'success-chip' : 'warning-chip'">
          <AppIcon :name="data.webui?.valid ? 'check' : 'alert'" />
          {{ data.webui?.source || copy.embedded }}
        </span>
      </div>
    </section>

    <div v-if="loading" class="overview-grid">
      <div v-for="index in 6" :key="index" class="overview-card skeleton"></div>
    </div>

    <template v-else>
      <BAlert v-if="error" variant="danger" :model-value="true">{{ error }}</BAlert>

      <section class="overview-grid">
        <article class="overview-card">
          <span class="overview-label">{{ copy.freeRam }}</span>
          <strong>{{ formatBytes(data.freeInternalHeap) }}</strong>
          <small>{{ copy.currentAvailable }}</small>
        </article>
        <article class="overview-card">
          <span class="overview-label">{{ copy.usedRam }}</span>
          <strong>{{ formatBytes(data.usedInternalHeap) }}</strong>
          <small>{{ formatPercent(data.internalHeapUsagePercent) }}</small>
          <div class="usage-track"><span :style="{ width: usageWidth + '%' }"></span></div>
        </article>
        <article class="overview-card">
          <span class="overview-label">{{ copy.totalRam }}</span>
          <strong>{{ formatBytes(data.totalInternalHeap) }}</strong>
          <small>{{ copy.allocatableRam }}</small>
        </article>
        <article class="overview-card">
          <span class="overview-label">{{ copy.minimumHeap }}</span>
          <strong>{{ formatBytes(data.minimumFreeHeap) }}</strong>
          <small>{{ copy.sinceBoot }}</small>
        </article>
        <article class="overview-card">
          <span class="overview-label">{{ copy.largestBlock }}</span>
          <strong>{{ formatBytes(data.largestFreeBlock) }}</strong>
          <small>{{ copy.contiguous }}</small>
        </article>
        <article class="overview-card">
          <span class="overview-label">{{ copy.flash }}</span>
          <strong>{{ formatBytes(data.flashBytes) }}</strong>
          <small>{{ copy.physicalFlash }}</small>
        </article>
      </section>

      <section class="detail-grid">
        <article class="detail-card">
          <div class="detail-heading">
            <span class="icon-badge soft"><AppIcon name="cpu" /></span>
            <div><h2>{{ copy.runtime }}</h2><p>{{ copy.runtimeHint }}</p></div>
          </div>
          <div class="kv-list">
            <div class="kv-row"><span>{{ copy.idf }}</span><strong class="mono">{{ data.idfVersion || '—' }}</strong></div>
            <div class="kv-row"><span>{{ copy.target }}</span><strong>{{ data.target || '—' }}</strong></div>
            <div class="kv-row"><span>{{ copy.cores }}</span><strong>{{ data.chipCores ?? '—' }}</strong></div>
            <div class="kv-row"><span>{{ copy.chipRevision }}</span><strong>{{ data.chipRevision ?? '—' }}</strong></div>
            <div class="kv-row">
              <span>{{ copy.resetReason }}</span>
              <strong class="reset-reason-cell">
                {{ data.resetReasonText || data.resetReason || '—' }}
                <span v-if="resetClass" class="meta-chip" :class="resetClass.tone">{{ resetClass.label }}</span>
              </strong>
            </div>
            <div class="kv-row"><span>{{ copy.psram }}</span><strong>{{ data.psramAvailable ? copy.available : copy.notAvailable }}</strong></div>
            <div v-if="data.psramAvailable" class="kv-row"><span>{{ copy.psramTotal }}</span><strong>{{ formatBytes(data.totalPsram) }}</strong></div>
            <div v-if="data.psramAvailable" class="kv-row"><span>{{ copy.psramFree }}</span><strong>{{ formatBytes(data.freePsram) }}</strong></div>
          </div>
        </article>

        <article class="detail-card">
          <div class="detail-heading">
            <span class="icon-badge warning"><AppIcon name="firmware" /></span>
            <div><h2>{{ copy.partitions }}</h2><p>{{ copy.partitionsHint }}</p></div>
          </div>
          <div class="kv-list">
            <div class="kv-row"><span>{{ copy.runningPartition }}</span><strong class="mono">{{ data.runningPartition || '—' }}</strong></div>
            <div class="kv-row"><span>{{ copy.runningSize }}</span><strong>{{ formatBytes(data.runningPartitionSize) }}</strong></div>
            <div class="kv-row"><span>{{ copy.nextPartition }}</span><strong class="mono">{{ data.nextUpdatePartition || '—' }}</strong></div>
            <div class="kv-row"><span>{{ copy.nextSize }}</span><strong>{{ formatBytes(data.nextUpdatePartitionSize) }}</strong></div>
          </div>
        </article>

        <article class="detail-card">
          <div class="detail-heading">
            <span class="icon-badge info"><AppIcon name="globe" /></span>
            <div><h2>{{ copy.webui }}</h2><p>{{ copy.webuiHint }}</p></div>
          </div>
          <div class="kv-list">
            <div class="kv-row"><span>{{ copy.source }}</span><strong>{{ data.webui?.source || copy.embedded }}</strong></div>
            <div class="kv-row"><span>{{ copy.version }}</span><strong class="mono">{{ data.webui?.version || copy.embedded }}</strong></div>
            <div class="kv-row"><span>{{ copy.partitionSize }}</span><strong>{{ formatBytes(data.webui?.partitionBytes) }}</strong></div>
            <div class="kv-row"><span>{{ copy.used }}</span><strong>{{ formatBytes(data.webui?.usedBytes) }}</strong></div>
          </div>
        </article>

        <article class="detail-card">
          <div class="detail-heading">
            <span class="icon-badge success"><AppIcon name="logs" /></span>
            <div><h2>{{ copy.logs }}</h2><p>{{ copy.logsHint }}</p></div>
          </div>
          <div class="kv-list">
            <div class="kv-row"><span>{{ copy.capture }}</span><strong>{{ data.logs?.enabled ? copy.active : copy.inactive }}</strong></div>
            <div class="kv-row"><span>{{ copy.bufferSize }}</span><strong>{{ formatBytes(data.logs?.bufferBytes) }}</strong></div>
            <div class="kv-row"><span>{{ copy.availableLogs }}</span><strong>{{ formatBytes(data.logs?.availableBytes) }}</strong></div>
            <div class="kv-row"><span>{{ copy.totalStream }}</span><strong>{{ formatBytes(data.logs?.totalWritten) }}</strong></div>
            <div class="kv-row"><span>{{ copy.subscribers }}</span><strong>{{ data.logs?.subscribers ?? 0 }}</strong></div>
            <div class="kv-row"><span>{{ copy.crashTail }}</span><strong :class="data.logs?.crashTailAvailable ? 'warning-text' : ''">{{ data.logs?.crashTailAvailable ? copy.available : copy.notAvailable }}</strong></div>
          </div>
        </article>
      </section>

      <BAlert variant="info" :model-value="true">
        {{ copy.onDemandHint }}
        <a href="/recovery">{{ copy.openRecovery }}</a>
      </BAlert>

      <div class="action-row">
        <BButton variant="outline-primary" :disabled="loading" @click="loadOverview">
          <AppIcon name="refresh" /> {{ copy.refresh }}
        </BButton>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import axios from 'axios'

const { locale } = useI18n()

// Local translations (only de + en are defined; other locales fall back to en).
// Kept local to avoid bloating the SPIFFS locale bundles — see i18n revert note.
const translations = {
  de: {
    eyebrow: 'Diagnose',
    title: 'Systemübersicht',
    subtitle: 'RAM, Flash, Partitionen, Logs und aktive Weboberfläche auf einen Blick.',
    webui: 'WebUI',
    embedded: 'embedded',
    errorUnavailable: 'Systemübersicht nicht verfügbar',
    freeRam: 'RAM frei',
    usedRam: 'RAM belegt',
    totalRam: 'RAM gesamt',
    minimumHeap: 'RAM-Minimum',
    largestBlock: 'Größter Block',
    flash: 'Flash',
    currentAvailable: 'Aktuell verfügbar',
    allocatableRam: 'Vom Heap nutzbarer interner RAM',
    sinceBoot: 'Niedrigster Wert seit Start',
    contiguous: 'Größte zusammenhängende Allokation',
    physicalFlash: 'Erkannter Flash-Speicher',
    runtime: 'Laufzeitumgebung',
    runtimeHint: 'ESP-IDF, Hardware und letzter Neustart',
    idf: 'ESP-IDF',
    target: 'Zielplattform',
    cores: 'CPU-Kerne',
    chipRevision: 'Chip-Revision',
    resetReason: 'Letzter Resetgrund',
    resetBadgeTcpip: 'Netzwerk-Stillstand',
    resetBadgeNetwdt: 'Netzwerk-Wächter',
    resetBadgeWatchdog: 'Watchdog',
    psram: 'PSRAM',
    psramTotal: 'PSRAM gesamt',
    psramFree: 'PSRAM frei',
    partitions: 'OTA-Partitionen',
    partitionsHint: 'Aktive und nächste Firmware-Partition',
    runningPartition: 'Aktiv',
    runningSize: 'Aktive Größe',
    nextPartition: 'Nächstes Update',
    nextSize: 'Update-Größe',
    webuiHint: 'Quelle und Speicher des New Designs',
    source: 'Quelle',
    version: 'Version',
    partitionSize: 'Partitionsgröße',
    used: 'Belegt',
    logs: 'Log-Puffer',
    logsHint: 'Speicher, Crash-Tail und aktive Live-Streams',
    capture: 'Aufzeichnung',
    active: 'Aktiv',
    inactive: 'Inaktiv',
    bufferSize: 'Puffergröße',
    availableLogs: 'Gespeicherte Logs',
    totalStream: 'Gesamt geschrieben',
    subscribers: 'Subscriber',
    crashTail: 'Crash-Tail',
    available: 'Vorhanden',
    notAvailable: 'Nicht vorhanden',
    onDemandHint: 'Alle Werte werden nur beim Öffnen oder manuellen Aktualisieren gelesen. Die unabhängige Notfallseite ist erreichbar unter',
    openRecovery: 'Notfallseite öffnen',
    refresh: 'Aktualisieren'
  },
  en: {
    eyebrow: 'Diagnostics',
    title: 'System Overview',
    subtitle: 'RAM, flash, partitions, logs and the active web interface at a glance.',
    webui: 'WebUI',
    embedded: 'embedded',
    errorUnavailable: 'System overview unavailable',
    freeRam: 'Free RAM',
    usedRam: 'Used RAM',
    totalRam: 'Total RAM',
    minimumHeap: 'RAM minimum',
    largestBlock: 'Largest block',
    flash: 'Flash',
    currentAvailable: 'Currently available',
    allocatableRam: 'Internal RAM available to the heap',
    sinceBoot: 'Lowest value since boot',
    contiguous: 'Largest contiguous allocation',
    physicalFlash: 'Detected flash storage',
    runtime: 'Runtime',
    runtimeHint: 'ESP-IDF, hardware and last restart',
    idf: 'ESP-IDF',
    target: 'Target',
    cores: 'CPU cores',
    chipRevision: 'Chip revision',
    resetReason: 'Last reset reason',
    resetBadgeTcpip: 'Network stall',
    resetBadgeNetwdt: 'Network watchdog',
    resetBadgeWatchdog: 'Watchdog',
    psram: 'PSRAM',
    psramTotal: 'Total PSRAM',
    psramFree: 'Free PSRAM',
    partitions: 'OTA partitions',
    partitionsHint: 'Running and next firmware partition',
    runningPartition: 'Running',
    runningSize: 'Running size',
    nextPartition: 'Next update',
    nextSize: 'Update size',
    webuiHint: 'New Design source and storage',
    source: 'Source',
    version: 'Version',
    partitionSize: 'Partition size',
    used: 'Used',
    logs: 'Log buffer',
    logsHint: 'Memory, crash tail and active live streams',
    capture: 'Capture',
    active: 'Active',
    inactive: 'Inactive',
    bufferSize: 'Buffer size',
    availableLogs: 'Buffered logs',
    totalStream: 'Total written',
    subscribers: 'Subscribers',
    crashTail: 'Crash tail',
    available: 'Available',
    notAvailable: 'Not available',
    onDemandHint: 'All values are read only when this page is opened or manually refreshed. The independent emergency page is available at',
    openRecovery: 'Open recovery page',
    refresh: 'Refresh'
  }
}

const copy = computed(() => translations[locale.value] || translations.en)

const loading = ref(true)
const error = ref('')
const data = ref({ webui: {}, logs: {} })

const usageWidth = computed(() => Math.min(100, Math.max(0, Number(data.value.internalHeapUsagePercent) || 0)))

// Classifies the last reset reason so the new self-healing diagnostics
// (firmware 2.2.7-Beta.6+) are recognizable at a glance: 'tcpip stalled'
// means the lwIP receive path died and the device recovered itself,
// 'net watchdog' a link-layer failure. Older firmwares without these
// texts simply show no badge.
const resetClass = computed(() => {
  const t = String(data.value.resetReasonText || data.value.resetReason || '')
  if (t.includes('tcpip stalled')) return { tone: 'danger-chip', label: copy.value.resetBadgeTcpip }
  if (t.includes('net watchdog')) return { tone: 'warning-chip', label: copy.value.resetBadgeNetwdt }
  if (/watchdog/i.test(t)) return { tone: 'warning-chip', label: copy.value.resetBadgeWatchdog }
  return null
})

const formatBytes = (value) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  const bytes = Number(value)
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

const formatPercent = (value) => `${(Number(value) || 0).toFixed(1)} %`

const loadOverview = async () => {
  loading.value = true
  error.value = ''
  try {
    const response = await axios.get('/api/system/overview', { timeout: 8000 })
    data.value = response.data || { webui: {}, logs: {} }
  } catch (requestError) {
    const responseData = requestError.response?.data
    error.value = responseData?.error
      || (typeof responseData === 'string' ? responseData : '')
      || requestError.message
      || copy.value.errorUnavailable
  } finally {
    loading.value = false
  }
}

onMounted(loadOverview)
</script>

<style scoped>
.system-overview-page { display: flex; flex-direction: column; gap: var(--section-gap); }
.success-chip { color: var(--color-success-text); }
.warning-chip, .warning-text { color: var(--color-warning-text); }
.danger-chip { color: var(--color-danger-text); }
.reset-reason-cell { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }
.overview-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-4); }
.overview-card, .detail-card { border: 1px solid var(--color-border-light); background: var(--color-surface); box-shadow: var(--shadow-md); }
.overview-card { min-height: 135px; border-radius: var(--radius-lg); padding: var(--card-padding); display: flex; flex-direction: column; gap: var(--space-2); }
.overview-card strong { font-size: var(--fs-2xl); font-weight: var(--font-weight-bold); }
.overview-card small, .overview-label { color: var(--color-text-secondary); }
.overview-label { font-size: var(--fs-2xs); text-transform: uppercase; letter-spacing: .08em; font-weight: var(--font-weight-heavy); }
.usage-track { height: 6px; border-radius: var(--radius-full); background: var(--color-border-light); overflow: hidden; margin-top: auto; }
.usage-track span { display: block; height: 100%; background: var(--color-primary); }
.detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-4); }
.detail-card { border-radius: var(--radius-xl); padding: var(--card-padding); min-width: 0; }
.detail-heading { display: flex; gap: var(--space-3); align-items: flex-start; margin-bottom: 18px; }
.detail-heading h2 { margin: 0; font-size: var(--fs-lg); font-weight: var(--font-weight-semibold); }
.detail-heading p { margin: 3px 0 0; color: var(--color-text-secondary); font-size: var(--fs-xs); }
.kv-list { display: flex; flex-direction: column; }
.kv-row { display: flex; justify-content: space-between; gap: 14px; padding: 11px 0; border-bottom: 1px solid var(--color-border-light); }
.kv-row:last-child { border-bottom: 0; }
.kv-row span { color: var(--color-text-secondary); }
.kv-row strong { text-align: right; overflow-wrap: anywhere; font-weight: var(--font-weight-medium); }
/* Technical identifiers use the same UI typeface as surrounding values. */
.mono { font-family: inherit; }
.action-row { display: flex; justify-content: flex-end; }
.skeleton { min-height: 135px; animation: pulse 1.4s ease-in-out infinite; }
@keyframes pulse { 0%,100% { opacity: .45; } 50% { opacity: .8; } }
@media (max-width: 1000px) { .overview-grid, .detail-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 700px) { .overview-grid, .detail-grid { grid-template-columns: 1fr; } }
@media (max-width: 560px) { .kv-row { flex-direction: column; gap: var(--space-1); } .kv-row strong { text-align: left; } }
</style>
