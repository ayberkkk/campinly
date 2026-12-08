import { ContourLines } from "@/components/brand/contour"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate flex flex-1 flex-col overflow-hidden">
      <ContourLines
        animate={false}
        className="absolute inset-0 -z-10 size-full opacity-50"
        peaks={[{ cx: 330, cy: 80, rings: 12, r0: 20, step: 18, seed: 1.2 }]}
      />
      <div className="px-safe mx-auto flex w-full max-w-md flex-1 flex-col justify-start py-8 sm:justify-center sm:py-14">
        {children}
      </div>
    </div>
  )
}
