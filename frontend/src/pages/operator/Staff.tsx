import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { AvatarUpload } from '@/components/AvatarUpload'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Pagination } from '@/components/ui/pagination'
import { useIsOperatorAdmin, useMe } from '@/hooks/useAuth'
import { apiErrorMessage } from '@/lib/apiError'
import { useCreateStaff, useDeleteStaff, useSetDriverPin, useStaff, useUpdateStaff, useUploadStaffAvatar } from '@/hooks/useStaff'
import { usePagination } from '@/hooks/usePagination'
import { useListView } from '@/hooks/useListView'
import { FilterSelect, ListToolbar, SortableHead } from '@/components/ListControls'
import { PageHeader } from '@/components/PageHeader'
import type { Staff as StaffMember } from '@/api/staff'

const staffSchema = z.object({
  full_name: z.string().min(1),
  ic_number: z.string().min(1),
  phone: z.string().min(1),
  role: z.enum(['driver', 'conductor']),
  license_expiry_date: z.string().optional().nullable(),
  status: z.enum(['active', 'inactive']),
  // Left empty, the driver's PIN stays as it is.
  pin: z.string().regex(/^(\d{4})?$/),
})

type StaffForm = z.infer<typeof staffSchema>

function toFormValues(staff?: StaffMember): StaffForm {
  return staff
    ? { ...staff, license_expiry_date: staff.license_expiry_date ?? '', pin: '' }
    : {
        full_name: '',
        ic_number: '',
        phone: '',
        role: 'driver',
        license_expiry_date: '',
        status: 'active',
        pin: '',
      }
}

function StaffFormDialog({
  staff,
  open,
  onOpenChange,
}: {
  staff?: StaffMember
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const create = useCreateStaff()
  const update = useUpdateStaff()
  const uploadAvatar = useUploadStaffAvatar()
  const setPin = useSetDriverPin()
  const operatorCode = useMe().data?.tenant?.operator_code
  // A new person who was saved but whose PIN was not: saving again must not add them twice.
  const added = useRef<StaffMember | undefined>(undefined)
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<StaffForm>({
    resolver: zodResolver(staffSchema),
    defaultValues: toFormValues(staff),
  })

  useEffect(() => {
    if (!open) return
    reset(toFormValues(staff))
    added.current = undefined
  }, [open, staff, reset])

  const role = watch('role')
  const status = watch('status')
  const pending = create.isPending || update.isPending || setPin.isPending

  const onSubmit = async ({ pin, ...values }: StaffForm) => {
    const payload = { ...values, license_expiry_date: values.license_expiry_date || null }
    const existing = staff ?? added.current
    try {
      const member = existing
        ? await update.mutateAsync({ id: existing.id, input: payload })
        : await create.mutateAsync(payload)
      if (!staff) added.current = member
      if (pin && values.role === 'driver') await setPin.mutateAsync({ id: member.id, pin })
      onOpenChange(false)
      reset()
    } catch {
      // Shown under the form.
    }
  }
  const failed = create.error ?? update.error ?? setPin.error

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {staff ? t('operator.staff.editStaffMember') : t('operator.staff.addStaffMember')}
          </DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)}>
          {staff && (
            <AvatarUpload
              imageUrl={staff.avatar_url}
              fallback={staff.full_name.charAt(0).toUpperCase()}
              isUploading={uploadAvatar.isPending}
              onUpload={(file) => uploadAvatar.mutate({ id: staff.id, file })}
            />
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="full_name">{t('operator.staff.fullName')}</Label>
            <Input id="full_name" {...register('full_name')} />
            {errors.full_name && (
              <p className="text-sm text-destructive">{errors.full_name.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ic_number">{t('operator.staff.icNumber')}</Label>
            <Input id="ic_number" {...register('ic_number')} />
            {errors.ic_number && (
              <p className="text-sm text-destructive">{errors.ic_number.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">{t('operator.staff.phone')}</Label>
            <Input id="phone" {...register('phone')} />
            {errors.phone && (
              <p className="text-sm text-destructive">{errors.phone.message}</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>{t('operator.staff.role')}</Label>
            <Select
              items={{ driver: t('operator.staff.driver'), conductor: t('operator.staff.conductor') }}
              value={role}
              onValueChange={(v) => setValue('role', v as StaffForm['role'])}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t('operator.staff.selectRole')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="driver">{t('operator.staff.driver')}</SelectItem>
                <SelectItem value="conductor">{t('operator.staff.conductor')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {role === 'driver' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="license_expiry_date">{t('operator.staff.licenseExpiryDate')}</Label>
              <Input
                id="license_expiry_date"
                type="date"
                {...register('license_expiry_date')}
              />
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label>{t('operator.staff.status')}</Label>
            <Select
              items={{ active: t('common.active'), inactive: t('common.inactive') }}
              value={status}
              onValueChange={(v) => setValue('status', v as StaffForm['status'])}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t('operator.staff.selectStatus')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">{t('common.active')}</SelectItem>
                <SelectItem value="inactive">{t('common.inactive')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {role === 'driver' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pin">{t(staff?.user_id ? 'operator.staff.newPin' : 'operator.staff.pin')}</Label>
              <Input id="pin" inputMode="numeric" maxLength={4} autoComplete="off" {...register('pin')} />
              {errors.pin && <p className="text-sm text-destructive">{t('operator.staff.pinFourNumbers')}</p>}
              <p className="text-sm text-muted-foreground">{t('operator.staff.pinHelp', { code: operatorCode })}</p>
            </div>
          )}
          {failed && (
            <p className="text-sm text-destructive">{apiErrorMessage(failed) ?? t('operator.staff.saveFailed')}</p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function Staff() {
  const { t } = useTranslation()
  const { data: staff, isLoading } = useStaff()
  const deleteStaff = useDeleteStaff()
  const isAdmin = useIsOperatorAdmin()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingStaff, setEditingStaff] = useState<StaffMember | undefined>(undefined)
  const view = useListView(staff ?? [], {
    searchText: (m) => [m.full_name, m.phone],
    filters: {
      role: (m, v) => m.role === v,
      status: (m, v) => m.status === v,
    },
    sortValues: {
      name: (m) => m.full_name,
      role: (m) => m.role,
      phone: (m) => m.phone,
      status: (m) => m.status,
    },
  })
  const { page, setPage, pageCount, pageItems: pagedStaff } = usePagination(view.results)
  useEffect(() => setPage(1), [view.resetKey, setPage])

  const openCreate = () => {
    setEditingStaff(undefined)
    setDialogOpen(true)
  }

  const openEdit = (member: StaffMember) => {
    setEditingStaff(member)
    setDialogOpen(true)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('operator.staff.title')}
        description={t('pageHelp.staff')}
        action={
          isAdmin && <Button onClick={openCreate}>{t('operator.staff.addStaff')}</Button>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-4">
          <ListToolbar
            query={view.query}
            onQueryChange={view.setQuery}
            placeholder={t('operator.staff.searchPlaceholder')}
            isFiltered={view.isFiltered}
            onClear={view.clear}
          >
            <FilterSelect
              label={t('operator.staff.role')}
              allLabel={t('operator.staff.allRoles')}
              value={view.filterValue('role')}
              onChange={(v) => view.setFilter('role', v)}
              options={[
                { value: 'driver', label: t('operator.staff.driver') },
                { value: 'conductor', label: t('operator.staff.conductor') },
              ]}
            />
            <FilterSelect
              label={t('operator.staff.status')}
              allLabel={t('common.allStatuses')}
              value={view.filterValue('status')}
              onChange={(v) => view.setFilter('status', v)}
              options={[
                { value: 'active', label: t('common.status.active') },
                { value: 'inactive', label: t('common.status.inactive') },
              ]}
            />
          </ListToolbar>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
          ) : view.isFiltered && view.results.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('common.noMatches')}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12" />
                  <SortableHead sortKey="name" sort={view.sort} onSort={view.toggleSort}>{t('operator.staff.name')}</SortableHead>
                  <SortableHead sortKey="role" sort={view.sort} onSort={view.toggleSort}>{t('operator.staff.role')}</SortableHead>
                  <SortableHead sortKey="phone" sort={view.sort} onSort={view.toggleSort}>{t('operator.staff.phone')}</SortableHead>
                  <SortableHead sortKey="status" sort={view.sort} onSort={view.toggleSort}>{t('operator.staff.status')}</SortableHead>
                  {isAdmin && <TableHead className="text-right">{t('operator.staff.actions')}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedStaff.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell>
                      {member.avatar_url ? (
                        <img src={member.avatar_url} alt="" className="size-8 rounded-full border object-cover" />
                      ) : (
                        <div className="flex size-8 items-center justify-center rounded-full border bg-muted/50 text-xs text-muted-foreground">
                          {member.full_name.charAt(0).toUpperCase()}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{member.full_name}</TableCell>
                    <TableCell>
                      {t(`operator.staff.${member.role}`)}
                      {member.role === 'driver' && (
                        <p className="text-xs text-muted-foreground">
                          {t(member.user_id ? 'operator.staff.pinSet' : 'operator.staff.noPin')}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>{member.phone}</TableCell>
                    <TableCell>
                      <Badge variant={member.status === 'active' ? 'success' : 'outline'}>
                        {t(`common.status.${member.status}`)}
                      </Badge>
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => openEdit(member)}>
                            {t('common.edit')}
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger
                              render={
                                <Button variant="destructive" size="sm">
                                  {t('common.delete')}
                                </Button>
                              }
                            />
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>
                                  {t('operator.staff.deleteConfirm', { name: member.full_name })}
                                </AlertDialogTitle>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                                <AlertDialogAction onClick={() => deleteStaff.mutate(member.id)}>
                                  {t('common.delete')}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
        </CardContent>
      </Card>

      <StaffFormDialog staff={editingStaff} open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  )
}
