#!/usr/bin/env node
// Mixed-host Client regression. Build first to exercise the emitted adapter.
import assert from 'node:assert/strict'
import { EventEmitter, on, once } from 'node:events'
import { setImmediate } from 'node:timers/promises'
import { test } from 'node:test'
import { mountSharedInteractions } from '../lib/types/dsh-adapter/shared-interactions.js'

function fixture() {
  const frames = new EventEmitter()
  const sent = new EventEmitter()
  const opened = Promise.withResolvers()
  const disposed = Promise.withResolvers()
  const requests = []
  const warnings = []
  const agent = { id: 'current' }
  const peer = { dispose: async () => { disposed.resolve() } }
  const services = {
    appReady: { onReady: start => { start(); return () => {} } },
    connection: {
      createPeer: options => {
        assert.deepEqual(options, { principal: { kind: 'owner' }, interactions: 'answer' })
        return peer
      },
      createSharedFetchHandler: channel => {
        assert.equal(channel, '/api')
        return { fetch: async (request, sender) => {
          assert.equal(sender, peer)
          assert.equal(new URL(request.url).pathname, '/api/$events/result')
          const body = await request.json()
          assert.equal(body.method, '$events/result')
          assert.equal(body.payload.args.clientId, 'terminal-client')
          requests.push(body.payload.args)
          sent.emit('result', body.payload.args)
          return Response.json({ result: { ok: true } })
        } }
      },
    },
    typertGateway: { wireStream: {
      open: async (endpoint, payload, _uplink, subscriber, signal) => {
        assert.equal(endpoint, '$events')
        assert.deepEqual(payload, { args: {} })
        assert.equal(subscriber, peer)
        const queue = on(frames, 'frame', { signal })
        opened.resolve()
        return (async function* () {
          for await (const [frame] of queue) yield frame
        })()
      },
    } },
  }
  const host = {
    get: key => services[key],
    inject: (_keys, run) => run(host),
    effect: run => { host.close = run() },
    logger: { warn: message => warnings.push(message) },
  }
  const approval = { toolName: 'bash', callId: 'live-call' }
  const questions = [{ id: 'review', question: 'Approve?', options: [{ label: 'Yes' }] }]
  const answerers = { agentId: agent.id, agentFor: id => id === agent.id ? agent : undefined }
  const send = frame => frames.emit('frame', frame)
  const waterfall = (eventId, event, request, agentId = agent.id) => send({ type: 'waterfall', event, eventId, agentId, request })
  const ready = async () => {
    await opened.promise
    send({ type: 'ready', clientId: 'terminal-client' })
    await setImmediate()
  }
  return { host, agent, approval, questions, answerers, sent, send, requests, warnings, disposed, waterfall, ready }
}

test('the ready Peer answers with the original event ID and delegates a foreign question', async t => {
  const f = fixture()
  const active = mountSharedInteractions(f.host, {
    ...f.answerers,
    approve: async request => {
      assert.equal(request.agent, f.agent)
      assert.equal(request.callId, 'live-call')
      return 'allowed-once'
    },
    ask: async () => { assert.fail('a foreign question must never reach the panel') },
  })
  t.after(() => f.host.close())
  assert.equal(active(), false)
  await f.ready()
  assert.equal(active(), true)
  let result = once(f.sent, 'result')
  f.waterfall('approval', 'approval/request', f.approval)
  assert.deepEqual((await result)[0].outcome, { kind: 'result', value: 'allowed-once' })
  assert.equal(f.requests[0].eventId, 'approval')
  result = once(f.sent, 'result')
  f.waterfall('foreign', 'user-questions/request', { questions: f.questions }, 'other')
  assert.deepEqual((await result)[0].outcome, { kind: 'next' })
  assert.equal(f.requests[1].eventId, 'foreign')
})

test('Web settlement aborts the TUI panel and suppresses a late answer', async () => {
  const f = fixture()
  const displayed = Promise.withResolvers()
  const decision = Promise.withResolvers()
  const active = mountSharedInteractions(f.host, {
    ...f.answerers,
    ask: request => {
      displayed.resolve(request.signal)
      return decision.promise
    },
  })
  await f.ready()
  f.waterfall('question', 'user-questions/request', { questions: f.questions })
  const signal = await displayed.promise
  f.send({ type: 'cancel', eventId: 'question' })
  await setImmediate()
  assert.equal(signal.aborted, true)
  decision.resolve({ answers: [{ id: 'review', selected: ['Yes'] }] })
  await setImmediate()
  assert.deepEqual(f.requests, [])
  f.host.close()
  await f.disposed.promise
  assert.equal(active(), false)
  assert.deepEqual(f.warnings, [])
})

test('dismissing a review preserves the Host dismissal code', async t => {
  const f = fixture()
  mountSharedInteractions(f.host, {
    ...f.answerers,
    ask: async () => { throw Object.assign(new Error('review dismissed'), { code: 'ASK_CANCELLED' }) },
  })
  t.after(() => f.host.close())
  await f.ready()
  const result = once(f.sent, 'result')
  f.waterfall('review', 'user-questions/request', { questions: f.questions })
  assert.deepEqual((await result)[0].outcome, {
    kind: 'rejected', error: { name: 'Error', message: 'review dismissed', code: 'ASK_CANCELLED' },
  })
})
