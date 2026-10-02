import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft, Mail, MailCheck } from 'lucide-react'
import { Field, Input } from '@/components/forms/Fields'
import { Button, ButtonLink } from '@/components/ui/Button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useI18n } from '@/hooks/useI18n'
import { sleep } from '@/utils/misc'

export function ForgotPasswordPage() {
  const { t } = useI18n()
  const [sentTo, setSentTo] = useState<string | null>(null)
  useDocumentTitle(t('Forgot password', 'نسيت كلمة المرور'))

  const schema = z.object({
    email: z.string().trim().min(1, t('Email is required', 'البريد الإلكتروني مطلوب')).email(t('Enter a valid email address', 'أدخل بريدًا إلكترونيًا صحيحًا')),
  })
  type Values = z.infer<typeof schema>
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } })

  const onSubmit = async (v: Values) => {
    await sleep(900)
    setSentTo(v.email)
  }

  if (sentTo) {
    return (
      <div className="animate-scale-in text-center" role="status">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-olive-50 text-olive ring-8 ring-olive-50/50">
          <MailCheck className="size-8" />
        </span>
        <h1 className="mt-6 text-2xl font-semibold text-forest">{t('Check your inbox', 'تحقّق من بريدك')}</h1>
        <p className="mt-2 text-muted">
          {t(
            `If an account exists for ${sentTo}, a reset link would be sent to it. This demo does not send email — use the link below to continue.`,
            `إذا كان هناك حساب مرتبط بـ ${sentTo} فسيُرسل إليه رابط لإعادة التعيين. هذا العرض لا يرسل بريدًا — استخدم الرابط أدناه للمتابعة.`,
          )}
        </p>
        <ButtonLink to="/reset-password?token=demo-token" size="lg" className="mt-8 w-full">
          {t('Open the reset link (demo)', 'افتح رابط إعادة التعيين (تجريبي)')}
        </ButtonLink>
        <button type="button" onClick={() => setSentTo(null)} className="mt-4 text-sm font-medium text-olive hover:text-accent-dark">
          {t('Use a different email', 'استخدم بريدًا آخر')}
        </button>
      </div>
    )
  }

  return (
    <div>
      <h1 className="text-3xl font-bold text-forest">{t('Forgot your password?', 'نسيت كلمة المرور؟')}</h1>
      <p className="mt-2 text-sm text-muted">{t('Enter the email you registered with and we will send you a link to choose a new password.', 'أدخل البريد الذي سجّلت به وسنرسل لك رابطًا لاختيار كلمة مرور جديدة.')}</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-5">
        <Field label={t('Email', 'البريد الإلكتروني')} required error={errors.email?.message}>
          {(id, d) => <Input id={id} type="email" dir="ltr" autoComplete="email" leading={<Mail className="size-4" />} aria-describedby={d} invalid={!!errors.email} {...register('email')} />}
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? t('Sending…', 'جارٍ الإرسال…') : t('Send reset link', 'إرسال رابط إعادة التعيين')}
        </Button>
      </form>
      <Link to="/login" className="mt-8 inline-flex items-center gap-1.5 text-sm font-medium text-olive hover:text-accent-dark">
        <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
        {t('Back to log in', 'العودة لتسجيل الدخول')}
      </Link>
    </div>
  )
}
