import { ChevronDown } from 'lucide-react'
import type { TermsSection } from '@/api/terms'

/**
 * An agreement as a list of sections that open and close, so a long one is easy
 * to move through on a phone. The text is plain text (never HTML): line breaks
 * are kept, and nothing the operator types can run as code.
 */
export function TermsSections({ sections }: { sections: TermsSection[] }) {
  return (
    <div className="flex flex-col gap-2">
      {sections.map((section, index) => (
        <details key={index} className="group rounded-lg border" open={index === 0}>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium select-none">
            <span>{section.title}</span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <p className="border-t px-3 py-2.5 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
            {section.body}
          </p>
        </details>
      ))}
    </div>
  )
}
