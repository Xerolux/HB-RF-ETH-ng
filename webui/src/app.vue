<template>
  <div id="app" class="newdesign-shell" :class="{ 'bare-layout': isBareLayout }">
    <!-- Bare layout: full-screen pages (login) render standalone, no shell. -->
    <main v-if="isBareLayout" class="bare-main">
      <RouterView v-slot="{ Component }">
        <Transition name="page" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </main>

    <!-- Full app shell: sidebar header + content + footer. -->
    <div v-else class="app-container">
      <NewDesignHeader />
      <main class="main-content">
        <BAlert
          v-if="webUiCompatibilityWarning"
          variant="danger"
          :model-value="true"
          class="webui-compatibility-warning"
          data-testid="webui-compatibility-warning"
        >
          <div class="compatibility-warning-content">
            <AppIcon name="shield" />
            <div class="compatibility-warning-copy">
              <strong>{{ t('webuiUpdate.compatibilityWarningTitle') }}</strong>
              <span>{{ webUiCompatibilityWarning }}</span>
            </div>
            <RouterLink class="btn btn-danger compatibility-warning-action" to="/updates/webui">
              {{ t('webuiUpdate.compatibilityWarningAction') }}
            </RouterLink>
          </div>
        </BAlert>
        <RouterView v-slot="{ Component }">
          <Transition name="page" mode="out-in">
            <component :is="Component" />
          </Transition>
        </RouterView>
      </main>
      <footer class="app-footer">
        <div class="footer-content">
          <small class="text-muted">{{ t('app.footerCopyright', { version: sysInfoStore.currentVersion || '...' }) }} · WebUI v{{ webUiVersion }}</small>
          <div class="footer-actions">
            <a
              class="follow-x-btn"
              href="https://x.com/Xerolux"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="t('app.followOnX')"
              :title="t('app.followOnX')"
            >
              <AppIcon name="xSocial" />
              <span>{{ t('app.followOnX') }}</span>
            </a>
            <button class="sponsor-btn" @click="showSponsorModal = true">
              <AppIcon name="support" /> {{ t('app.sponsor') }}
            </button>
          </div>
        </div>
      </footer>
    </div>

    <!-- Restart countdown overlay (from the restart UI store) + global overlays
         live OUTSIDE the layout branch so they work in both layouts: an OTA-
         success can land on the login page after reboot, toasts and the
         restart countdown may fire regardless of which page is active. -->
    <div v-if="restartUiStore.visible" class="countdown-overlay restart-countdown-overlay" :data-phase="restartUiStore.phase">
      <div class="countdown-card">
        <div class="spinner-container">
          <div class="spinner-ring"></div>
          <div class="spinner-icon"><AppIcon name="refresh" /></div>
        </div>
        <div v-if="restartUiStore.phaseTotal > 1 && restartUiStore.phase !== 'waiting'" class="countdown-phase">
          <span>{{ restartUiStore.phaseIndex }}/{{ restartUiStore.phaseTotal }}</span>
        </div>
        <h2 class="countdown-title">{{ restartCountdownTitle }}</h2>
        <div v-if="restartUiStore.phase === 'waiting'" class="countdown-elapsed" data-testid="restart-waiting">{{ restartWaitElapsed }}</div>
        <div v-else class="countdown-value">{{ restartUiStore.countdown }}</div>
        <p class="countdown-text">{{ restartCountdownText }}</p>
        <div class="progress-track">
          <div
            class="progress-fill"
            :class="{ 'progress-fill--indeterminate': restartCountdownIndeterminate }"
            :style="restartCountdownProgressStyle"
          ></div>
        </div>
        <button
          v-if="restartUiStore.phase === 'waiting' && restartUiStore.gaveUp"
          type="button"
          class="btn btn-primary countdown-reload"
          data-testid="restart-reload"
          @click="restartUiStore.reload()"
        >
          {{ t('firmware.reloadPage') }}
        </button>
      </div>
    </div>

    <AppToastContainer />
    <SponsorModal v-model="showSponsorModal" />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import axios from 'axios'
import { useLoginStore, useRestartUiStore, useSysInfoStore, RESTART_WAIT_HINT_AFTER_S, RESTART_WAIT_MAX_S } from './stores.js'
import NewDesignHeader from './components/NewDesignHeader.vue'
import SponsorModal from './components/SponsorModal.vue'
import AppToastContainer from './components/AppToastContainer.vue'

const { t } = useI18n()
const route = useRoute()
const loginStore = useLoginStore()
const sysInfoStore = useSysInfoStore()
const restartUiStore = useRestartUiStore()
const showSponsorModal = ref(false)
const webUiVersion = ref(typeof __WEBUI_VERSION__ !== 'undefined' ? __WEBUI_VERSION__ : 'unbekannt')
const webUiStatus = ref({
  version: '',
  effectiveVersion: '',
  compatibilityStatus: 'unknown',
  apiVersion: 0,
  supportedApiVersion: 0,
  minFirmwareVersion: '',
  firmwareVersion: ''
})
const pageTitle = computed(() => `${sysInfoStore.hostname || 'HB-RF-ETH-ng'} - HB-RF-ETH-ng`)
// Routes flagged meta.bareLayout (currently /login) render without the app
// shell — standalone full-screen page instead of sidebar + content + footer.
// (Replaces the older isLoginScreen approach: meta.bareLayout is generic and
// declared on the route, not hard-coded to /login here.)
const isBareLayout = computed(() => !!route.meta.bareLayout)
// Restart-countdown overlay computeds (driven by the restart UI store). The
// overlay is rendered below for every layout. After the countdown the store
// switches to the "waiting" phase: it asks the device until it is back and
// reloads only then, so a slow restart no longer ends on the browser's
// "unreachable" page (issue #538).
const restartCountdownTitle = computed(() => {
  if (restartUiStore.phase === 'waiting') return t('firmware.restartWaitingTitle')
  return restartUiStore.phase === 'sync'
    ? t('settings.flashPause')
    : t('firmware.restarting')
})
const restartCountdownText = computed(() => {
  if (restartUiStore.phase === 'waiting') {
    if (restartUiStore.gaveUp) {
      return t('firmware.restartWaitingGaveUp', { minutes: RESTART_WAIT_MAX_S / 60 })
    }
    if (restartUiStore.waitedSeconds >= RESTART_WAIT_HINT_AFTER_S) {
      return t('firmware.restartWaitingSilent', { seconds: restartUiStore.waitedSeconds })
    }
    return t('firmware.restartWaitingText')
  }
  // The sync-phase hint names the same duration the overlay is counting down,
  // so text and counter can never drift apart again.
  return restartUiStore.phase === 'sync'
    ? t('firmware.restartFlashPauseHint', { seconds: restartUiStore.phaseDuration })
    : t('firmware.restartingText')
})
// While the device is asked no total is known and the bar keeps moving; once
// the overlay gives up, the wait is over and the bar simply reads "done".
const restartCountdownIndeterminate = computed(() => (
  restartUiStore.phase === 'waiting' && !restartUiStore.gaveUp
))
const restartCountdownProgressStyle = computed(() => {
  if (restartCountdownIndeterminate.value) return {}
  if (restartUiStore.phase === 'waiting') return { width: '100%' }
  const duration = Math.max(restartUiStore.phaseDuration, 1)
  const elapsed = Math.min(100, Math.max(0, ((duration - restartUiStore.countdown) / duration) * 100))
  return { width: elapsed + '%' }
})
const restartWaitElapsed = computed(() => {
  const seconds = restartUiStore.waitedSeconds
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
})
const webUiCompatibilityWarning = computed(() => {
  const status = webUiStatus.value || {}
  switch (status.compatibilityStatus) {
    case 'api_mismatch':
      return t('webuiUpdate.compatibilityWarningApi', {
        version: status.version || t('webuiUpdate.unknownVersion'),
        required: status.apiVersion || '—',
        supported: status.supportedApiVersion || '—'
      })
    case 'firmware_too_old':
      return t('webuiUpdate.compatibilityWarningFirmware', {
        version: status.version || t('webuiUpdate.unknownVersion'),
        minimum: status.minFirmwareVersion || '—',
        current: status.firmwareVersion || sysInfoStore.currentVersion || '—'
      })
    case 'manifest_invalid':
    case 'invalid_metadata':
    case 'image_invalid':
      return t('webuiUpdate.compatibilityWarningInvalid')
    default:
      return ''
  }
})

const loadWebUiStatus = async () => {
  if (!loginStore.isLoggedIn) return
  try {
    const response = await axios.get('/api/webui/status', {
      timeout: 5000,
      silent: true,
      params: { t: Date.now() }
    })
    applyWebUiStatus(response.data)
  } catch {
    // The compatibility banner is diagnostic, not a reason to interrupt
    // normal navigation when the device is rebooting or temporarily busy.
  }
}

const applyWebUiStatus = (nextStatus) => {
  if (!nextStatus || typeof nextStatus !== 'object') return
  webUiStatus.value = { ...webUiStatus.value, ...nextStatus }
  webUiVersion.value =
    nextStatus.effectiveVersion || nextStatus.version || webUiVersion.value
}

const handleWebUiStatusChanged = (event) => {
  applyWebUiStatus(event.detail)
}

// Idle timeout is handled globally in main.js via the login store's
// activity tracking (5-minute timeout with cross-tab sync via localStorage).

watch(pageTitle, (title) => {
  document.title = title
}, { immediate: true })

watch(() => loginStore.isLoggedIn, (loggedIn) => {
  if (loggedIn) loadWebUiStatus()
}, { immediate: true })

// Note: the `newdesign-active` body class is owned exclusively by the
// experimental store (useExperimentalStore.applyDesignClass) + an inline
// script in index.html for FOUC prevention. Do NOT toggle it here — a
// duplicate watcher previously disagreed with the store on which element
// holds the class (<html> vs <body>) and caused the toggle to feel flaky.

onMounted(() => {
  window.addEventListener('webui-status-changed', handleWebUiStatusChanged)

  sysInfoStore.update().catch((error) => {
    console.warn('Failed to load system info on app mount:', error.response?.status || error.message)
  })

})

onUnmounted(() => {
  window.removeEventListener('webui-status-changed', handleWebUiStatusChanged)
})
</script>

<style scoped>
#app {
  /* dvh accounts for the iOS Safari dynamic toolbar; vh is the fallback. */
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

/* Bare layout (login): full-viewport standalone page, no shell. */
.bare-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  min-height: 100dvh;
  width: 100%;
  min-width: 0;
}

.app-container {
  max-width: min(1080px, 94vw);
  width: 100%;
  margin: 0 auto;
  padding: var(--spacing-md);
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.newdesign-shell .app-container {
  max-width: none;
  margin: 0;
  padding: 0;
}

.webui-compatibility-warning {
  margin-bottom: var(--space-4);
  border-width: 2px;
}

.compatibility-warning-content {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.compatibility-warning-content > svg {
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
}

.compatibility-warning-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.compatibility-warning-action {
  flex: 0 0 auto;
  white-space: nowrap;
}

@media (max-width: 700px) {
  .compatibility-warning-content {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .compatibility-warning-copy {
    flex-basis: calc(100% - 40px);
  }

  .compatibility-warning-action {
    width: 100%;
  }
}

@media (min-width: 768px) {
  .app-container {
    padding: var(--spacing-lg);
  }
}

@media (max-width: 480px) {
  .app-container {
    padding: var(--spacing-sm);
  }
}

/* Safe area padding for notch devices */
@supports (padding: env(safe-area-inset-left)) {
  .app-container {
    padding-left: max(var(--spacing-sm), env(safe-area-inset-left));
    padding-right: max(var(--spacing-sm), env(safe-area-inset-right));
  }
}

.main-content {
  flex: 1;
  margin-bottom: var(--spacing-lg);
  /* Prevent content from overflowing horizontally on mobile */
  overflow-x: hidden;
  min-width: 0;
}

.newdesign-shell .main-content {
  min-height: 100vh;
  min-height: 100dvh;
  margin-bottom: 0;
  padding: var(--newdesign-content-top) var(--newdesign-content-gap) var(--newdesign-content-gap) var(--newdesign-sidebar-width);
}

@media (max-width: 991px) {
  .newdesign-shell .main-content {
    padding: var(--newdesign-content-top-mobile) var(--space-2) var(--space-5);
  }
}

@media (max-width: 768px) {
  .main-content {
    margin-bottom: var(--spacing-md);
  }
}

.app-footer {
  padding: var(--spacing-lg) 0 var(--spacing-xl);
  /* border-top: 1px solid var(--color-border); */ /* Cleaner look without border */
  margin-top: auto;
}

.newdesign-shell .app-footer {
  padding: var(--space-2) var(--newdesign-content-gap) var(--space-4) var(--newdesign-sidebar-width);
  margin-top: 0;
}

@media (max-width: 991px) {
  .newdesign-shell .app-footer {
    padding: var(--space-2) var(--space-2) var(--space-4);
  }
}

@media (max-width: 768px) {
  .app-footer {
    padding: var(--spacing-md) 0 var(--spacing-lg);
  }
}

.footer-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacing-md);
  min-width: 0;
  text-align: center;
}

.sponsor-btn {
  background: var(--color-surface);
  border: 1px solid var(--color-border-light);
  padding: var(--space-2) var(--card-padding);
  border-radius: var(--radius-full);
  font-size: var(--fs-xs);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  box-shadow: var(--shadow-sm);
  max-width: 100%;
  white-space: normal;
}

.sponsor-btn:hover {
  background: var(--color-danger-soft);
  color: var(--color-danger-text);
  border-color: var(--color-danger);
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

.newdesign-shell .sponsor-btn {
  border-radius: var(--radius-sm);
  background: transparent;
  box-shadow: none;
}

/* Action row: holds the X follow link + sponsor button side-by-side */
.footer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-sm);
  max-width: 100%;
  min-width: 0;
}

/* X / Twitter follow button — visually distinct from the sponsor button
 * (dark, neutral chip) so users immediately recognise it as an outgoing
 * social link instead of an in-app action. */
.follow-x-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-full);
  background: #000;
  color: #fff;
  border: 1px solid #000;
  font-size: var(--fs-xs);
  font-weight: var(--font-weight-semibold);
  text-decoration: none;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: var(--shadow-sm);
  max-width: 100%;
  white-space: normal;
}

.follow-x-btn:hover {
  background: #1a1a1a;
  color: #fff;
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

.follow-x-btn .app-icon {
  width: 16px;
  height: 16px;
}

.newdesign-shell .follow-x-btn {
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  border-color: var(--color-border-light);
  box-shadow: none;
}

.newdesign-shell .follow-x-btn:hover {
  background: var(--color-bg);
  color: var(--color-text);
  border-color: var(--color-border);
  transform: none;
  box-shadow: none;
}

.expired-prompt-body {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-2) 0;
  min-width: 0;
}

.expired-prompt-icon {
  width: 52px;
  height: 52px;
  flex: 0 0 auto;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--color-primary), var(--color-primary-strong));
  color: #fff;
}

.expired-prompt-text {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--fs-sm);
  line-height: 1.5;
  min-width: 0;
  overflow-wrap: anywhere;
}

.countdown-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  backdrop-filter: blur(8px);
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--spacing-md);
}

.countdown-card {
  text-align: center;
  color: white;
  width: min(92vw, 420px);
  padding: var(--spacing-xl);
  border-radius: var(--radius-lg);
  background: rgba(15, 23, 42, 0.42);
}

.spinner-container {
  position: relative;
  width: 80px;
  height: 80px;
  margin: 0 auto var(--spacing-lg);
}

.spinner-ring {
  position: absolute;
  inset: 0;
  border: 4px solid rgba(255, 255, 255, 0.1);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

.spinner-icon {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: var(--fs-3xl);
  color: white;
  display: inline-flex;
}

.countdown-value {
  font-size: var(--fs-3xl);
  line-height: 1;
  font-weight: var(--font-weight-heavy);
  margin: var(--spacing-md) 0;
}

.countdown-phase {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.16);
  color: white;
  font-weight: var(--font-weight-bold);
  margin-bottom: var(--spacing-sm);
}

.countdown-title {
  margin: 0;
  color: white;
}

.countdown-text {
  color: rgba(255, 255, 255, 0.82);
  margin-bottom: var(--spacing-lg);
}

.progress-track {
  width: 100%;
  height: 6px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.16);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: white;
  transition: width 0.3s ease;
}

.countdown-elapsed {
  font-size: var(--fs-xl);
  line-height: 1;
  font-weight: var(--font-weight-heavy);
  font-variant-numeric: tabular-nums;
  margin: var(--spacing-md) 0;
}

/* Waiting for the device: no total is known, so the bar keeps sweeping. The
   60% wide bar never leaves the track (more than a third stays visible at
   either end), so the overlay never looks frozen between sweeps. */
.progress-fill--indeterminate {
  width: 60%;
  animation: countdown-slide 1.3s ease-in-out infinite alternate;
}

.countdown-reload {
  margin-top: var(--spacing-lg);
}

@keyframes countdown-slide {
  from {
    transform: translateX(-40%);
  }
  to {
    transform: translateX(70%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .progress-fill--indeterminate {
    animation: none;
    width: 100%;
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.newdesign-shell .restart-countdown-overlay .spinner-container {
  border: none !important;
  background: transparent !important;
  box-shadow: none !important;
}

@media (max-width: 480px) {
  .expired-prompt-body {
    align-items: flex-start;
    flex-direction: column;
  }

  .footer-actions,
  .follow-x-btn,
  .sponsor-btn {
    width: 100%;
    justify-content: center;
  }
}
</style>
