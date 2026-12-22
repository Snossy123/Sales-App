import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { LoginResponse } from '../api/types'
import { useAuthStore } from '../stores/authStore'
import { getDefaultRoute } from '../lib/permissions'
import { useOrgSettingsBootstrap } from '../hooks/useOrgSettings'

export function ChangePasswordPage() {
  useOrgSettingsBootstrap()
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [show, setShow] = useState(false)

  const mutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<LoginResponse>('/auth/password', {
        current_password: currentPassword || undefined,
        password,
        password_confirmation: passwordConfirmation,
      })
      return data
    },
    onSuccess: (data) => {
      setAuth(data.token, data.user)
      navigate(getDefaultRoute(data.user), { replace: true })
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    mutation.mutate()
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#eef3fb] px-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="mb-2 text-center text-2xl font-bold text-[#12315c]">تغيير كلمة المرور</h1>
        <p className="mb-6 text-center text-sm text-on-surface-variant">مطلوب قبل استخدام النظام لهذا الحساب.</p>
        <input
          type={show ? 'text' : 'password'}
          placeholder="كلمة المرور الحالية (إن وُجدت)"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="mb-3 w-full rounded-lg border px-3 py-2"
          dir="ltr"
          autoComplete="current-password"
        />
        <input
          type={show ? 'text' : 'password'}
          required
          minLength={8}
          placeholder="كلمة المرور الجديدة"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mb-3 w-full rounded-lg border px-3 py-2"
          dir="ltr"
          autoComplete="new-password"
        />
        <input
          type={show ? 'text' : 'password'}
          required
          minLength={8}
          placeholder="تأكيد كلمة المرور"
          value={passwordConfirmation}
          onChange={(e) => setPasswordConfirmation(e.target.value)}
          className="mb-3 w-full rounded-lg border px-3 py-2"
          dir="ltr"
          autoComplete="new-password"
        />
        <label className="mb-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          إظهار ما أكتبه
        </label>
        {mutation.isError && <p className="mb-3 text-sm text-error">{getErrorMessage(mutation.error)}</p>}
        <button type="submit" disabled={mutation.isPending} className="w-full rounded-lg bg-primary py-2 font-bold text-on-primary">
          حفظ والمتابعة
        </button>
      </form>
    </div>
  )
}
