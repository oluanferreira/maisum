'use server'

import { createClient } from '../../../../../lib/supabase/server'
import { fetchCoordinates } from '@/lib/geocode'
import { revalidatePath } from 'next/cache'
import { normalizeBrazilWhatsapp } from '@maisum/shared'

export async function updateRestaurant(id: string, formData: any) {
  const supabase = await createClient()

  // 1. Verify session
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return { ok: false, error: 'Sessão expirada. Faça login novamente.' }
  }

  // 2. Verify admin role
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profile?.role !== 'super_admin') {
    return { ok: false, error: 'Acesso negado: apenas administradores.' }
  }

  // 3. Resolve city name for geocoding fallback
  let cityName = ''
  if (formData.city_id) {
    const { data: city } = await supabase
      .from('cities')
      .select('name')
      .eq('id', formData.city_id)
      .single()
    cityName = city?.name || ''
  }

  // 4. Best-effort geocoding
  const coords = await fetchCoordinates({
    address: formData.address,
    city: cityName,
  })

  // 5. Update database
  const { error: updateError } = await supabase
    .from('restaurants')
    .update({
      name: formData.name,
      description: null,
      address: formData.address,
      city_id: formData.city_id,
      phone: null,
      whatsapp: normalizeBrazilWhatsapp(formData.whatsapp),
      cuisine_type: null,
      latitude: coords?.lat ?? formData.latitude,
      longitude: coords?.lng ?? formData.longitude,
      is_active: true, // Garante que continue ativo
    })
    .eq('id', id)

  if (updateError) {
    return { ok: false, error: updateError.message }
  }

  revalidatePath('/restaurants')
  revalidatePath(`/restaurants/${id}`)
  
  return { ok: true }
}

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
const MAX_IMAGE_BYTES = 8 * 1024 * 1024

function validateImage(file: File, label: string) {
  const ext = IMAGE_TYPES[file.type]
  if (!ext) return { ok: false as const, error: `${label}: formato não suportado. Use JPG, PNG ou WebP.` }
  if (file.size === 0) return { ok: false as const, error: `${label}: arquivo vazio.` }
  if (file.size > MAX_IMAGE_BYTES) return { ok: false as const, error: `${label}: imagem acima de 8 MB.` }
  return { ok: true as const, ext }
}

async function createStorageClient(sessionClient: Awaited<ReturnType<typeof createClient>>) {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) return sessionClient
  const { createClient: createSupabaseClient } = await import('@supabase/supabase-js')
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) as unknown as typeof sessionClient
}

/**
 * Edição total de imagens do restaurante pelo admin: logotipo (logo_url),
 * capa/galeria (photos, primeira é a capa) com troca e remoção.
 * Upload e update acontecem no servidor; qualquer falha retorna erro
 * explícito e a linha é relida para confirmar o que persistiu.
 */
export async function updateRestaurantImages(id: string, formData: FormData) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { ok: false, error: 'Sessão expirada. Faça login novamente.' }

  const { data: profile } = await supabase
    .from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'super_admin') {
    return { ok: false, error: 'Acesso negado: apenas administradores.' }
  }

  const { data: current, error: currentError } = await supabase
    .from('restaurants').select('id, logo_url, photos').eq('id', id).single()
  if (currentError || !current) return { ok: false, error: 'Restaurante não encontrado.' }

  const storage = await createStorageClient(supabase)
  const bucket = storage.storage.from('restaurant-photos')
  const uploadedPaths: string[] = []

  async function upload(file: File, path: string, label: string) {
    const v = validateImage(file, label)
    if (!v.ok) throw new Error(v.error)
    const finalPath = `${path}.${v.ext}`
    const { error } = await bucket.upload(finalPath, file, {
      upsert: true,
      contentType: file.type,
    })
    if (error) throw new Error(`${label}: falha no upload (${error.message}).`)
    uploadedPaths.push(finalPath)
    const { data } = bucket.getPublicUrl(finalPath)
    return `${data.publicUrl}?v=${Date.now()}`
  }

  try {
    let logoUrl: string | null = current.logo_url ?? null
    let photos: string[] = Array.isArray(current.photos) ? [...current.photos] : []

    const removeLogo = formData.get('removeLogo') === 'true'
    const logoFile = formData.get('logoFile')
    if (logoFile instanceof File && logoFile.size > 0) {
      logoUrl = await upload(logoFile, `logos/${id}`, 'Logotipo')
    } else if (removeLogo) {
      logoUrl = null
    }

    const removed = formData.getAll('removePhotos').map(String)
    if (removed.length) photos = photos.filter((p) => !removed.includes(p))

    const photoFiles = formData.getAll('photoFiles')
      .filter((f): f is File => f instanceof File && f.size > 0)
    if (photos.length + photoFiles.length > 5) {
      return { ok: false, error: 'Máximo de 5 fotos na galeria (a primeira é a capa).' }
    }
    for (const [index, file] of photoFiles.entries()) {
      const url = await upload(
        file,
        `${id}/${Date.now()}-${index}-${Math.random().toString(36).slice(2)}`,
        `Foto ${index + 1}`,
      )
      photos.push(url)
    }

    const { data: updated, error: updateError } = await storage
      .from('restaurants')
      .update({ logo_url: logoUrl, photos })
      .eq('id', id)
      .select('id, logo_url, photos')
      .single()
    if (updateError) throw new Error(`Falha ao salvar as imagens (${updateError.message}).`)
    if (!updated) throw new Error('As imagens não foram confirmadas no cadastro. Tente novamente.')

    // Remoção física só depois de confirmar a linha.
    const removedPaths = removed
      .map((url) => url.split('/restaurant-photos/')[1]?.split('?')[0])
      .filter((p): p is string => Boolean(p))
    if (removedPaths.length) await bucket.remove(removedPaths)

    revalidatePath('/restaurants')
    revalidatePath(`/restaurants/${id}`)
    return { ok: true, logo_url: updated.logo_url, photos: updated.photos }
  } catch (err) {
    if (uploadedPaths.length) await bucket.remove(uploadedPaths).catch(() => undefined)
    return { ok: false, error: err instanceof Error ? err.message : 'Erro ao salvar as imagens.' }
  }
}
