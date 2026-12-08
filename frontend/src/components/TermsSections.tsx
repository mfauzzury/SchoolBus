import type { TermsSection } from '@/api/terms'
import { cn } from '@/lib/utils'

/**
 * An agreement shown as one box of a fixed height that scrolls, with every section
 * in order. The text is plain text (never HTML): line breaks are kept, and nothing
 * the operator types can run as code.
 */
export function TermsSections({
  title,
  sections,
  className,
}: {
  /** Names the box for screen readers. */
  title: string
  sections: TermsSection[]
  className?: string
}) {
  return (
    <div
      role="region"
      aria-label={title}
      // Focusable so the keyboard can scroll it.
      tabIndex={0}
      className={cn(
        'h-80 overflow-y-auto rounded-lg border bg-muted/20 p-3 text-sm leading-relaxed focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        className,
      )}
    >
      <div className="flex flex-col gap-4">
        {sections.map((section, index) => (
          <section key={index} className="flex flex-col gap-1.5">
            <h3 className="font-medium">
              {index + 1}. {section.title}
            </h3>
            <p className="whitespace-pre-line text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  )
}
