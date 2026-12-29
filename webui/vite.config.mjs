import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { createHash } from 'crypto'
import { join } from 'path'
import { LAZY_LOCALES } from './src/locales/lazy.config.mjs'

const packageMetadata = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
)
const compatibilityMetadata = JSON.parse(
  readFileSync(new URL('./compatibility.json', import.meta.url), 'utf8')
)

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Cache-busting for the embedded ESP32 WebUI.
 *
 * The firmware serves fixed asset names. Query parameters provide a new browser
 * cache key for every build while the ESP-IDF URI handlers continue to match the
 * same paths.
 */
function cacheBustingPlugin() {
  return {
    name: 'esp32-cache-busting',
    writeBundle(opts) {
      const outDir = opts.dir || 'dist'
      const indexPath = join(outDir, 'index.html')
      if (!existsSync(indexPath)) return

      let html = readFileSync(indexPath, 'utf8')
      for (const file of ['main.js', 'main.css', 'manifest.webmanifest', 'icon-256.png', 'favicon.ico']) {
        const assetPath = join(outDir, file)
        if (!existsSync(assetPath)) continue
        const hash = createHash('sha256').update(readFileSync(assetPath)).digest('hex').slice(0, 8)
        const escaped = escapeRegExp(file)
        const refPattern = new RegExp(`(["'(=\\s]/?${escaped})\\?v=[a-f0-9]{1,16}`, 'g')
        html = html.replace(refPattern, '$1')
        const plainPattern = new RegExp(`(["'(=\\s]/?${escaped})(["'#?])`, 'g')
        html = html.replace(plainPattern, `$1?v=${hash}$2`)
      }

      writeFileSync(indexPath, html)
      console.log('[cache-busting] rewrote asset references in index.html')
    }
  }
}

/**
 * The languages that are not part of main.js (LAZY_LOCALES) are separate
 * entry points: the firmware serves them as fixed names under /locales/, and
 * locales/index.js fetches one with `import('/locales/<code>.js')` - a plain
 * runtime URL, so no code splitting is involved and main.js stays one file.
 * The dev server has no such files; this plugin serves each of them straight
 * from its source module, transformed the way Vite would for any import.
 */
function lazyLocaleDevServerPlugin() {
  return {
    name: 'hb-lazy-locale-dev-server',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = /^\/locales\/([a-z]{2})\.js(?:\?.*)?$/.exec(req.url || '')
        if (!match || !LAZY_LOCALES.includes(match[1])) return next()
        server.transformRequest(`/src/locales/${match[1]}.js`)
          .then(result => {
            if (!result) return next()
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
            res.setHeader('Cache-Control', 'no-store')
            res.end(result.code)
          })
          .catch(next)
      })
    }
  }
}

const localeEntries = Object.fromEntries(
  LAZY_LOCALES.map(code => [code, resolve(import.meta.dirname, `src/locales/${code}.js`)])
)

export default defineConfig({
  plugins: [vue(), cacheBustingPlugin(), lazyLocaleDevServerPlugin()],
  define: {
    __WEBUI_VERSION__: JSON.stringify(packageMetadata.version),
    __WEBUI_API_VERSION__: JSON.stringify(compatibilityMetadata.apiVersion)
  },
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src')
    }
  },
  css: {
    preprocessorOptions: {
      scss: {
        silenceDeprecations: ['legacy-js-api', 'import']
      }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rolldownOptions: {
      // A language file is nothing but `export default {…}` and nothing
      // imports it at build time (it is fetched by URL), so its export has
      // to be kept explicitly or it is shaken out as unused.
      preserveEntrySignatures: 'strict',
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        ...localeEntries
      },
      output: {
        entryFileNames: (chunkInfo) => {
          const name = chunkInfo.name
          if (name === 'main') return 'main.js'
          if (LAZY_LOCALES.includes(name)) return `locales/${name}.js`
          throw new Error(`Unexpected entry point in the WebUI build: "${name}"`)
        },
        assetFileNames: (assetInfo) => {
          const name = (assetInfo.names && assetInfo.names[0]) || assetInfo.name || ''
          if (name.endsWith('.ico')) return 'favicon.ico'
          if (name.endsWith('.css')) return 'main.css'
          return '[name].[ext]'
        },
        // Several entry points rule out codeSplitting: false. Nothing in the
        // sources is imported dynamically, so no shared chunk is ever carved
        // out: the ESP32 still gets one JS bundle, one CSS bundle and one
        // file per lazy language - nothing else.
        codeSplitting: true
      }
    },
    cssCodeSplit: false,
    minify: 'esbuild',
    target: 'es2020',
    chunkSizeWarningLimit: 1000
  },
  esbuild: {
    legalComments: 'none',
    drop: ['debugger'],
    pure: ['console.debug'],
    keepNames: false
  },
  server: {
    port: 1234,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://192.168.1.1',
        changeOrigin: true
      }
    }
  }
})
