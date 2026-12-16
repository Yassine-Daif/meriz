#!/usr/bin/env node
/**
 * Banc de charge de la co-édition, contre un Reverb LOCAL uniquement.
 *
 * Chaque bot est un vrai fournisseur de co-édition (`createCollabProvider`
 * et `createModelDoc`, chargés par Vite) branché sur pusher-js, comme
 * l'application. On mesure donc le vrai code, avant et après un changement.
 *
 * Aucun compte, aucune base, aucun appel HTTP à l'API : le script signe
 * lui-même l'autorisation du canal de présence avec le secret du banc.
 *
 * Démarrer Reverb à part, depuis meriz-api, avec les identifiants du banc :
 *   REVERB_APP_KEY=benchkey REVERB_APP_SECRET=benchsecret REVERB_APP_ID=bench \
 *   REVERB_SCALING_ENABLED=false php artisan reverb:start --host=127.0.0.1 --port=8199
 *
 * Puis :
 *   npm run bench:collab -- --clients 30 --seconds 30 [--reverb-pid 1234]
 */
import { createHmac } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import Pusher from 'pusher-js'

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}

const CLIENTS = Number(option('clients', '10'))
const SECONDS = Number(option('seconds', '20'))
const HOST = option('host', '127.0.0.1')
const PORT = Number(option('port', '8199'))
const KEY = option('key', 'benchkey')
const SECRET = option('secret', 'benchsecret')
const REVERB_PID = option('reverb-pid', '')
const MOVERS = Math.max(1, Math.round(CLIENTS * 0.2))

if (HOST !== '127.0.0.1' && HOST !== 'localhost') {
  console.error('Banc réservé à un Reverb local (127.0.0.1).')
  process.exit(1)
}

const root = fileURLToPath(new URL('..', import.meta.url))
const vite = await createServer({ root, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' })
const load = (file) => vite.ssrLoadModule(file)
const { createCollabProvider } = await load('/src/model/collabProvider.ts')
const { createModelDoc } = await load('/src/model/modelDoc.ts')
const { exampleMcd, exampleLayout } = await load('/src/model/example.ts')
// La cadence vient du même module que l'application, s'il existe.
const presenceInterval = await load('/src/model/presenceRate.ts')
  .then((module) => module.presenceInterval)
  .catch(() => () => 66)

const channelName = `presence-documents.bench-${Date.now()}`
const initial = { mcd: exampleMcd, layout: { ...exampleLayout } }
const targetEntity = exampleMcd.entities[0].id

/* -------- Compteurs -------- */
const stats = { sent: 0, sentBytes: 0, received: 0, receivedBytes: 0 }
const sentByKind = new Map()
let joinWindow = null
const latencies = []
const pendingEdits = new Map()

function percentile(values, p) {
  if (values.length === 0) return NaN
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]
}

function sign(socketId, data) {
  const signature = createHmac('sha256', SECRET).update(`${socketId}:${channelName}:${data}`).digest('hex')
  return `${KEY}:${signature}`
}

function connectBot(index, { seed }) {
  const user = {
    id: 1000 + index,
    name: `Bot ${index}`,
    firstName: null,
    role: 'student',
    avatarBg: '#e0e7ff',
    avatarFg: '#1e1b4b',
  }
  const doc = createModelDoc(initial, { seed })
  const pusher = new Pusher(KEY, {
    cluster: 'mt1',
    wsHost: HOST,
    wsPort: PORT,
    forceTLS: false,
    enabledTransports: ['ws'],
    disableStats: true,
    channelAuthorization: {
      customHandler: ({ socketId }, callback) => {
        const channelData = JSON.stringify({ user_id: user.id, user_info: user })
        callback(null, { auth: sign(socketId, channelData), channel_data: channelData })
      },
    },
  })
  const channel = pusher.subscribe(channelName)
  const bot = { index, user, doc, pusher, channel, provider: null, live: false, present: 1 }

  const transport = {
    send: (event, payload) => {
      if (!bot.live) return
      const size = JSON.stringify(payload).length
      stats.sent += 1
      stats.sentBytes += size
      const kind = event === 'yjs-update' ? `yjs-update:${payload.kind}` : event
      sentByKind.set(kind, (sentByKind.get(kind) ?? 0) + 1)
      channel.trigger(`client-${event}`, payload)
    },
  }
  bot.provider = createCollabProvider({ sync: doc.sync, transport, me: user })

  for (const event of ['yjs-update', 'awareness', 'comments-changed']) {
    channel.bind(`client-${event}`, (payload) => {
      const size = JSON.stringify(payload).length
      stats.received += 1
      stats.receivedBytes += size
      if (joinWindow && joinWindow.open) joinWindow.bytes += size
      bot.provider.receive(event, payload)
    })
  }
  channel.bind('pusher:subscription_succeeded', (members) => {
    bot.present = members.count
    bot.live = true
    bot.provider.start()
  })
  channel.bind('pusher:member_added', () => { bot.present += 1 })
  channel.bind('pusher:member_removed', (member) => {
    bot.present -= 1
    bot.provider.forget(Number(member.id))
  })

  // Latence : la première fois que la modification attendue apparaît chez ce bot.
  const seen = new Set()
  doc.subscribe(() => {
    const name = doc.snapshot().mcd.entities.find((entity) => entity.id === targetEntity)?.name
    const sentAt = name !== undefined ? pendingEdits.get(name) : undefined
    if (sentAt !== undefined && bot.index !== 0 && !seen.has(name)) {
      seen.add(name)
      latencies.push(performance.now() - sentAt)
    }
  })
  return bot
}

/* -------- Mouvements humains -------- */
function startMotion(bot, mover, draws) {
  let cursor = mover ? { x: 200 + bot.index * 10, y: 200 } : null
  let target = cursor
  let pauseUntil = 0
  let draft = null
  // Ce que le pointeur fait, à 60 Hz, comme les évènements de la souris.
  const pointer = setInterval(() => {
    if (!mover) return
    const now = performance.now()
    if (now < pauseUntil) return
    const dx = target.x - cursor.x
    const dy = target.y - cursor.y
    if (Math.hypot(dx, dy) < 4) {
      target = { x: 50 + Math.random() * 900, y: 50 + Math.random() * 600 }
      if (Math.random() < 0.3) pauseUntil = now + 500 + Math.random() * 1500
      if (draws) draft = draft ? null : { from: { x: cursor.x, y: cursor.y } }
      return
    }
    cursor = { x: cursor.x + dx * 0.08 + (Math.random() - 0.5), y: cursor.y + dy * 0.08 + (Math.random() - 0.5) }
  }, 16)
  // Ce que l'application publie, à sa propre cadence.
  let timer = null
  const tick = () => {
    if (bot.live) bot.provider.publish({ cursor, selection: [], view: 'mcd', draft, ink: null, selectionBox: null })
    timer = setTimeout(tick, presenceInterval(bot.present))
  }
  tick()
  return () => { clearInterval(pointer); clearTimeout(timer) }
}

/* -------- Processeur et mémoire de Reverb -------- */
function reverbUsage() {
  if (!REVERB_PID) return null
  try {
    const out = execFileSync('powershell', ['-NoProfile', '-Command',
      `$p = Get-Process -Id ${Number(REVERB_PID)}; "$($p.CPU) $($p.WorkingSet64)"`], { encoding: 'utf8' }).trim()
    const [cpu, rss] = out.split(' ').map(Number)
    return { cpu, rss }
  } catch {
    return null
  }
}

/* -------- Déroulé -------- */
const bots = []
const stops = []
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

bots.push(connectBot(0, { seed: true }))
await delay(500)
for (let index = 1; index < CLIENTS; index += 1) {
  bots.push(connectBot(index, { seed: false }))
  await delay(40)
}
await delay(2000)
if (bots.some((bot) => !bot.live)) console.warn(`${bots.filter((bot) => !bot.live).length} bot(s) non connecté(s).`)

bots.forEach((bot) => stops.push(startMotion(bot, bot.index > 0 && bot.index <= MOVERS, bot.index === 1)))

// Mesure en régime établi.
Object.assign(stats, { sent: 0, sentBytes: 0, received: 0, receivedBytes: 0 })
sentByKind.clear()
const cpuStart = process.cpuUsage()
const reverbStart = reverbUsage()
const started = performance.now()
let seq = 0
const editor = setInterval(() => {
  seq += 1
  const name = `Bench${seq}`
  pendingEdits.set(name, performance.now())
  bots[0].doc.apply({ type: 'RENAME_ENTITY', id: targetEntity, name })
}, 2000)

await delay(SECONDS * 1000)
clearInterval(editor)
const elapsed = (performance.now() - started) / 1000
const steady = { ...stats }
const steadyKinds = [...sentByKind.entries()].map(([kind, count]) => `${kind} ${(count / ((performance.now() - started) / 1000)).toFixed(1)}`).join(', ')
const cpu = process.cpuUsage(cpuStart)
const reverbEnd = reverbUsage()

// Rafale d'arrivée : un dernier bot entre en cours de route.
joinWindow = { open: true, bytes: 0 }
const latecomer = connectBot(CLIENTS, { seed: false })
await delay(3000)
joinWindow.open = false
const latecomerSynced = latecomer.doc.snapshot().mcd.entities.length === exampleMcd.entities.length

stops.forEach((stop) => stop())
for (const bot of [...bots, latecomer]) {
  bot.provider.stop()
  bot.pusher.disconnect()
}
await vite.close()

const perSecond = (value) => (value / elapsed).toFixed(0)
const kb = (value) => (value / 1024).toFixed(1)
console.log(`\n### ${CLIENTS} participants (${MOVERS} en mouvement), ${elapsed.toFixed(0)} s\n`)
console.log('| Mesure | Valeur |')
console.log('| --- | --- |')
console.log(`| Messages envoyés au serveur, par seconde | ${perSecond(steady.sent)} |`)
console.log(`| Envois par type, par seconde | ${steadyKinds} |`)
console.log(`| Messages reçus par les clients, par seconde | ${perSecond(steady.received)} |`)
console.log(`| Reçus par client, par seconde | ${(steady.received / elapsed / CLIENTS).toFixed(1)} |`)
console.log(`| Ko envoyés au serveur, par seconde | ${kb(steady.sentBytes / elapsed)} |`)
console.log(`| Ko reçus par les clients, par seconde | ${kb(steady.receivedBytes / elapsed)} |`)
console.log(`| Latence d'une modification, p50 / p95 (ms) | ${percentile(latencies, 50).toFixed(0)} / ${percentile(latencies, 95).toFixed(0)} (${latencies.length} mesures) |`)
console.log(`| Ko reçus pendant une arrivée | ${kb(joinWindow.bytes)} (synchronisé : ${latecomerSynced ? 'oui' : 'non'}) |`)
console.log(`| Processeur du banc (Node), % d'un cœur | ${(((cpu.user + cpu.system) / 1e6 / elapsed) * 100).toFixed(0)} |`)
if (reverbStart && reverbEnd) {
  console.log(`| Processeur de Reverb, % d'un cœur | ${(((reverbEnd.cpu - reverbStart.cpu) / elapsed) * 100).toFixed(0)} |`)
  console.log(`| Mémoire de Reverb (Mo) | ${(reverbEnd.rss / 1024 / 1024).toFixed(0)} |`)
}
process.exit(0)
