import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import axios from 'axios'
import { useLoginStore, useThemeStore, useUiStore, IDLE_TIMEOUT_STORAGE_KEY } from './stores.js'

import './styles/bootstrap.scss'

// Current New Design system
import './styles/main.css'

import App from './app.vue'
import Home from './home.vue'
import Settings from './settings.vue'
import UpdatesPage from './updates.vue'
import FirmwareUpdate from './firmwareupdate.vue'
import WebUIUpdate from './webuiupdate.vue'
import Login from './login.vue'
import ChangePassword from './change-password.vue'
import About from './about.vue'
import Monitoring from './monitoring.vue'
import SystemLog from './systemlog.vue'
import SystemOverview from './systemoverview.vue'
import Diagnostics from './diagnostics.vue'
import ThemeSettings from './theme.vue'
import AppIcon from './components/AppIcon.vue'

// Router
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: Home },
    { path: '/settings', component: Settings, meta: { requiresAuth: true } },
    // Firmware + WebUI merged under /updates (Korrekturauftrag §6). Legacy
    // /firmware and /webui URLs redirect to the matching sub-tab so existing
    // bookmarks and the update-banner CTA keep working.
    {
      path: '/updates',
      component: UpdatesPage,
      meta: { requiresAuth: true },
      children: [
        { path: '', redirect: '/updates/firmware' },
        { path: 'firmware', component: FirmwareUpdate },
        { path: 'webui', component: WebUIUpdate }
      ]
    },
    { path: '/firmware', redirect: '/updates/firmware' },
    { path: '/webui', redirect: '/updates/webui' },
    { path: '/monitoring', component: Monitoring, meta: { requiresAuth: true } },
    { path: '/systemlog', component: SystemLog, meta: { requiresAuth: true } },
    { path: '/system-overview', component: SystemOverview, meta: { requiresAuth: true } },
    { path: '/diagnostics', component: Diagnostics, meta: { requiresAuth: true } },
    { path: '/theme', component: ThemeSettings, meta: { requiresAuth: true } },
    { path: '/change-password', component: ChangePassword, meta: { requiresAuth: true } },
    { path: '/about', component: About },
    // bareLayout: rendered WITHOUT the app shell (no sidebar header, no footer).
    { path: '/login', component: Login, meta: { bareLayout: true } },
  ]
})

// Create I18n instance
import { i18n, initialLocale, changeLocale } from './i18n.js'

const translate = (key, params) => i18n.global.t(key, params)

// Axios interceptors
// The session token is a device credential and belongs on same-origin requests
// only. Release notes come from GitHub Pages, which rejects the CORS preflight
// an Authorization header forces - attaching it there never protected anything
// and made the changelog view fail on every real device.
const isSameOrigin = url => {
  try {
    return new URL(url, window.location.href).origin === window.location.origin
  } catch {
    return false
  }
}

axios.interceptors.request.use(
  request => {
    const loginStore = useLoginStore()
    if (loginStore.isLoggedIn && isSameOrigin(request.url)) {
      request.headers['Authorization'] = 'Token ' + loginStore.token
    }
    if (!request.timeout) {
      request.timeout = 10000
    }
    return request
  },
  error => Promise.reject(error)
)

axios.interceptors.response.use(
  response => response,
  error => {
    const uiStore = useUiStore()
    const loginStore = useLoginStore()
    const silent = error.config?.silent === true

    if (error.response) {
      if (error.response.status === 401) {
        // A 401 always invalidates the session. Polling paths request `silent`
        // to avoid toast floods, not to hide an expired session: after a
        // firmware restart the session tokens are gone, and silent pollers
        // would otherwise keep showing stale data forever instead of
        // redirecting to the login page.
        if (loginStore.isLoggedIn) {
          loginStore.logout()
        }
        if (router.currentRoute.value.path !== '/login') {
          // Keep the page so the next login returns to it (the guard already
          // does this for the idle-timeout and not-logged-in cases).
          router.push({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
        }
      }
      else if (error.response.status >= 500 && !silent) {
        uiStore.pushToast({
          type: 'error',
          title: translate('common.network.serverErrorTitle'),
          message: translate('common.network.serverError', { status: error.response.status }),
          duration: 5000
        })
      }
    } else if (error.code === 'ECONNABORTED') {
      if (!silent) {
        uiStore.pushToast({
          type: 'warning',
          title: translate('common.network.timeoutTitle'),
          message: translate('common.network.timeout'),
          duration: 4000
        })
      }
    } else if (!error.response) {
      if (!silent) {
        uiStore.pushToast({
          type: 'error',
          title: translate('common.network.connectionErrorTitle'),
          message: translate('common.network.connectionError'),
          duration: 5000
        })
      }
    }

    return Promise.reject(error)
  }
)

// Router guard (return-based: `next()` is deprecated since vue-router 4)
router.beforeEach((to) => {
  const loginStore = useLoginStore()

  if (loginStore.isLoggedIn && loginStore.checkActivity()) {
    return {
      path: '/login',
      query: { redirect: to.fullPath }
    }
  }

  if (to.matched.some(r => r.meta.requiresAuth)) {
    if (!loginStore.isLoggedIn) {
      return {
        path: '/login',
        query: { redirect: to.fullPath }
      }
    }

    if (!loginStore.passwordChanged && to.path !== '/change-password') {
      return { path: '/change-password' }
    }
  }
})

// Lightweight Bootstrap-compatible Vue components
import {
  BAlert, BButton, BCard, BForm, BFormGroup, BFormInput,
  BFormInvalidFeedback, BFormSelect, BFormSelectOption, BModal
} from './components/BootstrapLite.js'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.use(i18n)

app.component('BAlert', BAlert)
app.component('BButton', BButton)
app.component('BCard', BCard)
app.component('BForm', BForm)
app.component('BFormGroup', BFormGroup)
app.component('BFormInput', BFormInput)
app.component('BFormInvalidFeedback', BFormInvalidFeedback)
app.component('BFormSelect', BFormSelect)
app.component('BFormSelectOption', BFormSelectOption)
app.component('BModal', BModal)
app.component('AppIcon', AppIcon)

const themeStore = useThemeStore()
themeStore.init()

// The New Design is the only application shell.
document.body.classList.add('newdesign-active')

// Activity tracking for idle timeout
let lastUpdate = 0
let idleCheckInterval = null
const updateActivity = () => {
  const now = Date.now()
  if (now - lastUpdate > 1000) {
    const loginStore = useLoginStore()
    if (loginStore.isLoggedIn) {
      loginStore.updateActivity()
    }
    lastUpdate = now
  }
}

const activityEvents = ['mousemove', 'keydown', 'click', 'touchstart']
for (const eventName of activityEvents) {
  window.addEventListener(eventName, updateActivity)
}

idleCheckInterval = window.setInterval(() => {
  const loginStore = useLoginStore()
  if (loginStore.isLoggedIn && loginStore.checkActivity()) {
    router.push({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
  }
}, 30000)

// The inactivity timeout is a preference of the browser, not of one tab: a
// session that is already open in another tab follows a change made here.
// A factory reset clears the browser storage (key null), which lands on the
// default the same way.
const syncIdleTimeout = (event) => {
  if (event.key === IDLE_TIMEOUT_STORAGE_KEY || event.key === null) {
    useLoginStore().syncIdleTimeout()
  }
}
window.addEventListener('storage', syncIdleTimeout)

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    for (const eventName of activityEvents) {
      window.removeEventListener(eventName, updateActivity)
    }
    window.removeEventListener('storage', syncIdleTimeout)
    if (idleCheckInterval !== null) {
      window.clearInterval(idleCheckInterval)
    }
  })
}

const startApp = async () => {
  // The language to come up in may live in its own file: have it before the
  // first render, so the interface never shows English first. When the device
  // does not deliver the file, continue in English and remember that, so the
  // next load does not repeat the failed request.
  if (!(await changeLocale(initialLocale))) {
    localStorage.setItem('locale', 'en')
  } else if (localStorage.getItem('locale') !== initialLocale) {
    // A stored choice that is no longer shipped, or the browser language:
    // persist what the interface actually came up in.
    localStorage.setItem('locale', initialLocale)
  }
  app.mount('#app')
}
startApp()
