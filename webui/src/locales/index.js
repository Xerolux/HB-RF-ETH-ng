import en from './en.js'
import { LAZY_LOCALES } from './lazy.config.mjs'

// English ships inside main.js: it is the fallback for every key another
// language does not carry (fallbackLocale in main.js), so it must never be a
// second request. The languages in LAZY_LOCALES are built as separate files
// and fetched from the device the first time one of them is selected.
const loadedMessages = { en }
const pendingMessages = new Map()

// The messages vue-i18n starts with. A language added through loadLocale()
// is registered on the i18n instance by the caller (setLocaleMessage).
export const messages = loadedMessages

export const availableLocales = [
  { code: 'de', name: 'Deutsch', flag: '\uD83C\uDDE9\uD83C\uDDEA' },
  { code: 'en', name: 'English', flag: '\uD83C\uDDEC\uD83C\uDDE7' },
  { code: 'fr', name: 'Fran\u00E7ais', flag: '\uD83C\uDDEB\uD83C\uDDF7' },
  { code: 'it', name: 'Italiano', flag: '\uD83C\uDDEE\uD83C\uDDF9' }
]

export function isAvailableLocale(code) {
  return Object.hasOwn(loadedMessages, code) || LAZY_LOCALES.includes(code)
}

// The WebUI version keys the browser cache: the firmware caches a versioned
// asset URL for good, and every WebUI release carries a new version number.
function localeFileUrl(code) {
  return `/locales/${code}.js?v=${encodeURIComponent(__WEBUI_VERSION__)}`
}

// Resolve the messages of a language, loading its file if needed. Concurrent
// calls for the same language share one request. Rejects when the device does
// not deliver the file; the caller decides what the user gets then.
export function loadLocale(code) {
  if (Object.hasOwn(loadedMessages, code)) return Promise.resolve(loadedMessages[code])
  if (!LAZY_LOCALES.includes(code)) return Promise.reject(new Error(`Unknown locale: ${code}`))
  if (!pendingMessages.has(code)) {
    pendingMessages.set(code, import(/* @vite-ignore */ localeFileUrl(code)).then(module => {
      loadedMessages[code] = module.default
      pendingMessages.delete(code)
      return module.default
    }, error => {
      pendingMessages.delete(code)
      throw error
    }))
  }
  return pendingMessages.get(code)
}

// Browser language mapped onto a shipped language.
export function getBrowserLocale() {
  const browserLang = navigator.language || navigator.userLanguage
  const langCode = browserLang.split('-')[0]

  // Default to German
  if (isAvailableLocale(langCode)) {
    return langCode
  }
  return 'de'
}
