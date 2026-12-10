import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CameraOff } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Pagination } from '@/components/ui/pagination'
import { PageHeader } from '@/components/PageHeader'
import { useRoutes } from '@/hooks/useRoutes'
import { useOperatorStudents } from '@/hooks/useOperatorStudents'
import { usePagination } from '@/hooks/usePagination'
import type { OperatorStudent } from '@/api/operatorStudents'
import { cn, formatMoney } from '@/lib/utils'
import { routeFeeFor } from '@/lib/billing'

const ALL = 'all'

const enrollmentVariant: Record<OperatorStudent['enrollment_status'], 'success' | 'outline' | 'destructive'> = {
  active: 'success',
  suspended: 'outline',
  withdrawn: 'destructive',
}

const invoiceVariant: Record<string, 'success' | 'info' | 'outline' | 'destructive'> = {
  draft: 'outline',
  issued: 'info',
  paid: 'success',
  overdue: 'destructive',
  void: 'outline',
}

type PhotoFilter = typeof ALL | 'with' | 'without'

/** A count that is also the way to see who is counted. */
function StatTile({ label, value, selected, onClick }: { label: string; value: number; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'flex flex-col items-start gap-1 rounded-xl border p-4 text-left transition-colors hover:bg-muted/60',
        selected && 'border-primary bg-primary/10 hover:bg-primary/10',
      )}
    >
      <span className="text-2xl font-medium">{value}</span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </button>
  )
}

export function Students() {
  const { t } = useTranslation()
  const { data: routes } = useRoutes()
  const [routeId, setRouteId] = useState(ALL)
  const [status, setStatus] = useState(ALL)
  const [search, setSearch] = useState('')
  const [photo, setPhoto] = useState<PhotoFilter>(ALL)

  // Status is filtered here, so the counts at the top do not change with it.
  const { data: students, isLoading } = useOperatorStudents({
    route_id: routeId !== ALL ? Number(routeId) : undefined,
  })
  // Counted over children who ride: a photo is only missed for them.
  const riding = (students ?? []).filter((s) => s.enrollment_status === 'active')
  const withPhoto = riding.filter((s) => s.avatar_url).length

  // A tile lists exactly the children it counts.
  const showRiding = (next: PhotoFilter) => {
    setStatus('active')
    setPhoto(next)
    setSearch('')
  }

  const query = search.trim().toLowerCase()
  const filteredStudents = (students ?? []).filter((student) => {
    if (status !== ALL && student.enrollment_status !== status) return false
    if (photo !== ALL && Boolean(student.avatar_url) !== (photo === 'with')) return false
    if (!query) return true
    return (
      student.full_name.toLowerCase().includes(query) ||
      student.school_name.toLowerCase().includes(query) ||
      (student.parent_profile?.full_name.toLowerCase().includes(query) ?? false)
    )
  })

  const { page, setPage, pageCount, pageItems: pagedStudents } = usePagination(filteredStudents)

  useEffect(() => {
    setPage(1)
  }, [routeId, status, search, photo, setPage])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('operator.students.title')}
        description={t('pageHelp.students')}
      />

      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-3">
              <StatTile
                label={t('operator.students.statRiding')}
                value={riding.length}
                selected={status === 'active' && photo === ALL}
                onClick={() => showRiding(ALL)}
              />
              <StatTile
                label={t('operator.students.statWithPhoto')}
                value={withPhoto}
                selected={status === 'active' && photo === 'with'}
                onClick={() => showRiding('with')}
              />
              <StatTile
                label={t('operator.students.statNoPhoto')}
                value={riding.length - withPhoto}
                selected={status === 'active' && photo === 'without'}
                onClick={() => showRiding('without')}
              />
            </div>
            <p className="text-sm text-muted-foreground">{t('operator.students.photoHint')}</p>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="search">{t('common.search')}</Label>
              <Input
                id="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('operator.students.searchPlaceholder')}
                className="w-64"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>{t('operator.students.route')}</Label>
              <Select
                items={{ [ALL]: t('common.allRoutes'), ...Object.fromEntries((routes ?? []).map((r) => [String(r.id), r.name])) }}
                value={routeId}
                onValueChange={(v) => setRouteId(v ?? ALL)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('common.allRoutes')}</SelectItem>
                  {routes?.map((route) => (
                    <SelectItem key={route.id} value={String(route.id)}>
                      {route.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>{t('operator.students.status')}</Label>
              <Select
                items={{
                  [ALL]: t('common.allStatuses'),
                  active: t('common.status.active'),
                  suspended: t('common.status.suspended'),
                  withdrawn: t('common.status.withdrawn'),
                }}
                value={status}
                onValueChange={(v) => {
                  setStatus(v ?? ALL)
                  setPhoto(ALL)
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('common.allStatuses')}</SelectItem>
                  <SelectItem value="active">{t('common.status.active')}</SelectItem>
                  <SelectItem value="suspended">{t('common.status.suspended')}</SelectItem>
                  <SelectItem value="withdrawn">{t('common.status.withdrawn')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {isLoading ? (
            <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
          ) : !students?.length ? (
            <p className="text-sm text-muted-foreground">{t('operator.students.noStudents')}</p>
          ) : filteredStudents.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('operator.students.student')}</TableHead>
                  <TableHead>{t('operator.students.parent')}</TableHead>
                  <TableHead>{t('operator.students.route')}</TableHead>
                  <TableHead>{t('operator.students.package')}</TableHead>
                  <TableHead>{t('operator.students.monthlyFee')}</TableHead>
                  <TableHead>{t('operator.students.status')}</TableHead>
                  <TableHead>{t('operator.students.latestInvoice')}</TableHead>
                  <TableHead className="text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedStudents.map((student) => {
                  const latestInvoice = student.invoices[0]
                  const monthlyFee = student.fee_override ?? routeFeeFor(student.route, student.package_type)
                  return (
                    <TableRow key={student.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {student.avatar_url ? (
                            <img src={student.avatar_url} alt="" className="size-9 shrink-0 rounded-full border object-cover" />
                          ) : (
                            <span
                              title={t('operator.students.statNoPhoto')}
                              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground"
                            >
                              <CameraOff className="size-4" />
                            </span>
                          )}
                          <div className="flex flex-col">
                            <Link to={`/operator/students/${student.id}`} className="font-medium hover:text-primary">
                              {student.full_name}
                            </Link>
                            <span className="text-xs text-muted-foreground">{student.school_name}</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span>{student.parent_profile?.full_name ?? '—'}</span>
                          <span className="text-xs text-muted-foreground">
                            {student.parent_profile?.phone}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>{student.route?.name ?? '—'}</TableCell>
                      <TableCell>{t(`common.package.${student.package_type}`)}</TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span>{monthlyFee ? `RM ${formatMoney(monthlyFee)}` : '—'}</span>
                          {student.fee_override && (
                            <span className="text-xs text-muted-foreground">
                              {t('operator.students.customFeeTag')}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={enrollmentVariant[student.enrollment_status]}>
                          {t(`common.status.${student.enrollment_status}`)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {latestInvoice ? (
                          <Badge variant={invoiceVariant[latestInvoice.status]}>
                            {t(`operator.finances.${latestInvoice.status}`)} — RM{' '}
                            {formatMoney(latestInvoice.final_amount)}
                          </Badge>
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          to={`/operator/students/${student.id}`}
                          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
                        >
                          {t('operator.students.viewStudent')}
                        </Link>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">{t('operator.students.noResults')}</p>
          )}
          {filteredStudents.length ? (
            <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
          ) : null}
        </CardContent>
      </Card>

    </div>
  )
}
