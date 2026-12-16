/**
 * Migration runner — uses Supabase's /sql endpoint (available on paid plans)
 * or falls back to instructions for the SQL editor.
 *
 * Run: node scripts/migrate.mjs
 */

import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dir = dirname(fileURLToPath(import.meta.url))
const root = join(__dir, '..')

// Read env from .env.local
const env = readFileSync(join(root, '.env.local'), 'utf-8')
  .split('\n')
  .filter(l => l.includes('=') && !l.startsWith('#'))
  .reduce((acc, l) => {
    const [k, ...v] = l.split('=')
    acc[k.trim()] = v.join('=').trim()
    return acc
  }, {})

const SUPABASE_URL = env['NEXT_PUBLIC_SUPABASE_URL']
const SERVICE_KEY = env['SUPABASE_SERVICE_ROLE_KEY']

if (!SUPABASE_URL || SUPABASE_URL.includes('your-project')) {
  console.error('❌  Set NEXT_PUBLIC_SUPABASE_URL in .env.local first')
  process.exit(1)
}

const PROJECT_REF = SUPABASE_URL.replace('https://', '').split('.')[0]

async function runSQL(sql, label) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SERVICE_KEY,
      'Authorization': `Bearer ${SERVICE_KEY}`,
    },
    body: JSON.stringify({ sql }),
  })
  if (res.status === 404) return null  // RPC not available, will fall back
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`${label}: ${err}`)
  }
  return await res.json()
}

const migrations = [
  '001_initial_schema.sql',
  '002_seed_plans.sql',
  '003_demo_data.sql',
]

console.log(`\n📡 Connecting to: ${SUPABASE_URL}\n`)

let canRunSQL = false
try {
  const test = await runSQL('SELECT 1', 'test')
  canRunSQL = test !== null
} catch {}

if (canRunSQL) {
  for (const file of migrations) {
    const sql = readFileSync(join(root, 'supabase', 'migrations', file), 'utf-8')
    console.log(`⏳  Running ${file}...`)
    try {
      await runSQL(sql, file)
      console.log(`✅  ${file} done`)
    } catch (e) {
      console.error(`❌  ${file} failed:`, e.message.slice(0, 200))
    }
  }
} else {
  console.log('ℹ️  Direct SQL execution not available via REST.\n')
  console.log('Run these 3 files in the Supabase SQL editor — paste each one and click Run:\n')
  console.log(`  👉  https://supabase.com/dashboard/project/${PROJECT_REF}/editor\n`)
  for (const file of migrations) {
    console.log(`  📄  ${join(root, 'supabase', 'migrations', file)}`)
  }
  console.log('\nOr run via CLI after `supabase login`:')
  console.log(`  supabase db push --remote="postgresql://postgres:[PASSWORD]@db.${PROJECT_REF}.supabase.co:5432/postgres"`)
}

// Also print the user creation SQL
console.log('\n──────────────────────────────────────────────────────')
console.log('After migrations, create the demo owner account:')
console.log('  1. Supabase Dashboard → Authentication → Add User')
console.log('     Email: owner@luxe.sa   Password: Luxe1234!')
console.log('  2. Then run this SQL (replace the email if different):')
console.log(`
INSERT INTO public.user_profiles (id, tenant_id, role, full_name)
SELECT
  au.id,
  t.id,
  'salon_owner',
  'مالكة صالون لوكس'
FROM auth.users au
JOIN public.tenants t ON t.slug = 'luxe'
WHERE au.email = 'owner@luxe.sa'
ON CONFLICT (id) DO NOTHING;
`)
