import { StateMachine } from '../core/StateMachine.js'
import { UIManager } from '../ui/UIManager.js'
import { createActivityPanel, createControlsGuide, createCreditsPanel, createGlossaryPanel, createMainMenu, createPauseMenu } from '../ui/panels/menus.js'
import { MenuMode } from './MenuMode.js'
import { setStatusPalette } from '../visuals/statusColors.js'
import { FREE_ROAM_WELCOME } from '../content/freeRoam.js'

/**
 * Pushes the current settings into the running systems. Called at startup and on every change.
 * @param {import('../core/Settings.js').Settings} settings
 * @param {import('../Game.js').GameContext} ctx
 */
export function applySettings (settings, ctx) {
  const v = settings.values
  const preset = settings.preset
  ctx.config.input.mouseSensitivity = v.mouseSensitivity
  ctx.config.input.invertY = v.invertY
  ctx.input.setMouseLook(v.mouseLook)
  ctx.config.thirdPerson.keyTurnSpeed = v.cameraTurnSpeed
  if (ctx.cameraRig) ctx.cameraRig.defaultView.distance = v.cameraDistance // where C returns (Phase 11D)
  // Reduce camera motion (Phase 11D): the setting OR the operating system's "reduce motion" preference.
  const reduced = v.reduceCameraMotion || (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  ctx.reducedMotion = reduced
  if (ctx.cameraRig) ctx.cameraRig.reducedMotion = reduced
  globalThis.document?.documentElement.toggleAttribute('data-reduced-motion', reduced) // CSS transitions off
  applyAccessibility(v)
  // Graphics quality preset.
  ctx.renderer.config.maxPixelRatio = preset.maxPixelRatio
  if (ctx.renderer.bloomConfig) ctx.renderer.bloomConfig.enabled = preset.bloom
  ctx.renderer.resize()
  ctx.world?.lighting.setShadowQuality(preset.shadowMapSize, preset.shadowRadius)
  ctx.world?.environment.setDustCount(preset.dustCount)
}

/**
 * Accessibility + comfort (Phase 11F.5): attributes on <html> that the stylesheets read (text size, high
 * contrast, colour-vision-safe statuses, HUD opacity, help strip), plus the in-world status palette.
 * @param {Record<string, any>} v settings values
 */
export function applyAccessibility (v) {
  setStatusPalette(v.colorVision)
  const root = globalThis.document?.documentElement
  if (!root) return
  root.dataset.textSize = v.textSize
  root.toggleAttribute('data-contrast', v.highContrast)
  if (v.colorVision === 'safe') root.dataset.colorVision = 'safe'
  else delete root.dataset.colorVision
  root.style.setProperty('--fy-hud-opacity', String(v.hudOpacity))
  root.toggleAttribute('data-hide-help', !v.showHelpStrip)
}

/**
 * Game flow: the top-level state machine plus the menus that drive it.
 *
 *   BOOT ──► MENU ──► FREE_ROAM ⇄ PAUSED
 *             ▲          │          │
 *             └──────────┴──────────┘  (Quit to Menu)
 *
 * What runs in each state (Game registers systems with these predicates):
 *   - `gameplay` (player input, third-person camera): FREE_ROAM only
 *   - `living` (player/dog animation, world animation): MENU and FREE_ROAM; everything freezes in PAUSED
 * Pause triggers in FREE_ROAM: the `pause` action (Esc), or losing pointer lock while no panel is
 * open (the Esc that exits pointer lock is often swallowed by the browser).
 * Emits 'state:changed' { from, to } on the EventBus.
 */
export class GameFlow {
  /**
   * @param {object} opts
   * @param {import('../Game.js').GameContext} opts.ctx
   */
  constructor ({ ctx }) {
    this.ctx = ctx
    const { input, events, config, camera, world } = ctx
    this.ui = new UIManager({ root: ctx.uiRoot, input, events })
    this.menuMode = new MenuMode({ camera, focus: world.anchors.nodes.cloudCore, config: config.menuCamera })

    const ui = this.ui
    this.panels = {
      main: createMainMenu({
        onFreeRoam: () => this.startFreeRoam(),
        onChallenges: () => this.ctx.challenge?.openSelect(),
        onControls: () => ui.open(this.panels.controls),
        onSettings: () => this.panels.settings && ui.open(this.panels.settings),
        onCredits: () => ui.open(this.panels.credits)
      }),
      pause: createPauseMenu({
        onResume: () => this.resume(),
        onMap: () => this.panels.map && ui.open(this.panels.map),
        onTutorial: () => this.toggleTutorial(),
        onRestartMission: () => this.ctx.challenge?.restart(),
        onExitMission: () => this.ctx.challenge?.exit(),
        onReturnHub: () => this.returnToHub(),
        onResetPosition: () => this.resetPosition(),
        onControls: () => ui.open(this.panels.controls),
        onSettings: () => this.panels.settings && ui.open(this.panels.settings),
        onGlossary: () => ui.open(this.panels.glossary),
        onActivity: () => ui.open(this.panels.activity),
        onQuit: () => this.quitToMenu()
      }),
      controls: createControlsGuide(ui, config.input.bindings),
      credits: createCreditsPanel(ui),
      glossary: createGlossaryPanel(ui, () => ctx.progress?.unlockedTerms() ?? []),
      activity: createActivityPanel(ui, () => ctx.hud?.log ?? []),
      settings: null, // added by setSettingsPanel (Task 5.6)
      navigate: null, // added by setNavigatePanel (Phase 11C)
      map: null // added by setMapPanel (Phase 11F)
    }
    this._syncSettingsButtons()

    this.machine = new StateMachine({
      initial: 'BOOT',
      states: {
        BOOT: {},
        MENU: {
          enter: () => {
            ui.setGameplayActive(false)
            ui.closeAll()
            this.resetPlayer()
            ui.open(this.panels.main)
          },
          exit: () => ui.closeAll()
        },
        FREE_ROAM: {
          enter: (from) => {
            if (from === 'MENU') {
              this._placeCameraBehindPlayer()
              this.ctx.cameraRig?.introGlide(this.ctx.config.thirdPerson.spawnIntro) // 13.4 (skipped with reduced motion)
              // The tutorial and missions have their own welcome: one voice at a time (Phase 11G, G1).
              if (!this.ctx.tutorial?.due && !this.ctx.challenge?.active) events.emit('hud:toast', { ...FREE_ROAM_WELCOME, kind: 'success', duration: 6 })
            }
            ui.setGameplayActive(true)
          },
          exit: () => ui.setGameplayActive(false)
        },
        PAUSED: {
          enter: () => {
            // The tutorial entry says what it will do: skip while it runs, replay otherwise.
            const t = this.ctx.tutorial
            this.panels.pause.tutorialButton.querySelector('.menu-btn__label').textContent = t?.active ? 'Skip tutorial' : 'Replay tutorial'
            this.panels.pause.setMission(this.ctx.challenge?.active ? this.ctx.challenge.def : null)
            ui.open(this.panels.pause)
          },
          exit: () => ui.closeAll()
        }
      },
      transitions: { BOOT: ['MENU'], MENU: ['FREE_ROAM'], FREE_ROAM: ['PAUSED', 'MENU'], PAUSED: ['FREE_ROAM', 'MENU'] },
      onChange: (e) => events.emit('state:changed', { from: e.from, to: e.to })
    })

    this._offUnlock = events.on('input:pointerlock', ({ locked }) => {
      if (!locked && this.machine.is('FREE_ROAM') && !ui.isOpen) this.pause()
    })
  }

  /** Current state name. */
  get state () {
    return this.machine.current
  }

  /** True while the player can move (FREE_ROAM; CHALLENGE in Phase 10). */
  get gameplay () {
    return this.machine.is('FREE_ROAM')
  }

  /** True while the world and characters animate (everything except BOOT and PAUSED). */
  get living () {
    return this.machine.is('MENU', 'FREE_ROAM')
  }

  /** Leaves BOOT for the main menu (called once the loading screen is done). */
  start () {
    this.machine.transition('MENU')
  }

  startFreeRoam () {
    if (this.machine.can('FREE_ROAM')) this.machine.transition('FREE_ROAM')
  }

  pause () {
    if (this.machine.can('PAUSED') && this.machine.is('FREE_ROAM')) this.machine.transition('PAUSED')
  }

  resume () {
    if (this.machine.is('PAUSED')) this.machine.transition('FREE_ROAM')
  }

  quitToMenu () {
    if (this.machine.can('MENU')) this.machine.transition('MENU')
  }

  /** Registers the settings panel (Task 5.6) and enables the Settings buttons. */
  setSettingsPanel (panel) {
    this.panels.settings = panel
    this._syncSettingsButtons()
  }

  /** Registers the Navigate panel (Phase 11C: the navigation system is created after the flow). */
  setNavigatePanel (panel) {
    this.panels.navigate = panel // opened from the campus directories (E); the pause menu uses the map
  }

  /** Pause menu: back to the spawn point at the Central Hub, camera behind you (Phase 11D). */
  returnToHub () {
    this.returnToPlay()
    this.ctx.cameraModes?.exitOverview({ animate: false })
    this.resetPlayer()
    this._placeCameraBehindPlayer()
    this.ctx.events.emit('hud:toast', { title: 'Back at the Central Hub', text: '', kind: 'success', routine: true })
  }

  /**
   * Pause menu: "Reset position" (stuck recovery): moves you to the nearest open spot on the walking paths,
   * facing the same way, with the dog beside you.
   */
  resetPosition () {
    const { player, companion, nav } = this.ctx
    const c = player.controller
    const id = nav?.graph.nearest([c.position.x, c.position.z])
    this.returnToPlay()
    this.ctx.cameraModes?.exitOverview({ animate: false })
    if (!id) return this.returnToHub()
    const [x, z] = nav.graph.nodes[id]
    c.teleport(x, z)
    player.update(0)
    companion?.controller.teleportToSlot()
    this.ctx.cameraRig.snap()
    this.ctx.events.emit('hud:toast', { title: 'Moved to an open spot', text: '', kind: 'success', routine: true })
  }

  /** Pause menu: skip the running tutorial, or replay it from the start (Phase 11F). */
  toggleTutorial () {
    const t = this.ctx.tutorial
    if (!t) return
    this.returnToPlay()
    if (t.active) t.skip()
    else { this.resetPlayer(); this._placeCameraBehindPlayer(); t.start() }
  }

  /** Registers the campus map (Phase 11F). */
  setMapPanel (panel) {
    this.panels.map = panel
    this.panels.pause.mapButton.disabled = !panel
  }

  /** Closes the menus and returns to play (after choosing a destination, from the pause menu or a directory). */
  returnToPlay () {
    if (this.machine.is('PAUSED')) this.resume()
    else this.ui.closeAll()
  }

  /** Per-frame: pause on the `pause` action during play; animate the menu camera in MENU. */
  update (dt) {
    if (this.machine.is('FREE_ROAM') && this.ctx.input.wasActionPressed('pause')) this.pause()
    if (this.machine.is('MENU')) this.menuMode.update(dt)
  }

  /** Puts the player (and dog) back at the spawn point, facing the hub. */
  resetPlayer () {
    const { player, companion, config } = this.ctx
    player.controller.teleport(config.player.spawn.x, config.player.spawn.z)
    player.controller.orientation.identity()
    player.update(0)
    companion?.controller.teleportToSlot()
  }

  dispose () {
    this._offUnlock()
    this.ui.dispose()
    for (const p of Object.values(this.panels)) p?.dispose()
  }

  /** Camera behind the player in the chosen view (mission start). */
  resetCamera () {
    this.ctx.cameraModes?.exitOverview({ animate: false })
    this._placeCameraBehindPlayer()
  }

  /** @private */
  _placeCameraBehindPlayer () {
    const rig = this.ctx.cameraRig
    rig.yaw = this.ctx.config.thirdPerson.startYaw
    rig.pitch = rig.defaultView.pitch // the chosen camera view (Settings, Phase 11D)
    rig.pitchGoal = null
    rig.targetDistance = rig.defaultView.distance
    rig.snap()
  }

  /** @private */
  _syncSettingsButtons () {
    for (const p of [this.panels.main, this.panels.pause]) {
      p.settingsButton.disabled = !this.panels.settings
    }
    this.panels.pause.mapButton.disabled = !this.panels.map
  }
}
