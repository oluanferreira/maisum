'use client'


import { useEffect, useState } from 'react'
import { createClient } from '@/../lib/supabase/client'

interface Usage {
  id: string
  used_at: string
  receipt_item: string | null
  profiles: { full_name: string | null } | null
}

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
})

export default function OrdersPage() {
  const [orders, setOrders] = useState<Usage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const [limit, setLimit] = useState(20)
  const [hasMore, setHasMore] = useState(false)
  useEffect(() => {
    const client = createClient()
    let closed = false
    let pending = false

    async function refresh() {
      if (pending || document.hidden) return
      pending = true
      try {
        const { data: { user }, error: authError } = await client.auth.getUser()
        if (authError || !user) throw new Error('Sessão indisponível')
        const { data: restaurant, error: restaurantError } = await client.from('restaurants')
          .select('id').eq('admin_user_id', user.id).eq('is_active', true).limit(1).maybeSingle()
        if (restaurantError || !restaurant) throw new Error('Restaurante indisponível')
        const { data, error: queryError } = await client.from('coupons')
          .select('id, used_at, receipt_item, profiles:user_id(full_name)')
          .eq('restaurant_id', restaurant.id).eq('status', 'used')
          .not('used_at', 'is', null).order('used_at', { ascending: false }).limit(limit + 1)
          .returns<Usage[]>()
        if (queryError) throw queryError
        if (!closed) {
          setOrders((data ?? []).slice(0, limit))
          setHasMore((data ?? []).length > limit)
          setError(false)
        }
      } catch {
        if (!closed) setError(true)
      } finally {
        pending = false
        if (!closed) setLoading(false)
      }
    }

    void refresh()
    const timer = window.setInterval(refresh, 5000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      closed = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [limit])

  return (
    <main className="mx-auto w-full max-w-3xl space-y-5 p-5">
      <h1 className="text-3xl font-bold">Usos da unidade</h1>
      <p className="text-sm text-[#c3b7a9]">Confira quem gerou cada experiência, o item e o horário de Brasília. Os usos mais recentes aparecem primeiro.</p>
      {loading && <p role="status">Carregando pedidos…</p>}
      {error && <p role="alert">Não foi possível atualizar os pedidos. Tentando novamente…</p>}
      {!loading && !error && orders.length === 0 && <p>Nenhum uso registrado ainda.</p>}
      <ol className="space-y-3">
        {orders.map(order => (
          <li key={order.id} className="rounded-xl border border-neutral-200 bg-white p-4 text-neutral-900">
            <h2 className="font-semibold">{order.profiles?.full_name || 'Nome indisponível'}</h2>
            <p>Pedido: {order.receipt_item || 'Item não registrado'}</p>
            <time className="text-sm text-neutral-600" dateTime={order.used_at}>{dateTime.format(new Date(order.used_at))}</time>
          </li>
        ))}
      </ol>
      {hasMore && <button onClick={() => setLimit(value => value + 20)} className="rounded-full border px-4 py-2">Ver usos anteriores</button>}
    </main>
  )
}

