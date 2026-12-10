import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Camera } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useUploadMyStudentAvatar } from '@/hooks/useParentPortal'
import type { Student } from '@/api/parentPortal'

/** One button per child: pick a picture and it is done, without leaving the page. */
function AddPhotoButton({ student }: { student: Student }) {
  const { t } = useTranslation()
  const upload = useUploadMyStudentAvatar(student.id)
  const input = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-col gap-1">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) upload.mutate(file)
          // So that choosing the same picture again after a failure tries again.
          e.target.value = ''
        }}
      />
      <Button type="button" size="sm" disabled={upload.isPending} onClick={() => input.current?.click()}>
        <Camera />
        {upload.isPending
          ? t('common.uploading')
          : t('parent.dashboard.addPhoto', { name: student.full_name.split(' ')[0] })}
      </Button>
      {upload.isError && <p className="text-sm text-destructive">{t('parent.child.photoError')}</p>}
    </div>
  )
}

/**
 * Asks for the photos the driver is missing. It has no "later": it is gone as
 * soon as every riding child has one.
 */
export function PhotoReminder({ students }: { students: Student[] }) {
  const { t } = useTranslation()
  const missing = students.filter((student) => student.enrollment_status === 'active' && !student.avatar_url)
  if (!missing.length) return null

  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Camera className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-medium">{t('parent.dashboard.photoTitle')}</p>
            <p className="text-sm text-muted-foreground">{t('parent.dashboard.photoBody')}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {missing.map((student) => (
            <AddPhotoButton key={student.id} student={student} />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
