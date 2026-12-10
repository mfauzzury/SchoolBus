import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FieldError } from '@/components/FieldError'
import { IcSummary } from '@/components/IcSummary'
import { SchoolSelect } from '@/components/SchoolSelect'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PageHeader } from '@/components/PageHeader'
import {
  useParentRoutes,
  usePaymentConfig,
  useStartDepositPayment,
  useSubmitStudentApplication,
} from '@/hooks/useParentPortal'
import { cn, formatMoney } from '@/lib/utils'
import { icProblem, withIcFormat } from '@/lib/ic'

const applySchema = z.object({
  full_name: z.string().min(1),
  // Date of birth and sex are read from the IC number, so they are not asked.
  ic_number: z
    .string()
    .trim()
    .min(1, 'auth.validation.required')
    .superRefine((value, ctx) => {
      const problem = value === '' ? null : icProblem(value)
      if (problem) ctx.addIssue({ code: 'custom', message: `auth.validation.childIc_${problem}` })
    }),
  school_name: z.string().min(1, 'auth.validation.required'),
  package_type: z.enum(['one_way', 'return']),
  parent_note: z.string().max(1000).optional(),
})

type ApplyForm = z.infer<typeof applySchema>

export function EnrollChild() {
  const { t } = useTranslation()
  const submit = useSubmitStudentApplication()
  const startDeposit = useStartDepositPayment()
  const { data: paymentConfig } = usePaymentConfig()
  const depositRequired = paymentConfig?.deposit_required === true
  const [submitted, setSubmitted] = useState(false)
  // The application is saved but the payment page could not be opened.
  const [depositPending, setDepositPending] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ApplyForm>({
    resolver: zodResolver(applySchema),
    defaultValues: {
      full_name: '',
      ic_number: '',
      school_name: '',
      package_type: 'return',
      parent_note: '',
    },
  })

  const packageType = watch('package_type')
  const icNumber = watch('ic_number')
  const schoolName = watch('school_name') ?? ''
  const { data: routes } = useParentRoutes()
  // The schools the operator's routes go to; the box turns into plain text if there are none.
  const schools = [...new Set((routes ?? []).map((r) => r.school_destination?.trim()).filter((v): v is string => !!v))].sort()

  const onSubmit = (values: ApplyForm) => {
    submit.mutate(
      {
        full_name: values.full_name,
        ic_number: values.ic_number,
        school_name: values.school_name,
        package_type: values.package_type,
        parent_note: values.parent_note?.trim() || undefined,
      },
      {
        onSuccess: (application) => {
          if (application.deposit_status !== 'unpaid') {
            setSubmitted(true)
            return
          }
          // Saved first; now go and pay the deposit. If that page can't open, the
          // parent can pay from the dashboard.
          startDeposit.mutate([application.id], {
            onSuccess: ({ url }) => window.location.assign(url),
            onError: () => {
              setDepositPending(true)
              setSubmitted(true)
            },
          })
        },
      },
    )
  }

  if (submitted) {
    return (
      <Card className="max-w-lg">
        <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
          <CheckCircle2 className="size-10 text-primary" />
          <p className="text-lg font-medium">{t('parent.enroll.applicationSubmittedTitle')}</p>
          <p className="text-sm text-muted-foreground">
            {depositPending
              ? t('parent.enroll.depositNotOpenedBody')
              : t('parent.enroll.applicationSubmittedBody')}
          </p>
          <Link to="/parent/dashboard" className={cn(buttonVariants({ size: 'sm' }), 'mt-2')}>
            {t('parent.enroll.backToDashboard')}
          </Link>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="flex max-w-lg flex-col gap-6">
      <PageHeader
        title={t('parent.enroll.title')}
        description={t('parent.enroll.subtitle')}
      />

      <Card>
        <CardContent>
          <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="full_name">{t('parent.enroll.childFullName')}</Label>
              <Input id="full_name" {...register('full_name')} />
              {errors.full_name && (
                <p className="text-sm text-destructive">{errors.full_name.message}</p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ic_number">{t('parent.enroll.icNumber')}</Label>
              <Input
                id="ic_number"
                inputMode="numeric"
                maxLength={14}
                placeholder={t('auth.registerParent.childIcNumberPlaceholder')}
                {...withIcFormat(register('ic_number'))}
              />
              <p className="text-xs text-muted-foreground">{t('auth.registerParent.childIcNumberHint')}</p>
              <IcSummary value={icNumber} />
              <FieldError message={errors.ic_number?.message} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="school_name">{t('parent.enroll.school')}</Label>
              <SchoolSelect
                id="school_name"
                schools={schools}
                value={schoolName}
                onChange={(school) => setValue('school_name', school, { shouldValidate: true })}
              />
              <FieldError message={errors.school_name?.message} />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>{t('parent.enroll.package')}</Label>
              <Select
                items={{ one_way: t('common.package.one_way'), return: t('common.package.return') }}
                value={packageType}
                onValueChange={(v) => setValue('package_type', v as ApplyForm['package_type'])}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="one_way">{t('common.package.one_way')}</SelectItem>
                  <SelectItem value="return">{t('common.package.return')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="parent_note">{t('parent.enroll.noteLabel')}</Label>
              <Textarea
                id="parent_note"
                rows={3}
                maxLength={1000}
                placeholder={t('parent.enroll.notePlaceholder')}
                {...register('parent_note')}
              />
            </div>

            {depositRequired && (
              <div className="flex flex-col gap-1 rounded-lg border bg-muted/40 p-3 text-sm">
                <span className="font-medium">
                  {t('parent.enroll.depositTitle', { amount: formatMoney(paymentConfig!.deposit_amount ?? 0) })}
                </span>
                <span className="text-muted-foreground">{t('parent.enroll.depositExplain')}</span>
                {paymentConfig?.deposit_note && (
                  <span className="whitespace-pre-line">{paymentConfig.deposit_note}</span>
                )}
              </div>
            )}

            {(submit.isError || startDeposit.isError) && !depositPending && (
              <p className="text-sm text-destructive">{t('parent.enroll.enrollError')}</p>
            )}

            <Button type="submit" disabled={submit.isPending || startDeposit.isPending}>
              {submit.isPending || startDeposit.isPending
                ? t('parent.enroll.submitting')
                : depositRequired
                  ? t('parent.enroll.submitAndPay', { amount: formatMoney(paymentConfig!.deposit_amount ?? 0) })
                  : t('parent.enroll.submit')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
