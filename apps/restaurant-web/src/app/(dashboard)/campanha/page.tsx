import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/../lib/supabase/server'

export const dynamic = 'force-dynamic'

const weekdays = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

type Rule = {
  available_days: number[] | null
  available_hours_start: string | null
  available_hours_end: string | null
}

function schedule(rule: Rule) {
  const days = [...new Set(rule.available_days ?? [])].sort((a, b) => a - b)
  const label = days.length === 7 ? 'Todos os dias' : days.map(day => weekdays[day]).join(', ') || 'Dias não informados'
  const start = rule.available_hours_start?.slice(0, 5)
  const end = rule.available_hours_end?.slice(0, 5)
  if (start && end) return label + ' · ' + start + ' às ' + end
  return [label, start && 'A partir de ' + start, end && 'Até ' + end].filter(Boolean).join(' · ')
}

export default async function CampaignPage() {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) redirect('/login')
  const { data: units, error } = await db.from('restaurants')
    .select('id,name,address,is_active,experience_reuse_interval_days,benefits(id,name,description,original_price,photo_url,promo_description,is_active),benefit_rules(id,benefit_id,available_days,available_hours_start,available_hours_end,is_active)')
    .eq('admin_user_id', user.id).order('name')
  return <section className="space-y-6">
    <h1 className="text-3xl font-bold">Minha campanha</h1>
    {error ? <p role="alert">Não foi possível carregar a campanha. <Link href="/campanha" className="underline">Tentar novamente</Link></p> :
      !units?.length ? <p>Nenhuma unidade vinculada a esta conta.</p> :
      units.map(unit => {
        const rules = unit.benefit_rules.filter(rule => rule.is_active)
        const hours = rules.filter(rule => !rule.benefit_id).sort((a,b) =>
          Math.min(...(a.available_days ?? [])) - Math.min(...(b.available_days ?? [])) ||
          (a.available_hours_start ?? '').localeCompare(b.available_hours_start ?? ''))
        return <article key={unit.id} className="space-y-5 rounded-2xl border border-[#332b20] bg-[#19150e] p-4">
          <header>
            <p className="text-sm text-[#ff977e]">{unit.is_active ? 'Unidade ativa' : 'Unidade inativa'}</p>
            <h2 className="text-xl font-semibold">{unit.name}</h2>
            {unit.address && <p className="mt-1 text-sm text-[#c3b7a9]">{unit.address}</p>}
          </header>
          <section><h3 className="mb-2 font-semibold">Dias e horários da promoção</h3>
            {hours.length ? <ul>{hours.map(rule => <li key={rule.id}>{schedule(rule)}</li>)}</ul> : <p>Horários da unidade não cadastrados.</p>}
            {unit.experience_reuse_interval_days != null && <p className="mt-2 text-sm text-[#c3b7a9]">Intervalo para novo uso: {unit.experience_reuse_interval_days} dias</p>}
          </section>
          <section><h3 className="mb-2 font-semibold">Itens da campanha</h3>
            {unit.benefits.length ? <ul className="divide-y divide-[#332b20]">
              {unit.benefits.slice().sort((a,b) => a.name.localeCompare(b.name,'pt-BR')).map(item =>
                <li key={item.id} className="flex gap-3 py-3">
                  {item.photo_url && <img src={item.photo_url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
                  <div><strong>{item.name}</strong>{!item.is_active && <span className="ml-2 text-sm">Inativo</span>}
                    <p>{item.original_price == null ? 'Preço sob consulta' : reais.format(item.original_price / 100)}</p>
                    {item.promo_description && <p className="text-sm text-[#ff977e]">{item.promo_description}</p>}
                    {item.description && item.description !== item.name && <p className="text-sm text-[#c3b7a9]">{item.description}</p>}
                    {rules.filter(rule => rule.benefit_id === item.id).map(rule => <p key={rule.id} className="text-sm">{schedule(rule)}</p>)}
                  </div>
                </li>)}
            </ul> : <p>Nenhum item cadastrado.</p>}
          </section>
        </article>
      })}
    <a href="https://wa.me/5577999571376?text=Ol%C3%A1%2C%20sou%20parceiro%20do%20%2BUM%20e%20preciso%20de%20ajuda." className="flex min-h-12 items-center justify-center rounded-full bg-[#ff7959] px-5 py-3 font-semibold text-[#17110b]">Falar com suporte</a>
  </section>
}

