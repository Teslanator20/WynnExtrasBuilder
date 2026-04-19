import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'

const supabaseUrl = 'https://epzidupiloqanfmsgghr.supabase.co/'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVwemlkdXBpbG9xYW5mbXNnZ2hyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE3OTk5MjEsImV4cCI6MjA4NzM3NTkyMX0.JM3_gcuKgB3xlUrkd36uRaFLucH0t3iceMiyBEnqYHI'

const supabase = createClient(supabaseUrl, supabaseAnonKey)

const data = JSON.parse(readFileSync('public/data/twp_sr_results.json', 'utf8'))
const results = data.results || []

console.log(`Loaded ${results.length} players from static JSON (timestamp: ${data.timestamp})`)

const rows = results.map(r => ({
  name: r.name,
  guild: r.guild,
  na_sr_players: r.NASrPlayers,
  unknown_raids: r.unknownRaids ?? 0,
  total_raids: r.totalRaids ?? 0,
  updated_at: new Date().toISOString(),
}))

// Upsert in batches of 100
for (let i = 0; i < rows.length; i += 100) {
  const batch = rows.slice(i, i + 100)
  const { error } = await supabase.from('twp_players').upsert(batch, { onConflict: 'name' })
  if (error) {
    console.error(`Error upserting batch ${i}-${i + batch.length}:`, error.message)
  } else {
    console.log(`Upserted ${i + batch.length}/${rows.length}`)
  }
}

// Verify
const { data: check, error: checkErr } = await supabase
  .from('twp_players')
  .select('name', { count: 'exact', head: true })
if (checkErr) console.error('Verify error:', checkErr.message)
else console.log(`Done! Supabase now has ${check?.length ?? '?'} rows (count may need .count())`)

const { count } = await supabase
  .from('twp_players')
  .select('*', { count: 'exact', head: true })
console.log(`Total rows in twp_players: ${count}`)
