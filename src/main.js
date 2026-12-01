import './ui/styles/base.css'
import './ui/styles/hud.css'
import { config } from './config.js'
import { Game } from './Game.js'

const container = document.getElementById('app')
const uiRoot = document.getElementById('ui-root')
const game = new Game({ container, uiRoot, config })

try {
  await game.init()
  game.start()
} catch (error) {
  console.error('[FOUYE] Failed to start:', error)
  game.dispose()
  showFatalError(uiRoot, error)
}

/**
 * Shows a readable message instead of a blank screen (e.g. on browsers or GPUs without WebGL 2).
 * Built with textContent, never innerHTML, so error text can't inject markup.
 */
function showFatalError (root, error) {
  const box = document.createElement('div')
  box.className = 'fatal-error'
  box.setAttribute('role', 'alert')

  const title = document.createElement('h1')
  title.textContent = 'FOUYE could not start'

  const text = document.createElement('p')
  const webglProblem = /webgl/i.test(String(error?.message))
  text.textContent = webglProblem
    ? 'Your browser or graphics driver does not support WebGL 2. Try an up-to-date Chrome, Edge, Firefox, or Safari with hardware acceleration enabled.'
    : 'An unexpected error occurred. Details: '
  if (!webglProblem) {
    const code = document.createElement('code')
    code.textContent = String(error?.message ?? error)
    text.append(code)
  }

  box.append(title, text)
  root.append(box)
}
