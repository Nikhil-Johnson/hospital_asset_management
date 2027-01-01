export function BrandLogo({ tone = "dark" }: { tone?: "light" | "dark" }) {
  return (
    <span className="inline-flex items-center gap-2">
      <img src="/images/bmamms-logo.png" alt="" width="40" height="40"
        className={tone === "light" ? "aspect-square object-contain size-11 rounded-full bg-white p-1" : "aspect-square object-contain size-10"} />
      <span className={`text-base font-bold tracking-tight ${tone === "light" ? "text-white" : "text-stone-900"}`}>BMAMMS</span>
    </span>
  );
}
