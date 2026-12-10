import { useEffect, useRef, useState } from "react";
import { Bell, Inbox } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/hooks/useNotifications";
import { EmptyState, Spinner } from "@/components/ui/Feedback";
import { formatRelativeTime } from "@/lib/format";

export function NotificationBell() {
  const { authUser, role } = useAuth();
  const { items, unread, loading, error, markAllRead } = useNotifications(authUser?.id ?? null, role);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative grid size-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-clinical-300 hover:text-clinical-700"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-5 text-white ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-[22rem] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-panel">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">Notifications</p>
              <p className="text-[11px] text-slate-500">
                {unread > 0 ? `${unread} unread for your role` : "You are all caught up"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unread === 0}
              className="rounded-md px-2 py-1 text-[11px] font-semibold text-clinical-700 hover:bg-clinical-50 disabled:cursor-not-allowed disabled:text-slate-300"
            >
              Mark all read
            </button>
          </div>

          <div className="scrollbar-slim max-h-80 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                <Spinner /> Loading alerts…
              </div>
            ) : error ? (
              <p className="px-4 py-6 text-xs text-rose-600">{error}</p>
            ) : items.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="No alerts"
                description="Trigger-generated alerts (low stock, PM escalation) will appear here."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((item) => (
                  <li key={item.notification_id} className={`px-4 py-3 ${item.is_read ? "" : "bg-clinical-50/40"}`}>
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${
                          item.is_read ? "bg-slate-200" : "bg-clinical-600"
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">{item.message}</p>
                        <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">
                          {formatRelativeTime(item.created_at)}
                          {item.recipient_role ? ` · ${item.recipient_role}` : ""}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
