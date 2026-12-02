import { test } from 'node:test'
import assert from 'node:assert/strict'
import { StateMachine } from '../src/core/StateMachine.js'

function make (log = []) {
  const state = (name) => ({
    enter: (from, data) => log.push(`enter ${name} from ${from}${data ? ' ' + JSON.stringify(data) : ''}`),
    exit: (to) => log.push(`exit ${name} to ${to}`),
    update: (dt) => log.push(`update ${name} ${dt}`)
  })
  const sm = new StateMachine({
    states: { BOOT: state('BOOT'), MENU: state('MENU'), PLAY: state('PLAY'), PAUSED: state('PAUSED') },
    transitions: { BOOT: ['MENU'], MENU: ['PLAY'], PLAY: ['PAUSED', 'MENU'], PAUSED: ['PLAY', 'MENU'] },
    initial: 'BOOT',
    onChange: (e) => log.push(`change ${e.from}→${e.to}`)
  })
  return { sm, log }
}

test('starts in the initial state and enters it', () => {
  const { sm, log } = make()
  assert.equal(sm.current, 'BOOT')
  assert.deepEqual(log, ['change null→BOOT', 'enter BOOT from null'])
})

test('exit runs before enter, with from/to and data', () => {
  const { sm, log } = make()
  log.length = 0
  sm.transition('MENU', { reason: 'loaded' })
  assert.deepEqual(log, ['exit BOOT to MENU', 'change BOOT→MENU', 'enter MENU from BOOT {"reason":"loaded"}'])
  assert.equal(sm.previous, 'BOOT')
})

test('invalid transitions throw and leave the state unchanged', () => {
  const { sm } = make()
  assert.throws(() => sm.transition('PLAY'), /not allowed/)
  assert.equal(sm.current, 'BOOT')
  assert.equal(sm.can('MENU'), true)
  assert.equal(sm.can('PAUSED'), false)
})

test('update runs only the current state', () => {
  const { sm, log } = make()
  sm.transition('MENU')
  log.length = 0
  sm.update(0.016)
  assert.deepEqual(log, ['update MENU 0.016'])
})

test('a full game-flow round trip works and is() matches', () => {
  const { sm } = make()
  for (const to of ['MENU', 'PLAY', 'PAUSED', 'PLAY', 'PAUSED', 'MENU', 'PLAY']) sm.transition(to)
  assert.ok(sm.is('PLAY'))
  assert.ok(sm.is('MENU', 'PLAY'))
  assert.ok(!sm.is('PAUSED'))
})

test('an enter handler may chain another transition', () => {
  const log = []
  const sm = new StateMachine({
    states: { A: {}, B: { enter: () => sm.transition('C') }, C: { enter: () => log.push('C') } },
    transitions: { A: ['B'], B: ['C'] },
    initial: 'A'
  })
  sm.transition('B')
  assert.equal(sm.current, 'C')
  assert.deepEqual(log, ['C'])
})

test('a transition requested inside exit() is rejected', () => {
  let sm
  sm = new StateMachine({
    states: { A: { exit: () => sm.transition('C') }, B: {}, C: {} },
    transitions: { A: ['B', 'C'] },
    initial: 'A'
  })
  assert.throws(() => sm.transition('B'), /during exit/)
})

test('config errors are caught at construction', () => {
  assert.throws(() => new StateMachine({ states: { A: {} }, transitions: {}, initial: 'X' }), /initial/)
  assert.throws(() => new StateMachine({ states: { A: {} }, transitions: { A: ['Z'] }, initial: 'A' }), /unknown state 'Z'/)
})
