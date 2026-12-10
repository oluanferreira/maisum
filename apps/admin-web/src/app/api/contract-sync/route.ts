import { createClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase/config'
import { issueCampaignContract } from '@/lib/issue-campaign-contract'

export const maxDuration = 60
const endpoint = 'https://portal.clawtobusiness.com/api/v1/contracts'
const template = '70183081-d71c-4e8f-a53e-c35538d7fdaf'

export async function POST(request: Request) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization') || '')
  if (!match) return new Response(null, { status: 403 })
  const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } })
  if (!process.env.CONTRACT_SYNC_PROOF) return new Response(null, { status: 503 })
  const secret = match[1] + '.' + process.env.CONTRACT_SYNC_PROOF.trim()
  const { data: jobs, error } = await db.rpc('claim_partner_contract_checks', { p_secret: secret })
  if (error) return new Response(null, { status: error.code === '42501' ? 403 : 500 })
  const headers = { Authorization: 'Bearer ' + process.env.CLAW_CONTRACTS_API_KEY }
  const results = await Promise.allSettled(jobs.map(async (job: {
    unit: string; draft: string; provider: string | null; email: string;
    snapshot: Parameters<typeof issueCampaignContract>[1]
  }) => {
    let provider: string, state: string, deliveryIssue: boolean | null = null
    if (job.provider) {
      const res = await fetch(endpoint + '/' + encodeURIComponent(job.provider), {
        headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
      })
      if (!res.ok) throw Error('Falha ao consultar contrato')
      const { contract } = await res.json()
      if (contract?.id !== job.provider || contract.reference !== 'maisum-' + job.draft)
        throw Error('Referência divergente')
      provider = job.provider
      state = contract.status === 'sent' && contract.expired ? 'expired' : contract.status
    } else {
      const issued = await issueCampaignContract(job.email, job.snapshot)
      provider = issued.id
      state = issued.status
      deliveryIssue = issued.emailOk === false
    }
    const save = await db.rpc('record_partner_contract_check', {
      p_secret: secret, p_unit: job.unit, p_draft: job.draft, p_provider: provider,
      p_state: state, p_delivery_issue: deliveryIssue,
    })
    if (save.error) throw Error('Falha ao registrar contrato')
  }))
  if (results.some(result => result.status === 'rejected')) return new Response(null, { status: 502 })
  if ((await request.json()).probe === true) {
    const response = await fetch(endpoint + '/templates', { headers, cache: 'no-store', redirect: 'error' })
    const ok = response.ok && (await response.json()).templates?.some((t: {id:string}) => t.id === template)
    return Response.json({ templateAuthorized: Boolean(ok) }, { status: ok ? 200 : 502 })
  }
  return Response.json({ processed: results.length })
}

