#!/usr/bin/env node
/**
 * Refresh a contiguous rank window of TWP SR players and record a presence sample.
 *
 * Loads names from Supabase (twp_players, ordered by na_sr_players asc) starting at
 * RANK_OFFSET for RANK_LIMIT rows, calls the Wynncraft v3 player endpoint serially
 * (500ms spacing), and writes:
 *   - twp_players          (upsert, ranked only)
 *   - twp_player_history   (insert, ranked only)
 *   - twp_player_presence  (insert, every fetched player)
 *
 * Dependency-free: uses Node's built-in fetch against the Supabase PostgREST API
 * directly, so the workflow can skip setup-node/npm ci.
 *
 * Env:
 *   SUPABASE_URL              — same value as VITE_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY — service_role key (bypasses RLS)
 *   RANK_OFFSET               — optional, defaults to 0 (zero-indexed)
 *   RANK_LIMIT                — optional, defaults to 20
 */

const SUPABASE_URL = (process.env.SUPABASE_URL ?? '').trim().replace(/\/$/, '')
const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
const RANK_OFFSET = parseInt(process.env.RANK_OFFSET ?? '0', 10)
const RANK_LIMIT = parseInt(process.env.RANK_LIMIT ?? '20', 10)

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('[twp] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const SUPA_HEADERS = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
}

const API_BASE = 'https://api.wynncraft.com/v3'
const UA = 'WynnExtrasBuilder-TWPUpdater/1.0'
const REQUEST_SPACING_MS = 500
const RATE_LIMIT_BACKOFF_MS = 30_000

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let lastRequestAt = 0
async function wynnFetch(name) {
  const wait = REQUEST_SPACING_MS - (Date.now() - lastRequestAt)
  if (wait > 0) await sleep(wait)
  lastRequestAt = Date.now()

  const url = `${API_BASE}/player/${encodeURIComponent(name)}`
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(10_000),
      })
      if (r.ok) return { ok: true, data: await r.json() }
      if (r.status === 429 || r.status === 503) {
        await sleep(RATE_LIMIT_BACKOFF_MS)
        lastRequestAt = Date.now()
        continue
      }
      return { ok: false, status: r.status }
    } catch (e) {
      if (attempt === 1) return { ok: false, error: String(e).slice(0, 160) }
      await sleep(1000)
    }
  }
  return { ok: false, error: 'exhausted retries' }
}

async function supaGet(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: SUPA_HEADERS })
  if (!r.ok) throw new Error(`GET ${path}: ${r.status} ${await r.text()}`)
  return r.json()
}

async function supaWrite(table, rows, { onConflict } = {}) {
  if (rows.length === 0) return
  const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : ''
  const prefer = onConflict
    ? 'resolution=merge-duplicates,return=minimal'
    : 'return=minimal'
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: 'POST',
    headers: { ...SUPA_HEADERS, Prefer: prefer },
    body: JSON.stringify(rows),
  })
  if (!r.ok) throw new Error(`${onConflict ? 'UPSERT' : 'INSERT'} ${table}: ${r.status} ${await r.text()}`)
}

async function main() {
  const start = Date.now()
  const tierLabel = `[twp o=${RANK_OFFSET} n=${RANK_LIMIT}]`

  const top = await supaGet(
    `twp_players?select=name&order=na_sr_players.asc&offset=${RANK_OFFSET}&limit=${RANK_LIMIT}`,
  )
  if (!top || top.length === 0) {
    console.log(`${tierLabel} no players in window, skipping`)
    return
  }
  const names = top.map((r) => r.name)
  console.log(`${tierLabel} refreshing ${names.length} players...`)

  const results = []
  for (const name of names) {
    const r = await wynnFetch(name)
    if (!r.ok) { results.push({ name, ok: false }); continue }
    const data = r.data
    const canonical = data?.username ?? name
    const online = Boolean(data?.online)
    const server = typeof data?.server === 'string' ? data.server : null
    const naSr = data?.ranking?.NASrPlayers
    const pfx = data?.guild ? (data.guild.prefix ?? '?') : 'N/A'
    const raids = data?.globalData?.raids ?? {}
    results.push({
      name: canonical,
      ok: true,
      online,
      server,
      ranked: naSr != null,
      entry: naSr != null ? {
        name: canonical,
        guild: pfx,
        na_sr_players: naSr,
        unknown_raids: raids?.list?.unknown ?? 0,
        total_raids: raids?.total ?? 0,
      } : null,
    })
  }

  const recordedAt = new Date().toISOString()
  const playersUpsert = []
  const historyInsert = []
  const presenceInsert = []
  let errors = 0

  for (const r of results) {
    if (!r.ok) { errors++; continue }
    presenceInsert.push({ name: r.name, online: r.online, server: r.server, recorded_at: recordedAt })
    if (r.ranked && r.entry) {
      playersUpsert.push({ ...r.entry, updated_at: recordedAt })
      historyInsert.push({
        name: r.entry.name,
        unknown_raids: r.entry.unknown_raids,
        recorded_at: recordedAt,
      })
    }
  }

  await supaWrite('twp_players', playersUpsert, { onConflict: 'name' })
  await supaWrite('twp_player_history', historyInsert)
  await supaWrite('twp_player_presence', presenceInsert)

  const elapsed = ((Date.now() - start) / 1000).toFixed(1)
  console.log(
    `${tierLabel} done in ${elapsed}s — fetched ${results.length}, ` +
    `upserted ${playersUpsert.length}, history ${historyInsert.length}, ` +
    `presence ${presenceInsert.length}, errors ${errors}`,
  )
}

main().catch((e) => {
  console.error('[twp] Fatal:', e)
  process.exit(1)
})
