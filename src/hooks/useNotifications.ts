import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { NotificationRow, UserRole } from "@/types/bmamms";

type NotificationState = {
  items: NotificationRow[];
  unread: number;
  loading: boolean;
  error: string | null;
};

const INITIAL: NotificationState = { items: [], unread: 0, loading: true, error: null };

export function useNotifications(userId: string | null, role: UserRole | null) {
  const [state, setState] = useState<NotificationState>(INITIAL);
  const requestRef = useRef(0);

  const filter = userId && role ? `recipient_user_id.eq.${userId},recipient_role.eq.${role}` : null;

  const load = useCallback(async () => {
    if (!filter) {
      setState({ items: [], unread: 0, loading: false, error: null });
      return;
    }

    const requestId = ++requestRef.current;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    const [listResult, countResult] = await Promise.all([
      supabase
        .from("notifications_alerts")
        .select("*")
        .or(filter)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase
        .from("notifications_alerts")
        .select("*", { count: "exact", head: true })
        .or(filter)
        .eq("is_read", false),
    ]);

    if (requestId !== requestRef.current) return;

    if (listResult.error || countResult.error) {
      setState({
        items: [],
        unread: 0,
        loading: false,
        error: listResult.error?.message ?? countResult.error?.message ?? "Could not load alerts.",
      });
      return;
    }

    setState({
      items: listResult.data ?? [],
      unread: countResult.count ?? 0,
      loading: false,
      error: null,
    });
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const markAllRead = useCallback(async () => {
    if (!filter) return;
    const { error } = await supabase
      .from("notifications_alerts")
      .update({ is_read: true })
      .or(filter)
      .eq("is_read", false);

    if (!error) await load();
  }, [filter, load]);

  return { ...state, markAllRead, refresh: load };
}
