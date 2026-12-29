export function BrandLogo({ tone = "dark" }: { tone?: "light" | "dark" }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="grid size-8 place-items-center rounded-md bg-[#115E59] text-white">
        <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
          <path d="M10 2h4v8h8v4h-8v8h-4v-8H2v-4h8V2Z" />
        </svg>
      </span>
      <span className={`text-base font-bold tracking-tight ${tone === "light" ? "text-white" : "text-stone-900"}`}>BMAMMS</span>
    </span>
  );
}
