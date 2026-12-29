// Languages built as separate files and fetched from the device the first
// time they are selected (vite.config.mjs, rename_webui_files.py and
// locales/index.js all read this list). English is not in it on purpose: it
// is the fallback for every missing key, so it ships inside main.js.
export const LAZY_LOCALES = ['de', 'fr', 'it']
