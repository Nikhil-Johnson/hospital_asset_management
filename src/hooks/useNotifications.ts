import { useCallback, useRef, useState } from "react";
import { useInitialLoad } from "./useInitialLoad";
import { supabase } from "@/lib/supabase";
import type { NotificationRow, UserRole } from "@/types/bmamms";

type NotificationState = {
  items: NotificationRow[];
  unread: number;
  error: string | null;
};

const INITIAL: NotificationState = { items: [], unread: 0, error: null };

export function useNotifications(hospitalId: string | null, userId: string | null, role: UserRole | null) {
  const [state, setState] = useState<NotificationState>(INITIAL);
  const requestRef = useRef(0);

  const recipient = userId && role ? `recipient_user_id.eq.${userId},recipient_role.eq.${role}` : null;

  const filter = hospitalId ? recipient : role === "SUPER_ADMIN" ? recipient : null;
  const load = useCallback(async () => {
    if (!filter) {
      setState({ items: [], unread: 0, error: null });
      return;
    }

    const requestId = ++requestRef.current;
    setState((prev) => ({ ...prev, error: null }));

    const [listResult, countResult] = await Promise.all([
      supabase
        .from("notifications_alerts")
        .select("*")
        .match(hospitalId ? { hospital_id: hospitalId } : {})
        .or(filter)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("notifications_alerts")
        .select("*", { count: "exact", head: true })
        .match(hospitalId ? { hospital_id: hospitalId } : {})
        .or(filter)
        .eq("is_read", false),
    ]);

    if (requestId !== requestRef.current) return;

    if (listResult.error || countResult.error) {
      setState({
        items: [],
        unread: 0,
        error: listResult.error?.message ?? countResult.error?.message ?? "Could not load alerts.",
      });
      return;
    }

    setState({
      items: listResult.data ?? [],
      unread: countResult.count ?? 0,
      error: null,
    });
  }, [hospitalId, filter]);

  const loading = useInitialLoad(load);

  const markAllRead = useCallback(async () => {
    if (!filter) return;
    const { error } = await supabase
      .from("notifications_alerts")
      .update({ is_read: true })
      .match(hospitalId ? { hospital_id: hospitalId } : {})
      .or(filter)
      .eq("is_read", false);

    if (!error) await load();
  }, [hospitalId, filter, load]);

  return { ...state, loading, markAllRead, refresh: load };
}
