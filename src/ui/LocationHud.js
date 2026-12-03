import { ZONES } from '../content/wayfinding.js'
import { iconSvg } from './icons.js'
import { el } from './panels/Panel.js'

const BANNER_TIME = 2.6 // s the zone banner stays (then fades)

/**
 * "Where am I, where am I going" in the HUD (Phase 11C, audit N1/N5):
 *  - zone banner (top center, transient): pictogram + district name + one-line purpose when you enter a
 *    district (`nav:zone`), then it fades — feedback without a permanent panel;
 *  - location row in the status card (top right): "You are here: Compute Zone" (always);
 *  - route row under it while guidance is on (`nav:route`): destination + distance (Full) or just the name
 *    (Minimal). Text is rewritten only when it changes (distance in whole meters).
 * Rows go into the HUD's existing status card, so the default HUD keeps five areas.
 */
export class LocationHud {
  /**
   * @param {object} opts
   * @param {import('./HUD.js').HUD} opts.hud
   * @param {import('../core/EventBus.js').EventBus} opts.events
   */
  constructor ({ hud, events }) {
    this.banner = el('div', 'hud-zone-banner')
    this.banner.setAttribute('role', 'status')
    this.banner.hidden = true
    this.bannerIcon = el('span', 'hud-zone-banner__icon')
    this.bannerName = el('strong', 'hud-zone-banner__name')
    this.bannerText = el('span', 'hud-zone-banner__text')
    const words = el('span', 'hud-zone-banner__words')
    words.append(this.bannerName, this.bannerText)
    this.banner.append(this.bannerIcon, words)

    this.location = el('div', 'hud-location')
    this.location.append(iconSvg('pin', 'fy-icon hud-location__icon'), el('span', 'hud-location__label', 'You are here'))
    this.locationName = el('strong', 'hud-location__zone', '')
    this.location.append(this.locationName)
    this.route = el('div', 'hud-route')
    this.route.hidden = true
    this.routeName = el('strong', 'hud-route__name')
    this.routeDist = el('span', 'hud-route__dist')
    this.route.append(iconSvg('flag', 'fy-icon hud-route__icon'), el('span', 'hud-location__label', 'Going to'), this.routeName, this.routeDist)
    hud.statusCard.prepend(this.location, this.route)
    hud.el.append(this.banner)

    this.zone = null
    this._bannerLife = 0
    this._routeKey = ''
    this._offs = [
      events.on('nav:zone', ({ zone }) => this.setZone(zone)),
      events.on('nav:route', (r) => this.setRoute(r))
    ]
  }

  /** Shows the district in the status card and announces it with the banner. */
  setZone (zone) {
    const z = ZONES[zone] ?? ZONES.hub
    this.zone = zone
    this.locationName.textContent = z.name
    this.location.dataset.zone = zone
    this.banner.dataset.zone = zone
    this.bannerIcon.replaceChildren(iconSvg(z.icon, 'fy-icon'))
    this.bannerName.textContent = z.name
    this.bannerText.textContent = z.purpose
    this.banner.hidden = false
    this.banner.classList.remove('is-out')
    requestAnimationFrame(() => this.banner.classList.add('is-in'))
    this._bannerLife = BANNER_TIME
  }

  /**
   * @param {{ name: string, zone: string, distance: number|null } | null} r current destination (null = none);
   *   distance null hides the meters (Minimal assistance)
   */
  setRoute (r) {
    const key = r ? `${r.name}|${r.zone}|${r.distance === null ? '' : Math.round(r.distance)}` : ''
    if (key === this._routeKey) return
    this._routeKey = key
    this.route.hidden = !r
    if (!r) return
    this.route.dataset.zone = r.zone
    this.routeName.textContent = r.name
    this.routeDist.textContent = r.distance === null ? '' : `${Math.round(r.distance)} m`
  }

  /** Banner timer (frame time: freezes with the pause). */
  update (dt) {
    if (this.banner.hidden) return
    const was = this._bannerLife
    this._bannerLife -= dt
    if (was > 0 && this._bannerLife <= 0) {
      this.banner.classList.remove('is-in')
      this.banner.classList.add('is-out')
    }
    // After the fade, take it out of the layout (so world labels may use that space again).
    if (this._bannerLife <= -0.5) this.banner.hidden = true
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.banner.remove()
    this.location.remove()
    this.route.remove()
  }
}
