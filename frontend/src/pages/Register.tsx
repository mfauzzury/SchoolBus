import { useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { isAxiosError } from 'axios'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Loader2, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { EmailCodeStep } from '@/components/EmailCodeStep'
import { FieldError } from '@/components/FieldError'
import { PasswordInput } from '@/components/PasswordInput'
import { PasswordStrengthMeter } from '@/components/PasswordStrengthMeter'
import { WizardProgress } from '@/components/WizardProgress'
import { useEmailProof } from '@/hooks/useEmailProof'
import { useRegisterParent, useTenantByCode } from '@/hooks/useRegistration'
import { useStartDepositPayment } from '@/hooks/useParentPortal'
import { formatMoney } from '@/lib/utils'
import { icProblem, withIcFormat } from '@/lib/ic'
import { IcSummary } from '@/components/IcSummary'
import { SchoolSelect } from '@/components/SchoolSelect'
import { AddressPlaceFields } from '@/components/AddressPlaceFields'
import { TermsSections } from '@/components/TermsSections'
import { Checkbox } from '@/components/ui/checkbox'

// Messages are i18n keys, translated where they're rendered (see FieldError).
const childSchema = z.object({
  full_name: z.string().trim().min(1, 'auth.validation.required'),
  // Date of birth and sex are read from the IC number, so they are not asked.
  ic_number: z
    .string()
    .trim()
    .min(1, 'auth.validation.required')
    .superRefine((value, ctx) => {
      const problem = value === '' ? null : icProblem(value)
      if (problem) ctx.addIssue({ code: 'custom', message: `auth.validation.childIc_${problem}` })
    }),
  school_name: z.string().trim().min(1, 'auth.validation.required'),
  package_type: z.enum(['one_way', 'return']),
})

const MAX_CHILDREN = 10

const registerSchema = z.object({
  full_name: z.string().trim().min(1, 'auth.validation.required'),
  relationship: z.enum(['father', 'mother', 'guardian']).optional(),
  gender: z.enum(['male', 'female']).optional(),
  phone: z.string().trim().min(1, 'auth.validation.required'),
  email: z.string().trim().min(1, 'auth.validation.required').email('auth.validation.email'),
  address_line1: z.string().optional(),
  address_line2: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postcode: z.string().refine((v) => v === '' || /^\d{5}$/.test(v), 'auth.validation.postcode').optional(),
  children: z.array(childSchema).min(1, 'auth.validation.required').max(MAX_CHILDREN),
  password: z
    .string()
    .min(8, 'auth.password.errors.tooShort')
    .regex(/[A-Za-z]/, 'auth.password.errors.needsLetter')
    .regex(/\d/, 'auth.password.errors.needsNumber'),
})

type RegisterForm = z.infer<typeof registerSchema>

// A blank child to fill in.
const emptyChild: RegisterForm['children'][number] = {
  full_name: '',
  ic_number: '',
  school_name: '',
  package_type: 'return',
}

// An operator with their own terms adds an "agreement" step just before the password.
const STEPS = ['verify', 'you', 'children', 'contact', 'password'] as const
const STEPS_WITH_TERMS = ['verify', 'you', 'children', 'contact', 'agreement', 'password'] as const
type StepKey = (typeof STEPS_WITH_TERMS)[number]

// Which fields must be valid before leaving each step. The first step proves the
// email with a one-time code (see EmailCodeStep). The address is optional, so
// that step can be left empty.
const STEP_FIELDS: Record<number, (keyof RegisterForm)[]> = {
  1: ['full_name'],
  2: ['children'],
  3: ['phone', 'postcode'],
}

export function Register() {
  const { t } = useTranslation()
  const { code } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const { data: tenant, isLoading, isError, refetch: reloadTenant } = useTenantByCode(code!)
  const register = useRegisterParent(code!)
  const [step, setStep] = useState(0)
  // The email the parent has proven with a code. Registering is refused without it.
  const emailProof = useEmailProof()
  const {
    register: registerField,
    handleSubmit,
    trigger,
    watch,
    getValues,
    setValue,
    formState: { errors },
    control,
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { children: [emptyChild] },
  })
  const { fields: childFields, append, remove } = useFieldArray({ control, name: 'children' })
  const startDeposit = useStartDepositPayment()
  const terms = tenant?.terms ?? null
  const steps: readonly StepKey[] = terms ? STEPS_WITH_TERMS : STEPS
  // The single "I have read and agree" tick on the agreement step.
  const [readAndAccept, setReadAndAccept] = useState(false)
  // Registered; now opening the payment page.
  const [openingPayment, setOpeningPayment] = useState(false)
  // The operator published new terms while the parent was signing up.
  const [termsChanged, setTermsChanged] = useState(false)

  const relationship = watch('relationship')
  const gender = watch('gender')
  const postcode = watch('postcode')
  const addressState = watch('state')
  const city = watch('city')
  const password = watch('password') ?? ''
  const stepKey: StepKey = steps[step] ?? 'verify'
  const isLastStep = step === steps.length - 1
  const agreementOk = !terms || readAndAccept

  // Only the current step's fields need to be valid before moving on.
  const goNext = async () => {
    if (stepKey === 'agreement' && !agreementOk) return
    const fields = STEP_FIELDS[step]
    if (!fields || (await trigger(fields))) setStep((current) => current + 1)
  }

  const onSubmit = (values: RegisterForm) => {
    register.mutate(
      {
        ...values,
        email_token: emailProof.proof?.token,
        ...(terms ? { terms_id: terms.id } : {}),
      },
      {
        onSuccess: (result) => {
          // With a deposit, go straight to paying it. If the payment page can't open,
          // the dashboard explains and has a "Pay deposit" button for each child.
          if (result.deposit_due) {
            setOpeningPayment(true)
            startDeposit.mutate(undefined, {
              // Replace this page in the history: the account exists now, so Back from the
              // payment page must not drop the parent on a sign-up form they can't use again.
              onSuccess: ({ url }) => window.location.replace(url),
              onError: () => navigate('/parent/dashboard', { state: { depositPayFailed: true } }),
            })
            return
          }
          navigate('/parent/dashboard')
        },
        onError: (error) => {
          // The operator changed their terms mid-sign-up: show the new ones and ask again.
          if (isAxiosError(error) && error.response?.data?.errors?.terms_id) {
            register.reset()
            setTermsChanged(true)
            setReadAndAccept(false)
            void reloadTenant()
            setStep(steps.indexOf('agreement'))
            return
          }
          // The email itself was refused (proof ran out, or it got registered meanwhile):
          // back to the first step, which says why.
          if (emailProof.rejectedBy(error)) {
            register.reset()
            setStep(0)
          }
        },
      },
    )
  }

  // Enter on an earlier step advances rather than submitting a half-filled form.
  const onFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    // The first step has its own buttons and handles Enter itself.
    if (step === 0) {
      event.preventDefault()
      return
    }

    if (!isLastStep) {
      event.preventDefault()
      void goNext()
      return
    }

    void handleSubmit(onSubmit, (invalid) => {
      // Bring the parent back to the earliest step that has something to fix.
      if (invalid.full_name) setStep(1)
      else if (invalid.children) setStep(2)
      else if (invalid.phone || invalid.postcode) setStep(3)
      else if (invalid.email) setStep(0)
    })(event)
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
  }

  if (isError || !tenant) {
    return <p className="text-sm text-destructive">{t('auth.registerParent.notFound')}</p>
  }

  // Registered, and the payment page is on its way.
  if (openingPayment) {
    return (
      <Card className="w-full max-w-sm">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2 className="size-12 text-primary" />
          <p className="text-lg font-medium">{t('auth.registerParent.accountCreated')}</p>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {t('auth.registerParent.openingPayment')}
          </p>
        </CardContent>
      </Card>
    )
  }

  const childCount = (watch('children') ?? []).length
  const depositTotal = Number(tenant.deposit_amount ?? 0) * childCount

  const stepLabel = t('auth.registerParent.stepLabel', { current: step + 1, total: steps.length })

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t('auth.registerParent.title', { company: tenant.company_name })}</CardTitle>
        <CardDescription>{t('auth.registerParent.description')}</CardDescription>

        <WizardProgress
          labels={steps.map((key) => t(`auth.registerParent.steps.${key}`))}
          current={step}
          stepLabel={stepLabel}
        />
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-4" onSubmit={onFormSubmit} noValidate>
          {step === 0 && (
            <EmailCodeStep
              endpoint={`/api/register/${code}/email-code`}
              initialEmail={getValues('email') ?? ''}
              verifiedEmail={emailProof.proof?.email ?? null}
              notice={emailProof.notice}
              emailPlaceholder={t('auth.registerParent.emailPlaceholder')}
              nextLabel={t('auth.registerParent.next')}
              onVerified={(email, token) => {
                setValue('email', email, { shouldValidate: true })
                emailProof.accept(email, token)
                setStep(1)
              }}
              onChangeEmail={emailProof.clear}
              onContinue={() => setStep(1)}
              footer={
                <p className="text-center text-sm text-muted-foreground">
                  {t('auth.registerParent.haveAccount')}{' '}
                  <Link to="/login" className="font-medium text-foreground hover:underline">
                    {t('auth.registerParent.logIn')}
                  </Link>
                </p>
              }
            />
          )}

          {step === 1 && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="full_name">{t('auth.registerParent.fullName')}</Label>
                <Input
                  id="full_name"
                  autoFocus
                  placeholder={t('auth.registerParent.fullNamePlaceholder')}
                  autoComplete="name"
                  {...registerField('full_name')}
                />
                <FieldError message={errors.full_name?.message} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>{t('auth.registerParent.relationship')}</Label>
                <Select
                  items={{
                    father: t('auth.registerParent.father'),
                    mother: t('auth.registerParent.mother'),
                    guardian: t('auth.registerParent.guardian'),
                  }}
                  value={relationship}
                  onValueChange={(v) => setValue('relationship', v as 'father' | 'mother' | 'guardian')}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={t('auth.registerParent.selectRelationship')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="father">{t('auth.registerParent.father')}</SelectItem>
                    <SelectItem value="mother">{t('auth.registerParent.mother')}</SelectItem>
                    <SelectItem value="guardian">{t('auth.registerParent.guardian')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>{t('auth.registerParent.gender')}</Label>
                <RadioGroup
                  value={gender}
                  onValueChange={(v) => setValue('gender', v as 'male' | 'female')}
                >
                  <RadioGroupItem value="male">{t('auth.registerParent.male')}</RadioGroupItem>
                  <RadioGroupItem value="female">{t('auth.registerParent.female')}</RadioGroupItem>
                </RadioGroup>
              </div>

              {/* A real submit button so Enter advances; onFormSubmit routes it to goNext. */}
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setStep(0)}>
                  {t('auth.registerParent.back')}
                </Button>
                <Button key="next-you" type="submit" className="flex-1">
                  {t('auth.registerParent.next')}
                </Button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <p className="text-sm text-muted-foreground">{t('auth.registerParent.childrenHint')}</p>
              {tenant.deposit_required && (
                <div className="flex flex-col gap-1 rounded-lg border bg-muted/40 p-3 text-sm">
                  <span className="font-medium">
                    {t('auth.registerParent.depositPerChild', { amount: formatMoney(tenant.deposit_amount ?? 0) })}
                  </span>
                  {tenant.deposit_note && <span className="whitespace-pre-line">{tenant.deposit_note}</span>}
                </div>
              )}

              {childFields.map((field, index) => {
                const childErrors = errors.children?.[index]
                const childIc = watch(`children.${index}.ic_number`)
                const childSchool = watch(`children.${index}.school_name`) ?? ''
                const childPackage = watch(`children.${index}.package_type`)

                return (
                  <div key={field.id} className="flex flex-col gap-3 rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium">
                        {t('auth.registerParent.childNumber', { number: index + 1 })}
                      </p>
                      {childFields.length > 1 && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => remove(index)}>
                          <Trash2 className="size-4" />
                          {t('auth.registerParent.removeChild')}
                        </Button>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`child_${index}_full_name`}>{t('auth.registerParent.childFullName')}</Label>
                      <Input
                        id={`child_${index}_full_name`}
                        autoFocus={index === 0}
                        placeholder={t('auth.registerParent.childFullNamePlaceholder')}
                        {...registerField(`children.${index}.full_name`)}
                      />
                      <FieldError message={childErrors?.full_name?.message} />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`child_${index}_ic_number`}>{t('auth.registerParent.childIcNumber')}</Label>
                      <Input
                        id={`child_${index}_ic_number`}
                        inputMode="numeric"
                        maxLength={14}
                        placeholder={t('auth.registerParent.childIcNumberPlaceholder')}
                        {...withIcFormat(registerField(`children.${index}.ic_number`))}
                      />
                      <p className="text-xs text-muted-foreground">{t('auth.registerParent.childIcNumberHint')}</p>
                      <IcSummary value={childIc} />
                      <FieldError message={childErrors?.ic_number?.message} />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor={`child_${index}_school`}>{t('auth.registerParent.childSchool')}</Label>
                      <SchoolSelect
                        id={`child_${index}_school`}
                        schools={tenant.schools ?? []}
                        value={childSchool}
                        onChange={(school) =>
                          setValue(`children.${index}.school_name`, school, { shouldValidate: true })
                        }
                      />
                      <FieldError message={childErrors?.school_name?.message} />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label>{t('auth.registerParent.childPackage')}</Label>
                      <Select
                        items={{ one_way: t('common.package.one_way'), return: t('common.package.return') }}
                        value={childPackage}
                        onValueChange={(v) =>
                          setValue(`children.${index}.package_type`, v as 'one_way' | 'return')
                        }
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
                  </div>
                )
              })}

              <FieldError message={typeof errors.children?.message === 'string' ? errors.children.message : undefined} />

              <Button
                type="button"
                variant="outline"
                disabled={childFields.length >= MAX_CHILDREN}
                onClick={() => append(emptyChild)}
              >
                <Plus className="size-4" />
                {t('auth.registerParent.addChild')}
              </Button>

              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  {t('auth.registerParent.back')}
                </Button>
                <Button key="next-children" type="submit" className="flex-1">
                  {t('auth.registerParent.next')}
                </Button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="phone">{t('auth.registerParent.phone')}</Label>
                <Input
                  id="phone"
                  type="tel"
                  autoFocus
                  placeholder={t('auth.registerParent.phonePlaceholder')}
                  autoComplete="tel"
                  {...registerField('phone')}
                />
                <FieldError message={errors.phone?.message} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="address_line1">{t('auth.registerParent.addressLine1')}</Label>
                <Input
                  id="address_line1"
                  placeholder={t('auth.registerParent.addressLine1Placeholder')}
                  autoComplete="address-line1"
                  {...registerField('address_line1')}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="address_line2">{t('auth.registerParent.addressLine2')}</Label>
                <Input
                  id="address_line2"
                  placeholder={t('auth.registerParent.addressLine2Placeholder')}
                  autoComplete="address-line2"
                  {...registerField('address_line2')}
                />
              </div>
              <AddressPlaceFields
                value={{ postcode: postcode ?? '', state: addressState ?? '', city: city ?? '' }}
                postcodeError={errors.postcode?.message}
                onChange={(change) => {
                  if (change.postcode !== undefined) setValue('postcode', change.postcode, { shouldValidate: !!errors.postcode })
                  if (change.state !== undefined) setValue('state', change.state)
                  if (change.city !== undefined) setValue('city', change.city)
                }}
              />

              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setStep(2)}>
                  {t('auth.registerParent.back')}
                </Button>
                <Button key="next-contact" type="submit" className="flex-1">
                  {t('auth.registerParent.next')}
                </Button>
              </div>
            </>
          )}

          {stepKey === 'agreement' && terms && (
            <>
              <p className="text-sm text-muted-foreground">
                {t('auth.registerParent.agreementHint', { company: tenant.company_name })}
              </p>
              {termsChanged && (
                <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  {t('auth.registerParent.agreementChanged')}
                </p>
              )}
              <p className="font-medium">{terms.title}</p>
              <TermsSections title={terms.title} sections={terms.sections} />
              <p className="-mt-2 text-xs text-muted-foreground">{t('auth.registerParent.agreementScroll')}</p>

              <label className="flex items-start gap-2 rounded-lg border p-3 text-sm font-medium">
                <Checkbox
                  className="mt-0.5"
                  checked={readAndAccept}
                  onCheckedChange={(checked) => setReadAndAccept(checked === true)}
                />
                <span>{t('auth.registerParent.agreementAccept')}</span>
              </label>

              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>
                  {t('auth.registerParent.back')}
                </Button>
                <Button key="next-agreement" type="submit" className="flex-1" disabled={!agreementOk}>
                  {t('auth.registerParent.next')}
                </Button>
              </div>
            </>
          )}

          {stepKey === 'password' && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">{t('auth.registerParent.password')}</Label>
                <PasswordInput
                  id="password"
                  autoFocus
                  placeholder={t('auth.password.placeholder')}
                  autoComplete="new-password"
                  {...registerField('password')}
                />
                <PasswordStrengthMeter password={password} />
                <FieldError message={errors.password?.message} />
              </div>

              {/* What happens next, in plain words, so the payment page is no surprise. */}
              <div className="flex flex-col gap-1 rounded-lg border bg-muted/40 p-3 text-sm">
                <span className="font-medium">{t('auth.registerParent.summaryTitle')}</span>
                <ul className="list-disc pl-5">
                  {(watch('children') ?? []).map((child, index) => (
                    <li key={index}>{child.full_name}</li>
                  ))}
                </ul>
                {tenant.deposit_required && (
                  <>
                    <span className="font-medium">
                      {t('auth.registerParent.depositSummary', {
                        number: childCount,
                        each: formatMoney(tenant.deposit_amount ?? 0),
                        total: formatMoney(depositTotal),
                      })}
                    </span>
                    <span className="text-muted-foreground">{t('auth.registerParent.payNotice')}</span>
                  </>
                )}
              </div>

              {register.isError && (
                <p className="text-sm text-destructive">{t('auth.registerParent.failed')}</p>
              )}

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={register.isPending || startDeposit.isPending}
                  onClick={() => setStep(step - 1)}
                >
                  {t('auth.registerParent.back')}
                </Button>
                <Button
                  key="submit"
                  type="submit"
                  className="flex-1"
                  disabled={register.isPending || startDeposit.isPending}
                >
                  {register.isPending || startDeposit.isPending
                    ? t('auth.registerParent.submitting')
                    : tenant.deposit_required
                      ? t('auth.registerParent.submitPay', { amount: formatMoney(depositTotal) })
                      : t('auth.registerParent.submit')}
                </Button>
              </div>
            </>
          )}
        </form>
      </CardContent>
    </Card>
  )
}
