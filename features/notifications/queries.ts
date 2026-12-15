import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type NotificationItem = {
  id: string;
  area: string;
  title: string;
  message: string;
  severity: string;
  href: string | null;
  read: boolean;
  createdAt: string;
};

type Payload = { items: NotificationItem[]; unread: number };

export function useNotifications(limit = 30) {
  return useQuery<Payload>({
    queryKey: ["notifications", limit],
    queryFn: async () => {
      const r = await fetch(`/api/notifications?limit=${limit}`, {
        cache: "no-store",
      });
      if (!r.ok) return { items: [], unread: 0 };
      return r.json();
    },
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids?: string[]) => {
      await fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ids && ids.length ? { ids } : {}),
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
}
