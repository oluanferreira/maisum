import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { UnitForm } from './unit-form'

export default async function Panel({params}: {params: Promise<{id:string}>}) {
  const {id} = await params
  const db = await createClient()
  const {data:{user}} = await db.auth.getUser()
  if (!user) notFound()
  const {data:profile} = await db.from('profiles').select('role').eq('id',user.id).single()
  if (profile?.role !== 'super_admin') notFound()
  const [unit, dishes, rules, reports] = await Promise.all([
    db.from('restaurants').select('name').eq('id',id).single(),
    db.from('benefits').select('id,name,description,original_price,photo_url').eq('restaurant_id',id).order('name'),
    db.from('benefit_rules').select('id,available_days,available_hours_start,available_hours_end,benefit_id').eq('restaurant_id',id).eq('is_active',true),
    db.from('experience_refusals').select('*').eq('restaurant_id',id).order('created_at',{ascending:false})
  ])
  if (!unit.data) notFound()
  if (dishes.error || rules.error || reports.error) throw Error('Erro ao carregar o painel')
  return <main className="mx-auto max-w-3xl space-y-6 p-6">
    <Link href="/restaurants">← Parceiros</Link><h1 className="text-3xl font-bold">{unit.data.name}</h1>
    <Link className="underline" href={`/restaurants/${id}`}>Editar cadastro</Link>
    <h2 className="text-xl font-bold">Pratos e preços</h2>
    {dishes.data.map(d=><UnitForm key={d.id} unit={id} dish={d}/>)}
    <h2 className="text-xl font-bold">Horários das experiências</h2>
    {rules.data.map(r=><UnitForm key={r.id} unit={id} rule={r} label={dishes.data.find(d=>d.id===r.benefit_id)?.name || 'Unidade'}/>)}
    <UnitForm unit={id} newRule/>
    <h2 className="text-xl font-bold">Recusas</h2>
    {!reports.data.length && <p>Nenhuma recusa registrada.</p>}
    {reports.data.map(r=><UnitForm key={r.coupon_id} unit={id} report={r}/>)}
  </main>
}
