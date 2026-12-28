import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { AuthUser } from '../api/types'
import { ProfileAvatar, type ProfileAvatarVariant } from './ProfileAvatar'
import { ToastBanner } from './ToastBanner'

type ProfileEntityType = 'customer' | 'employee' | 'user'

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const MAX_BYTES = 10 * 1024 * 1024

interface ProfilePhotoResponse {
  profile_photo_url: string | null
  user?: AuthUser
}

interface ProfilePhotoUploaderProps {
  entityType: ProfileEntityType
  entityId?: number
  name: string
  photoUrl?: string | null
  variant: ProfileAvatarVariant
  canEdit?: boolean
  canDelete?: boolean
  readOnlyHint?: string
  helperNote?: string
  queryKeys?: string[][]
  onUpdated?: (photoUrl: string | null, user?: AuthUser) => void
  layout?: 'horizontal' | 'vertical'
}

export function ProfilePhotoUploader({
  entityType,
  entityId,
  name,
  photoUrl,
  variant,
  canEdit = true,
  canDelete = true,
  readOnlyHint,
  helperNote,
  queryKeys = [],
  onUpdated,
  layout = 'horizontal',
}: ProfilePhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const queryClient = useQueryClient()
  const [preview, setPreview] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')

  const endpointBase =
    entityType === 'user'
      ? '/auth/me'
      : entityType === 'customer'
        ? `/customers/${entityId}`
        : `/employees/${entityId}`

  const invalidate = async (nextUrl: string | null, updatedUser?: AuthUser) => {
    for (const key of queryKeys) {
      await queryClient.invalidateQueries({ queryKey: key })
    }
    onUpdated?.(nextUrl, updatedUser)
  }

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData()
      formData.append('photo', file)
      const { data } = await api.post<ProfilePhotoResponse>(
        `${endpointBase}/profile-photo`,
        formData,
      )
      return data
    },
    onSuccess: async (data) => {
      setPreview(null)
      setError('')
      await invalidate(data.profile_photo_url, data.user)
      setToast('تم تحديث الصورة الشخصية بنجاح')
    },
    onError: (err) => {
      setPreview(null)
      setError(getErrorMessage(err))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.delete<ProfilePhotoResponse>(`${endpointBase}/profile-photo`)
      return data
    },
    onSuccess: async (data) => {
      setPreview(null)
      setError('')
      await invalidate(null, data?.user)
      setToast('تم حذف الصورة الشخصية')
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const handleFile = (file: File) => {
    setError('')
    setToast('')
    if (!ALLOWED_TYPES.has(file.type)) {
      setError('نوع الملف غير مدعوم. يُسمح فقط بصور PNG أو JPG أو WEBP.')
      return
    }
    if (file.size > MAX_BYTES) {
      setError('حجم الصورة يتجاوز الحد الأقصى المسموح (10 ميجابايت).')
      return
    }

    const reader = new FileReader()
    reader.onload = () => setPreview(reader.result as string)
    reader.readAsDataURL(file)
    uploadMutation.mutate(file)
  }

  const displayUrl = preview ?? photoUrl
  const busy = uploadMutation.isPending || deleteMutation.isPending
  const isVertical = layout === 'vertical'

  return (
    <div
      className={`flex shrink-0 gap-md ${
        isVertical ? 'flex-col items-center text-center' : 'flex-wrap items-center'
      }`}
    >
      <ProfileAvatar name={name} photoUrl={displayUrl} variant={variant} size="lg" />

      {canEdit ? (
        <div className="min-w-0">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleFile(file)
              e.target.value = ''
            }}
          />
          <div className={`flex flex-wrap gap-sm ${isVertical ? 'justify-center' : ''}`}>
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="rounded-lg bg-primary px-md py-1.5 text-xs font-bold text-on-primary transition-colors hover:opacity-90 disabled:opacity-50"
            >
              {uploadMutation.isPending
                ? 'جاري الرفع...'
                : photoUrl
                  ? 'استبدال الصورة'
                  : 'رفع صورة'}
            </button>
            {photoUrl && canDelete && (
              <button
                type="button"
                disabled={busy}
                onClick={() => deleteMutation.mutate()}
                className="rounded-lg border border-error/30 px-sm py-1.5 text-xs font-medium text-error transition-colors hover:bg-error/5 disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'جاري الحذف...' : 'حذف'}
              </button>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-tight text-on-surface-variant">
            PNG أو JPG أو WEBP، بحد أقصى 10MB
          </p>
          {helperNote && (
            <p className="mt-1 text-[11px] leading-tight text-on-surface-variant">{helperNote}</p>
          )}
          {error && (
            <p role="alert" className="mt-1 max-w-[240px] text-xs font-medium text-error">
              {error}
            </p>
          )}
        </div>
      ) : readOnlyHint ? (
        <p className="text-sm text-on-surface-variant">{readOnlyHint}</p>
      ) : null}

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}
    </div>
  )
}
