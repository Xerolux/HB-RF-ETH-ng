import { createI18n } from 'vue-i18n'
import { messages, getBrowserLocale, isAvailableLocale, loadLocale } from './locales/index.js'

// The language to come up with: the stored choice if it is one of the shipped
// languages, otherwise the browser language, otherwise German.
export const initialLocale = (() => {
  const requestedLocale = localStorage.getItem('locale')
  return requestedLocale && isAvailableLocale(requestedLocale)
    ? requestedLocale
    : getBrowserLocale()
})()

// vue-i18n starts on English because English is the only language inside
// main.js (locales/index.js). The initial language is registered by the
// caller through changeLocale() before the app mounts.
export const i18n = createI18n({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages: messages
})

// Switch the interface language. Languages other than English live in their
// own file; this loads it when it is not in memory yet and registers it with
// vue-i18n. Resolves to false when the device does not deliver the file - the
// active language is then left untouched.
export const changeLocale = async code => {
  try {
    const localeMessages = await loadLocale(code)
    i18n.global.setLocaleMessage(code, localeMessages)
    i18n.global.locale.value = code
    return true
  } catch (error) {
    console.error('Failed to load locale', code, error)
    return false
  }
}
