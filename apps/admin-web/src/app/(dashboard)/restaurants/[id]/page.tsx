'use client'

export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { createClient } from '../../../../../lib/supabase/client'
import {
  isValidBrazilWhatsapp,
  maskBrazilWhatsapp,
} from '@maisum/shared'

const restaurantSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres'),
  address: z.string().min(5, 'Endereço deve ter pelo menos 5 caracteres'),
  city_id: z.string().uuid('Selecione uma cidade'),
  whatsapp: z
    .string()
    .refine(isValidBrazilWhatsapp, 'WhatsApp deve ter DDD e 9 digitos validos.'),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
})

type RestaurantFormData = z.infer<typeof restaurantSchema>

interface City {
  id: string
  name: string
}

import { updateRestaurant, updateRestaurantImages } from './actions'

export default function RestaurantEditPage() {
  const params = useParams()
  const router = useRouter()
  const supabase = createClient()
  const restaurantId = params.id as string
  const [cities, setCities] = useState<City[]>([])
  const [existingPhotos, setExistingPhotos] = useState<string[]>([])
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [removedPhotos, setRemovedPhotos] = useState<string[]>([])
  const [success, setSuccess] = useState('')
  const [newPhotos, setNewPhotos] = useState<File[]>([])
  const [newPreviews, setNewPreviews] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<RestaurantFormData>({
    resolver: zodResolver(restaurantSchema),
  })

  useEffect(() => {
    loadCities()
    loadRestaurant()
  }, [restaurantId])

  async function loadCities() {
    const { data } = await supabase.from('cities').select('id, name').order('name')
    if (data) setCities(data)
  }

  async function loadRestaurant() {
    setLoading(true)
    const { data, error: fetchError } = await supabase
      .from('restaurants')
      .select('*')
      .eq('id', restaurantId)
      .single()

    if (fetchError || !data) {
      setError('Restaurante não encontrado')
      setLoading(false)
      return
    }

    reset({
      name: data.name,
      address: data.address,
      city_id: data.city_id,
      whatsapp: maskBrazilWhatsapp(data.whatsapp || data.phone || ''),
      latitude: data.latitude,
      longitude: data.longitude,
    })

    setExistingPhotos(data.photos || [])
    setLogoUrl(data.logo_url || null)
    setLoading(false)
  }

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || [])
    const totalPhotos = existingPhotos.length + newPhotos.length + files.length
    if (totalPhotos > 5) {
      setError('Máximo de 5 fotos permitidas no total')
      return
    }

    const updated = [...newPhotos, ...files]
    setNewPhotos(updated)

    const previews = files.map((file) => URL.createObjectURL(file))
    setNewPreviews((prev) => [...prev, ...previews])
  }

  function removeNewPhoto(index: number) {
    URL.revokeObjectURL(newPreviews[index])
    setNewPhotos((prev) => prev.filter((_, i) => i !== index))
    setNewPreviews((prev) => prev.filter((_, i) => i !== index))
  }

  function removeExistingPhoto(photoUrl: string) {
    setExistingPhotos((prev) => prev.filter((p) => p !== photoUrl))
    setRemovedPhotos((prev) => [...prev, photoUrl])
  }

  function handleLogoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null
    if (!file) return
    setLogoFile(file)
    setRemoveLogo(false)
    setLogoPreview(URL.createObjectURL(file))
  }

  async function onSubmit(data: RestaurantFormData) {
    setSubmitting(true)
    setError('')

    try {
      const result = await updateRestaurant(restaurantId, data)

      if (!result.ok) {
        throw new Error(result.error)
      }

      // 2. Imagens (logo + capa/galeria) via server action, com erro visível
      const imageForm = new FormData()
      if (logoFile) imageForm.set('logoFile', logoFile)
      if (removeLogo) imageForm.set('removeLogo', 'true')
      for (const photo of newPhotos) imageForm.append('photoFiles', photo)
      for (const url of removedPhotos) imageForm.append('removePhotos', url)

      const imageResult = await updateRestaurantImages(restaurantId, imageForm)
      if (!imageResult.ok) {
        throw new Error(imageResult.error || 'Erro ao salvar as imagens')
      }

      setLogoUrl(imageResult.logo_url ?? null)
      setExistingPhotos(imageResult.photos || [])
      setLogoFile(null)
      setLogoPreview(null)
      setRemoveLogo(false)
      setNewPhotos([])
      setNewPreviews([])
      setRemovedPhotos([])
      setSuccess('Restaurante e imagens salvos e confirmados.')
      router.refresh()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao atualizar restaurante'
      setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-neutral-500">Carregando...</p>
      </div>
    )
  }

  const totalPhotos = existingPhotos.length + newPhotos.length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link
          href="/restaurants"
          className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm text-neutral-600 transition-colors hover:bg-neutral-50"
        >
          Voltar
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Editar Restaurante</h1>
          <p className="text-neutral-600">Atualizar informações do restaurante</p>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* Form */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="max-w-2xl space-y-6 rounded-lg border border-neutral-200 bg-white p-6 shadow-sm"
      >
        {/* Name */}
        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-700">Nome *</label>
          <input
            type="text"
            {...register('name')}
            className="h-12 w-full rounded-lg border border-neutral-300 px-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
            placeholder="Nome do restaurante"
          />
          {errors.name && (
            <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>
          )}
        </div>

        {/* Address */}
        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-700">Endereço *</label>
          <input
            type="text"
            {...register('address')}
            className="h-12 w-full rounded-lg border border-neutral-300 px-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
            placeholder="Endereço completo"
          />
          {errors.address && (
            <p className="mt-1 text-xs text-red-600">{errors.address.message}</p>
          )}
        </div>

        {/* City */}
        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-700">Cidade *</label>
          <select
            {...register('city_id')}
            className="h-12 w-full rounded-lg border border-neutral-300 px-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
          >
            <option value="">Selecione uma cidade</option>
            {cities.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </select>
          {errors.city_id && (
            <p className="mt-1 text-xs text-red-600">{errors.city_id.message}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-700">WhatsApp</label>
          <div className="flex h-12 overflow-hidden rounded-lg border border-neutral-300 focus-within:border-orange-500 focus-within:ring-1 focus-within:ring-orange-500">
            <span className="flex items-center border-r border-neutral-200 bg-neutral-50 px-3 text-sm font-medium text-neutral-700">
              +55
            </span>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={15}
              {...register('whatsapp', {
                onChange: (event) => {
                  setValue('whatsapp', maskBrazilWhatsapp(event.target.value), {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                },
              })}
              className="h-full w-full px-3 text-sm focus:outline-none"
              placeholder="(77) 99999-9999"
            />
          </div>
          {errors.whatsapp && (
            <p className="mt-1 text-xs text-red-600">{errors.whatsapp.message}</p>
          )}
        </div>

        {/* Coordinates */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-neutral-700">Latitude *</label>
            <input
              type="number"
              step="any"
              {...register('latitude')}
              className="h-12 w-full rounded-lg border border-neutral-300 px-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
              placeholder="-13.8569"
            />
            {errors.latitude && (
              <p className="mt-1 text-xs text-red-600">{errors.latitude.message}</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-neutral-700">Longitude *</label>
            <input
              type="number"
              step="any"
              {...register('longitude')}
              className="h-12 w-full rounded-lg border border-neutral-300 px-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
              placeholder="-40.0853"
            />
            {errors.longitude && (
              <p className="mt-1 text-xs text-red-600">{errors.longitude.message}</p>
            )}
          </div>
        </div>

        {/* Logotipo */}
        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-700">
            Logotipo
          </label>
          {(logoPreview || (logoUrl && !removeLogo)) && (
            <div className="mb-3 flex items-center gap-3">
              <img
                src={logoPreview || logoUrl || ''}
                alt="Logotipo do restaurante"
                className="h-24 w-24 rounded-lg border border-neutral-200 object-cover"
              />
              <button
                type="button"
                onClick={() => { setLogoFile(null); setLogoPreview(null); setRemoveLogo(true) }}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
              >
                Remover logotipo
              </button>
            </div>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleLogoSelect}
            className="w-full text-sm text-neutral-600 file:mr-4 file:rounded-lg file:border-0 file:bg-orange-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-orange-600 hover:file:bg-orange-100"
          />
          <p className="mt-1 text-xs text-neutral-500">
            JPG, PNG ou WebP até 8 MB. A primeira foto da galeria abaixo é a capa.
          </p>
        </div>

        {/* Existing Photos */}
        {existingPhotos.length > 0 && (
          <div>
            <label className="mb-2 block text-sm font-medium text-neutral-700">
              Fotos atuais
            </label>
            <div className="flex flex-wrap gap-3">
              {existingPhotos.map((photoUrl, index) => (
                <div key={index} className="group relative">
                  <img
                    src={photoUrl}
                    alt={`Foto ${index + 1}`}
                    className="h-24 w-24 rounded-lg border border-neutral-200 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeExistingPhoto(photoUrl)}
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-xs text-white shadow-sm hover:bg-red-600"
                  >
                    X
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* New Photos */}
        <div>
          <label className="mb-1 block text-sm font-medium text-neutral-700">
            Foto de capa e galeria ({totalPhotos}/5)
          </label>
          <input
            type="file"
            multiple
            accept="image/*"
            onChange={handlePhotoSelect}
            disabled={totalPhotos >= 5}
            className="w-full text-sm text-neutral-600 file:mr-4 file:rounded-lg file:border-0 file:bg-orange-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-orange-600 hover:file:bg-orange-100"
          />
          {newPreviews.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-3">
              {newPreviews.map((preview, index) => (
                <div key={index} className="group relative">
                  <img
                    src={preview}
                    alt={`Nova foto ${index + 1}`}
                    className="h-24 w-24 rounded-lg border border-neutral-200 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeNewPhoto(index)}
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-xs text-white shadow-sm hover:bg-red-600"
                  >
                    X
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Submit */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-orange-600 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Salvando...' : 'Salvar Alterações'}
          </button>
          <Link
            href="/restaurants"
            className="rounded-lg border border-neutral-300 px-6 py-3 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-50"
          >
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  )
}
