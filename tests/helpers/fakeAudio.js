// A minimal fake of the Web Audio API for Node unit tests (Phase 12). It records what the audio code does:
// node creation, connections, scheduled parameter automation and source start/stop, so tests can check that
// contexts are not duplicated, voices are disconnected when they end, loops are not doubled and envelopes
// start and end at zero (no clicks). Time only moves when a test calls `ctx.advance(seconds)`.

class FakeParam {
  constructor (value = 0) {
    this.value = value
    this.defaultValue = value
    this.events = []
  }

  _log (type, value, time) { this.events.push({ type, value, time }); return this }
  setValueAtTime (v, t) { this.value = v; return this._log('set', v, t) }
  linearRampToValueAtTime (v, t) { this.value = v; return this._log('linear', v, t) }
  exponentialRampToValueAtTime (v, t) {
    if (v <= 0) throw new RangeError('exponential ramp to a non-positive value')
    this.value = v
    return this._log('exp', v, t)
  }

  setTargetAtTime (v, t, tau) { this.value = v; return this._log('target', v, t, tau) }
  cancelScheduledValues (t) { return this._log('cancel', null, t) }
  cancelAndHoldAtTime (t) { return this._log('hold', null, t) }
}

class FakeNode {
  constructor (ctx, kind) {
    this.ctx = ctx
    this.kind = kind
    this.outputs = new Set()
    this.inputs = new Set()
    this.disconnected = false
    ctx.nodes.push(this)
  }

  connect (target) {
    const node = target instanceof FakeParam ? null : target
    this.outputs.add(target)
    node?.inputs.add(this)
    return target
  }

  disconnect () {
    for (const t of this.outputs) if (!(t instanceof FakeParam)) t.inputs.delete(this)
    this.outputs.clear()
    this.disconnected = true
  }
}

class FakeSource extends FakeNode {
  constructor (ctx, kind) {
    super(ctx, kind)
    this.startTime = null
    this.stopTime = null
    this.onended = null
    this.ended = false
  }

  start (t = 0) {
    if (this.startTime !== null) throw new Error('InvalidStateError: start() called twice')
    this.startTime = t
    this.ctx.sources.push(this)
  }

  stop (t = 0) { this.stopTime = t }
}

export class FakeAudioContext {
  constructor () {
    FakeAudioContext.instances++
    this.currentTime = 0
    this.sampleRate = 48000
    this.state = 'suspended'
    this.nodes = []
    this.sources = []
    this.destination = new FakeNode(this, 'destination')
    this.listener = {
      positionX: new FakeParam(), positionY: new FakeParam(), positionZ: new FakeParam(),
      forwardX: new FakeParam(), forwardY: new FakeParam(), forwardZ: new FakeParam(-1),
      upX: new FakeParam(), upY: new FakeParam(1), upZ: new FakeParam()
    }
  }

  resume () { if (this.state !== 'closed') this.state = 'running'; return Promise.resolve() }
  suspend () { if (this.state !== 'closed') this.state = 'suspended'; return Promise.resolve() }
  close () { this.state = 'closed'; return Promise.resolve() }

  createGain () { const n = new FakeNode(this, 'gain'); n.gain = new FakeParam(1); return n }
  createBiquadFilter () {
    const n = new FakeNode(this, 'filter')
    n.type = 'lowpass'
    n.frequency = new FakeParam(350)
    n.Q = new FakeParam(1)
    n.gain = new FakeParam(0)
    return n
  }

  createDynamicsCompressor () {
    const n = new FakeNode(this, 'compressor')
    for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = new FakeParam(0)
    return n
  }

  createStereoPanner () { const n = new FakeNode(this, 'stereo'); n.pan = new FakeParam(0); return n }
  createPanner () {
    const n = new FakeNode(this, 'panner')
    for (const k of ['positionX', 'positionY', 'positionZ']) n[k] = new FakeParam(0)
    Object.assign(n, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, maxDistance: 10000, rolloffFactor: 1 })
    return n
  }

  createOscillator () {
    const n = new FakeSource(this, 'oscillator')
    n.type = 'sine'
    n.frequency = new FakeParam(440)
    n.detune = new FakeParam(0)
    return n
  }

  createBufferSource () {
    const n = new FakeSource(this, 'buffer')
    n.buffer = null
    n.loop = false
    n.playbackRate = new FakeParam(1)
    return n
  }

  createBuffer (channels, length, sampleRate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length))
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c) => data[c] }
  }

  /** Moves time forward; sources whose stop time has passed end and fire `onended`. */
  advance (seconds) {
    this.currentTime += seconds
    for (const s of this.sources) {
      if (!s.ended && s.stopTime !== null && s.stopTime <= this.currentTime + 1e-9) {
        s.ended = true
        s.onended?.()
      }
    }
  }

  /** Nodes still connected to something (a leak check). */
  get liveNodes () {
    return this.nodes.filter((n) => n.kind !== 'destination' && n.outputs.size > 0).length
  }
}
FakeAudioContext.instances = 0

/** A document stand-in: records listeners so tests can fire gestures and visibility changes. */
export function fakeDocument () {
  const listeners = new Map()
  return {
    hidden: false,
    addEventListener (type, fn) { (listeners.get(type) ?? listeners.set(type, new Set()).get(type)).add(fn) },
    removeEventListener (type, fn) { listeners.get(type)?.delete(fn) },
    fire (type) { for (const fn of [...(listeners.get(type) ?? [])]) fn({ type }) },
    count (type) { return listeners.get(type)?.size ?? 0 }
  }
}
