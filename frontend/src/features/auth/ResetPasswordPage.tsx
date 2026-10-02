import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertTriangle, ShieldCheck } from 'lucide-react'
import { Field, PasswordInput } from '@/components/forms/Fields'
import { Button, ButtonLink } from '@/components/ui/Button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useI18n } from '@/hooks/useI18n'
import { sleep } from '@/utils/misc'
import { PasswordStrength, passwordScore } from './PasswordStrength'

export function ResetPasswordPage() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const [done, setDone] = useState(false)
  useDocumentTitle(t('Reset password', 'إعادة تعيين كلمة المرور'))

  const schema = z
    .object({
      password: z.string().min(8, t('Use at least 8 characters', 'استخدم 8 أحرف على الأقل')).refine((p) => passwordScore(p) >= 3, t('Choose a stronger password', 'اختر كلمة مرور أقوى')),
      confirm: z.string().min(1, t('Please confirm your password', 'يرجى تأكيد كلمة المرور')),
    })
    .refine((v) => v.password === v.confirm, { path: ['confirm'], message: t('Passwords do not match', 'كلمتا المرور غير متطابقتين') })
  type Values = z.infer<typeof schema>

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { password: '', confirm: '' } })

  const onSubmit = async () => {
    await sleep(900)
    setDone(true)
  }

  if (done) {
    return (
      <div className="animate-scale-in text-center" role="status">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-olive-50 text-olive ring-8 ring-olive-50/50">
          <ShieldCheck className="size-8" />
        </span>
        <h1 className="mt-6 text-2xl font-semibold text-forest">{t('Password updated', 'تم تحديث كلمة المرور')}</h1>
        <p className="mt-2 text-muted">{t('This was a simulated reset; demo account passwords are unchanged.', 'كانت هذه عملية محاكاة؛ لم تتغير كلمات مرور الحسابات التجريبية.')}</p>
        <ButtonLink to="/login" size="lg" className="mt-8 w-full">
          {t('Back to log in', 'العودة لتسجيل الدخول')}
        </ButtonLink>
      </div>
    )
  }

  return (
    <div>
      <h1 className="text-3xl font-bold text-forest">{t('Choose a new password', 'اختر كلمة مرور جديدة')}</h1>
      <p className="mt-2 text-sm text-muted">{t('Make it strong and unique to Qaryati.', 'اجعلها قوية وخاصة بحسابك في قريتي.')}</p>
      {!params.get('token') && (
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-gold/40 bg-gold-50 p-3.5 text-sm text-[#7a5f2b]" role="note">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          {t('No reset token in the link. In this demo you can still try the form.', 'لا يوجد رمز إعادة تعيين في الرابط. يمكنك تجربة النموذج في هذا العرض.')}
        </div>
      )}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-5">
        <Field label={t('New password', 'كلمة المرور الجديدة')} required error={errors.password?.message}>
          {(id, d) => <PasswordInput id={id} autoComplete="new-password" aria-describedby={d} invalid={!!errors.password} {...register('password')} />}
        </Field>
        <PasswordStrength password={watch('password') ?? ''} />
        <Field label={t('Confirm new password', 'تأكيد كلمة المرور الجديدة')} required error={errors.confirm?.message}>
          {(id, d) => <PasswordInput id={id} autoComplete="new-password" aria-describedby={d} invalid={!!errors.confirm} {...register('confirm')} />}
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? t('Updating…', 'جارٍ التحديث…') : t('Update password', 'تحديث كلمة المرور')}
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        <Link to="/login" className="font-semibold text-olive hover:text-accent-dark">
          {t('Back to log in', 'العودة لتسجيل الدخول')}
        </Link>
      </p>
    </div>
  )
}
