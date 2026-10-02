import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CheckCircle2, Clock, Info, Mail, MapPin, Phone, Send } from 'lucide-react'
import { PageHero } from '@/components/layout/Sections'
import { Field, Input, Select, Textarea } from '@/components/forms/Fields'
import { Button } from '@/components/ui/Button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useI18n } from '@/hooks/useI18n'
import { useToast } from '@/hooks/useToast'
import { sleep } from '@/utils/misc'
import { cn, container } from '@/utils/cn'

export function ContactPage() {
  const { t } = useI18n()
  const toast = useToast()
  const [sentTo, setSentTo] = useState<string | null>(null)
  useDocumentTitle(t('Contact', 'تواصل معنا'))

  const schema = z.object({
    name: z.string().trim().min(2, t('Please enter your name', 'يرجى إدخال اسمك')),
    email: z.string().trim().email(t('Enter a valid email address', 'أدخل بريدًا إلكترونيًا صحيحًا')),
    subject: z.string().min(1, t('Choose a subject', 'اختر موضوع الرسالة')),
    message: z.string().trim().min(20, t('Message should be at least 20 characters', 'يجب ألا تقل الرسالة عن 20 حرفًا')).max(2000, t('Message is too long', 'الرسالة طويلة جدًا')),
  })
  type Values = z.infer<typeof schema>

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: '', email: '', subject: '', message: '' } })

  const onSubmit = async (values: Values) => {
    await sleep(900)
    setSentTo(values.email)
    reset()
    toast.success(t('Message received (demo)', 'تم استلام الرسالة (عرض تجريبي)'), t('Nothing was sent — this form is a frontend demonstration.', 'لم يُرسل شيء فعليًا — هذا النموذج للعرض فقط.'))
  }

  const messageLength = watch('message')?.length ?? 0

  const info = [
    { icon: Mail, label: t('Email', 'البريد الإلكتروني'), value: 'hello@qaryati.demo', ltr: true },
    { icon: Phone, label: t('Phone', 'الهاتف'), value: '+970 2 000 0000', ltr: true },
    { icon: MapPin, label: t('Office', 'المكتب'), value: t('Ramallah, Palestine', 'رام الله، فلسطين') },
    { icon: Clock, label: t('Hours', 'ساعات العمل'), value: t('Sun – Thu, 9:00 – 16:00', 'الأحد – الخميس، 9:00 – 16:00') },
  ]

  return (
    <div>
      <PageHero
        crumbs={[{ label: t('Home', 'الرئيسية'), to: '/' }, { label: t('Contact', 'تواصل معنا') }]}
        eyebrow={t('Contact us', 'تواصل معنا')}
        title={t('Share what you know', 'شاركنا ما تعرفه')}
        body={t(
          'Corrections, family documents, a source we missed, or a question about a village — every message helps a profile grow more complete.',
          'تصحيح، أو وثيقة عائلية، أو مصدر فاتنا، أو سؤال عن قرية — كل رسالة تساعد الملف على أن يكتمل أكثر.',
        )}
      />

      <div className={cn(container, 'grid gap-8 py-14 lg:grid-cols-[1fr_1.6fr]')}>
        <aside className="relative space-y-4">
          {info.map((i) => (
            <div key={i.label} className="card flex items-center gap-4 p-5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-forest">
                <i.icon className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-xs text-muted">{i.label}</p>
                <p className="font-medium text-ink" dir={i.ltr ? 'ltr' : undefined}>
                  {i.value}
                </p>
              </div>
            </div>
          ))}
          <div className="rounded-2xl border border-gold/40 bg-gold-50 p-5 text-sm leading-relaxed text-[#7a5f2b]">
            <Info className="mb-2 size-4" aria-hidden />
            {t(
              'Contact details are placeholders for this demo, and the form below does not send messages anywhere.',
              'بيانات التواصل هنا افتراضية لأغراض العرض، والنموذج أدناه لا يرسل الرسائل إلى أي جهة.',
            )}
          </div>
        </aside>

        <section className="card relative p-6 sm:p-8" aria-labelledby="contact-form-h">
          {sentTo ? (
            <div className="flex animate-scale-in flex-col items-center py-12 text-center" role="status">
              <span className="flex size-16 items-center justify-center rounded-full bg-olive-50 text-olive ring-8 ring-olive-50/50">
                <CheckCircle2 className="size-8" />
              </span>
              <h2 className="mt-6 text-2xl font-semibold text-forest">{t('Thank you — message received', 'شكرًا لك — وصلت رسالتك')}</h2>
              <p className="mt-2 max-w-md text-muted">
                {t(
                  `In a live deployment we would reply to ${sentTo}. In this demo, the message stayed in your browser.`,
                  `في النسخة الفعلية سنردّ على ${sentTo}. أما في هذا العرض فقد بقيت الرسالة في متصفحك.`,
                )}
              </p>
              <Button variant="outline" className="mt-6" onClick={() => setSentTo(null)}>
                {t('Send another message', 'إرسال رسالة أخرى')}
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
              <h2 id="contact-form-h" className="text-xl font-semibold text-forest">
                {t('Send us a message', 'أرسل لنا رسالة')}
              </h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t('Full name', 'الاسم الكامل')} required error={errors.name?.message}>
                  {(id, d) => <Input id={id} aria-describedby={d} invalid={!!errors.name} autoComplete="name" {...register('name')} />}
                </Field>
                <Field label={t('Email', 'البريد الإلكتروني')} required error={errors.email?.message}>
                  {(id, d) => <Input id={id} type="email" dir="ltr" aria-describedby={d} invalid={!!errors.email} autoComplete="email" {...register('email')} />}
                </Field>
              </div>
              <Field label={t('Subject', 'الموضوع')} required error={errors.subject?.message}>
                {(id, d) => (
                  <Select id={id} aria-describedby={d} invalid={!!errors.subject} {...register('subject')}>
                    <option value="">{t('Choose a subject…', 'اختر الموضوع…')}</option>
                    <option value="correction">{t('Correction to a profile', 'تصحيح في ملف')}</option>
                    <option value="source">{t('Suggest a source', 'اقتراح مصدر')}</option>
                    <option value="new-village">{t('Propose a new village', 'اقتراح قرية جديدة')}</option>
                    <option value="partnership">{t('Partnership or research', 'شراكة أو بحث')}</option>
                    <option value="other">{t('Something else', 'موضوع آخر')}</option>
                  </Select>
                )}
              </Field>
              <Field
                label={t('Message', 'الرسالة')}
                required
                error={errors.message?.message}
                labelAside={<span className="text-xs text-muted">{messageLength}/2000</span>}
                hint={t('Please mention the village name and any source you rely on.', 'يرجى ذكر اسم القرية وأي مصدر تعتمد عليه.')}
              >
                {(id, d) => <Textarea id={id} rows={6} aria-describedby={d} invalid={!!errors.message} {...register('message')} />}
              </Field>
              <div className="flex flex-col-reverse items-start justify-between gap-4 sm:flex-row sm:items-center">
                <p className="text-xs text-muted">{t('Demo form — submissions are not transmitted.', 'نموذج تجريبي — لا تُرسل المشاركات.')}</p>
                <Button type="submit" size="lg" loading={isSubmitting} icon={<Send className="size-4 rtl:-scale-x-100" />}>
                  {isSubmitting ? t('Sending…', 'جارٍ الإرسال…') : t('Send message', 'إرسال الرسالة')}
                </Button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  )
}
