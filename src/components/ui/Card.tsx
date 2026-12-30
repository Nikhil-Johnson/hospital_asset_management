import type { ReactNode } from "react";

type CardProps = {
  children: ReactNode;
  className?: string;
};

export function Card({ children, className = "" }: CardProps) {
  return (
    <section data-refresh-surface className={`rounded-md border border-stone-200/80 bg-white ${className}`}>{children}</section>
  );
}

export function CardHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/80 px-5 py-4">
      <div className="min-w-0 wrap-anywhere">
        <h2 className="text-base font-semibold tracking-tight text-stone-900">{title}</h2>
        {description ? <p className="mt-1 text-xs leading-relaxed text-stone-500">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ children, className = "" }: CardProps) {
  return <div className={`px-5 py-4 ${className}`}>{children}</div>;
}
