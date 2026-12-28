import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { requests } from './server/requests'

// https://vite.dev/config/
export default defineConfig({
  // Keep the dev server independent of ad-hoc Vite SSR and test caches.
  cacheDir: 'node_modules/.vite-aarambika',
  resolve: { dedupe: ['gsap'] },
  optimizeDeps: { include: ['react-dom', 'react-dom/client'], exclude: ['sheryjs'] },
  plugins: [{
    // Shery's monolithic entry eagerly runs ControlKit (which fails in strict
    // mode) and imports a second Three.js. Compile only the text and magnet
    // exports the site uses, alongside the two tiny helpers they reference.
    name: 'shery-effects-only',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/sheryjs/src/Effects.js')) return
      const body = this.parse(code).body
      const picked = ['textAnimate', 'makeMagnet'].map(name => {
        const effect = body.find(node =>
          node.type === 'ExportNamedDeclaration' &&
          node.declaration?.type === 'FunctionDeclaration' &&
          node.declaration.id?.name === name)
        if (!effect) this.error(`Shery.js ${name} export missing`)
        return code.slice(effect.start, effect.end)
      })
      return `import gsap, { Expo, Power2 } from 'gsap'\nconst lerp = (x, y, a) => x * (1 - a) + y * a\n${picked.join('\n')}`
    },
  }, react(), tailwindcss(), babel({ presets: [reactCompilerPreset()] }), {
    name: 'aarambika-requests',
    configureServer(server) { server.middlewares.use(requests) },
    configurePreviewServer(server) { server.middlewares.use(requests) },
  }],
})
