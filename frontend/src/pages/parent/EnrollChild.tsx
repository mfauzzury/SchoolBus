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
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  usePaymentConfig,
  useStartDepositPayment,
  useSubmitStudentApplication,
} from '@/hooks/useParentPortal'
import { cn, formatMoney } from '@/lib/utils'

const applySchema = z.object({
  full_name: z.string().min(1),
  date_of_birth: z.string().min(1),
  school_name: z.string().min(1),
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
      date_of_birth: '',
      school_name: '',
      package_type: 'return',
      parent_note: '',
    },
  })

  const packageType = watch('package_type')

  const onSubmit = (values: ApplyForm) => {
    submit.mutate(
      {
        full_name: values.full_name,
        date_of_birth: values.date_of_birth,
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
          startDeposit.mutate(application.id, {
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
    <Card className="max-w-lg">
      <CardHeader>
        <CardTitle>{t('parent.enroll.title')}</CardTitle>
        <p className="text-sm text-muted-foreground">{t('parent.enroll.subtitle')}</p>
      </CardHeader>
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
            <Label htmlFor="date_of_birth">{t('parent.enroll.dateOfBirth')}</Label>
            <Input id="date_of_birth" type="date" {...register('date_of_birth')} />
            {errors.date_of_birth && (
              <p className="text-sm text-destructive">{errors.date_of_birth.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="school_name">{t('parent.enroll.school')}</Label>
            <Input id="school_name" {...register('school_name')} />
            {errors.school_name && (
              <p className="text-sm text-destructive">{errors.school_name.message}</p>
            )}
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
  )
}
