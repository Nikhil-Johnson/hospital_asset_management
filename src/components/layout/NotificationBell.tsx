import { displayMessage, labelOrHumanize } from "@/lib/display";
import { useEffect, useRef, useState } from "react";
import { Bell, Inbox } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/hooks/useNotifications";
import { EmptyState, Spinner } from "@/components/ui/Feedback";
import { formatRelativeTime } from "@/lib/format";

export function NotificationBell() {
  const { hospitalId, appUser, role } = useAuth();
  const { items, unread, loading, error, markAllRead } = useNotifications(hospitalId, appUser?.user_id ?? null, role);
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
        className="relative grid size-9 place-items-center rounded-md text-stone-600 transition-colors hover:bg-stone-200/60 hover:text-stone-900"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
      >
        <Bell className="size-4.5" aria-hidden="true" />
        {unread > 0 ? (
          <span className="absolute right-0 top-0 grid min-w-4 place-items-center rounded-full bg-[#B91C1C] px-1 text-[9px] font-bold leading-4 text-white ring-2 ring-[#FAFAF8]">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="fixed inset-x-4 top-14 z-50 mt-2 sm:absolute sm:inset-auto sm:right-0 sm:w-[22rem] overflow-hidden nav-glass">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-stone-900">Notifications</p>
              <p className="text-[11px] text-stone-500">
                {unread > 0 ? `${unread} unread for your role` : "You are all caught up"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unread === 0}
              className="rounded px-2 py-1 text-[11px] font-semibold text-[#115E59] transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:text-stone-300"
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
              <p className="px-4 py-6 text-xs text-rose-600">{displayMessage(error)}</p>
            ) : items.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="No alerts"
                description="Alerts like Low stock, PM Escalation will appear here."
              />
            ) : (
              <ul className="divide-y divide-stone-100">
                {items.map((item) => (
                  <li key={item.notification_id} className={`px-4 py-3 ${item.is_read ? "" : "bg-stone-50"}`}>
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-1.5 size-1.5 shrink-0 rounded-full ${
                          item.is_read ? "bg-stone-300" : "bg-[#115E59]"
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-stone-900">{displayMessage(item.title)}</p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-stone-600">{displayMessage(item.message)}</p>
                        <p className="mt-1 text-[10px] uppercase tracking-[0.06em] text-stone-400">
                          {formatRelativeTime(item.created_at)}
                          {item.recipient_role ? ` · ${labelOrHumanize(item.recipient_role)}` : ""}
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
