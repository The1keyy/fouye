import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STATUS_COLORS, packetColor, setStatusPalette } from '../src/visuals/statusColors.js'
import { PACKET_LOOK } from '../src/visuals/PacketRenderer.js'

test('colour-vision-safe palette: statuses and success/error packets switch together (11F.5, 11G.6)', () => {
  setStatusPalette('safe')
  assert.equal(STATUS_COLORS.allow.getHex(), 0x56b4e9)
  assert.equal(packetColor('response', PACKET_LOOK.response.color), STATUS_COLORS.allow.getHex(), 'success = allow colour')
  assert.equal(packetColor('error', PACKET_LOOK.error.color), STATUS_COLORS.deny.getHex(), 'error = deny colour')
  assert.notEqual(packetColor('data', PACKET_LOOK.data.color), packetColor('response', PACKET_LOOK.response.color))
  assert.equal(packetColor('scan', PACKET_LOOK.scan.color), PACKET_LOOK.scan.color, 'attacks keep their colours (triangles)')
  setStatusPalette('standard')
  assert.equal(packetColor('response', PACKET_LOOK.response.color), PACKET_LOOK.response.color)
  setStatusPalette('nonsense')
  assert.equal(packetColor('error', PACKET_LOOK.error.color), PACKET_LOOK.error.color, 'unknown → standard')
})
