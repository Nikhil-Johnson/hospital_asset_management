import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "clinical" | "success" | "warning" | "danger" | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "text-[#475569] before:bg-[#64748B]",
  clinical: "text-[#0F524A] before:bg-[#0F6258]",
  success: "text-[#0F524A] before:bg-[#0F6258]",
  warning: "text-[#92400E] before:bg-[#B45309]",
  danger: "text-[#991B1B] before:bg-[#B91C1C]",
  info: "text-[#334155] before:bg-[#1D4ED8]",
};

export function Badge({
  children, tone = "neutral", status = false, className = "",
}: {
  children: ReactNode;
  tone?: BadgeTone;
  status?: boolean;
  className?: string;
}) {
  const style = status
    ? `before:size-[5px] before:shrink-0 before:rounded-full ${tones[tone]}`
    : "text-stone-600";
  return (
    <span className={`inline-flex items-center align-middle gap-1.5 whitespace-nowrap text-[12.5px] font-medium leading-none tracking-[-0.005em] ${style} ${className}`}>
      {children}
    </span>
  );
}
