import api from "./api";

export type AppNotification = {
  id: number;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  sender?: {
    id: number;
    fullName: string;
    username: string;
    role: string;
  } | null;
};

export type NotificationsResponse = {
  notifications: AppNotification[];
  unreadCount: number;
};

export async function getNotifications() {
  const response = await api.get<NotificationsResponse>("/notifications");
  return response.data;
}

export async function markNotificationRead(id: number) {
  const response = await api.patch<{ message: string }>(
    `/notifications/${id}/read`,
  );
  return response.data;
}

export async function markAllNotificationsRead() {
  const response = await api.patch<{ message: string; count: number }>(
    "/notifications/read-all",
  );
  return response.data;
}

export async function sendFeedback(payload: {
  subject?: string;
  content: string;
}) {
  const response = await api.post<{ message: string }>(
    "/notifications/feedback",
    payload,
  );
  return response.data;
}

export async function replyToNotification(id: number, content: string) {
  const response = await api.post<{ message: string }>(
    `/notifications/${id}/reply`,
    { content },
  );
  return response.data;
}
