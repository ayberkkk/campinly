"use client"

import { useId, useState } from "react"
import { Combobox } from "@base-ui/react/combobox"
import { Check, ChevronDown, MapPin, X } from "lucide-react"

import { matchProvinces } from "@/lib/services/route-geometry"
import type { RouteProvince } from "@/lib/services/route"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

const iconButton =
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"

/** Yazdıkça aranan il seçici; her seçeneğin sağında ildeki kamp sayısı. */
export function ProvinceCombobox({
  label,
  provinces,
  value,
  onChange,
  invalid,
  inputRef,
  action,
  className,
}: {
  label: string
  provinces: RouteProvince[]
  value: string | undefined
  onChange: (slug: string | undefined) => void
  invalid?: boolean
  inputRef?: React.Ref<HTMLInputElement>
  /** Etiket satırının sağındaki küçük eylem */
  action?: React.ReactNode
  className?: string
}) {
  const id = useId()
  const [query, setQuery] = useState("")
  const selected = provinces.find((p) => p.slug === value) ?? null
  // Kutuda seçili ilin adı duruyorsa liste süzülmez
  const items = matchProvinces(provinces, query === selected?.name ? "" : query)

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {action}
      </div>
      <Combobox.Root
        items={provinces}
        filteredItems={items}
        value={selected}
        autoHighlight
        itemToStringLabel={(p: RouteProvince) => p.name}
        isItemEqualToValue={(a: RouteProvince, b: RouteProvince) => a.slug === b.slug}
        onValueChange={(p) => onChange(p?.slug)}
        onInputValueChange={setQuery}
        onOpenChange={(open) => {
          if (!open) setQuery("")
        }}
      >
        <Combobox.InputGroup
          className={cn(
            "flex h-12 items-center rounded-xl border bg-background pl-3 transition-[border-color,box-shadow] duration-150 ease-out-strong focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
            invalid ? "border-destructive" : "border-input"
          )}
        >
          <MapPin aria-hidden="true" className="size-4 shrink-0 text-primary" />
          <Combobox.Input
            ref={inputRef}
            id={id}
            placeholder="İl ara"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={invalid || undefined}
            onFocus={(e) => e.currentTarget.select()}
            className="h-full min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground"
          />
          {selected ? (
            <Combobox.Clear className={iconButton} aria-label={`${label}: seçimi temizle`}>
              <X aria-hidden="true" className="size-4" />
            </Combobox.Clear>
          ) : (
            <Combobox.Trigger className={iconButton} aria-label={`${label}: il listesini aç`}>
              <ChevronDown aria-hidden="true" className="size-4" />
            </Combobox.Trigger>
          )}
        </Combobox.InputGroup>
        <Combobox.Portal>
          <Combobox.Positioner sideOffset={6} collisionPadding={8} className="z-50 outline-none">
            <Combobox.Popup className="max-h-[min(20rem,var(--available-height))] w-(--anchor-width) max-w-(--available-width) origin-(--transform-origin) overflow-y-auto overscroll-contain rounded-xl border bg-popover p-1 text-popover-foreground shadow-[0_12px_32px_-12px_oklch(0.2_0.03_160/0.45)] transition-[opacity,scale] duration-150 ease-out-strong data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0">
              <Combobox.Empty className="px-3 py-3 text-sm text-muted-foreground empty:hidden">Böyle bir il bulamadık.</Combobox.Empty>
              <Combobox.List>
                {(p: RouteProvince) => (
                  <Combobox.Item
                    key={p.slug}
                    value={p}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-[0.9375rem] outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                  >
                    <span className="flex size-4 shrink-0 items-center justify-center">
                      <Combobox.ItemIndicator>
                        <Check aria-hidden="true" className="size-4 text-primary" />
                      </Combobox.ItemIndicator>
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{p.count ? `${formatCount(p.count)} kamp` : "kamp yok"}</span>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </div>
  )
}
