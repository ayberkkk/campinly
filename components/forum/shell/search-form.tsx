import Form from "next/form"
import { Search } from "lucide-react"

import { cn } from "@/lib/utils"

/** Forum araması: düz GET formu, JavaScript olmadan da /forum/ara?q= açar. */
export function ForumSearchForm({ defaultValue, autoFocus, id, className, inputClassName }: { defaultValue?: string; autoFocus?: boolean; id: string; className?: string; inputClassName?: string }) {
  return (
    <Form action="/forum/ara" role="search" aria-label="Forumda ara" className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">
        Forumda ara
      </label>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-[1.125rem] -translate-y-1/2 opacity-70" />
      <input
        id={id}
        name="q"
        type="search"
        required
        minLength={2}
        maxLength={80}
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="search"
        placeholder="Konularda ara"
        className={cn("h-11 w-full rounded-full pr-4 pl-11 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/60", inputClassName)}
      />
    </Form>
  )
}
