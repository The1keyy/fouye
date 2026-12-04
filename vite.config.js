import { defineConfig } from 'vite'

/**
 * Production build settings (Phase 13).
 * - `base: './'`: relative asset paths, so the build works from any folder, e.g. GitHub Pages
 *   (https://<user>.github.io/fouye/) or a local file server, without a hard-coded repository name.
 * - three.js's core build goes into its own chunk (13.2). First-load bytes are unchanged (≈ 290 kB gzip), but an update
 *   that changes only game code no longer invalidates three in the browser cache: 143 kB gzip to re-download instead
 *   of 227 kB. Only `three/build` is grouped, so stats.js and lil-gui stay in the lazily loaded Debug chunk.
 */
export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]build[\\/]/ }] }
      }
    }
  }
})
