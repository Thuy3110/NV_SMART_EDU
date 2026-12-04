"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, MessageSquarePlus, Reply, Send, X } from "lucide-react";
import {
  AppNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  replyToNotification,
  sendFeedback,
} from "@/services/notifications.service";

type NotificationBellProps = {
  iconSize?: number;
  buttonClassName?: string;
};

export function FeedbackModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setError("Vui lòng nhập nội dung phản ánh.");
      return;
    }
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const res = await sendFeedback({
        subject: subject.trim() || undefined,
        content: content.trim(),
      });
      setSuccess(res.message);
      setSubject("");
      setContent("");
      setTimeout(() => {
        setSuccess("");
        onClose();
      }, 900);
    } catch {
      setError("Không thể gửi phản ánh. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 bg-slate-50">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <MessageSquarePlus size={16} className="text-blue-600" />
            Gửi phản ánh tới Quản trị viên
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
              {success}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tiêu đề (tùy chọn)
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ví dụ: Sai danh sách lớp / Nhầm học phần..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nội dung phản ánh <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Nhập nội dung cần phản ánh tới quản trị viên..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#165aa7] px-4 py-2 text-xs font-bold text-white hover:bg-[#124a8a] disabled:opacity-50"
            >
              <Send size={13} />
              {submitting ? "Đang gửi..." : "Gửi phản ánh"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function NotificationBell({
  iconSize = 20,
  buttonClassName = "text-slate-600 hover:text-[#165aa7]",
}: NotificationBellProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<AppNotification | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [replySuccess, setReplySuccess] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem("user");
      if (raw) {
        const parsed = JSON.parse(raw) as { role?: string };
        const role = String(parsed.role || "").trim().toUpperCase();
        setIsAdmin(["ADMIN", "SUPER_ADMIN", "SUPER USER"].includes(role));
      }
    } catch {
      // Ignore
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (!localStorage.getItem("accessToken")) return;
    try {
      const data = await getNotifications();
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Ignore background polling errors silently
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const timer = setInterval(() => {
      void loadNotifications();
    }, 15000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadNotifications();
    }
  };

  const handleItemClick = async (item: AppNotification) => {
    if (!item.isRead) {
      try {
        await markNotificationRead(item.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Ignore
      }
    }
    setOpen(false);
    if (item.link) {
      router.push(item.link);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  const handleOpenReply = (item: AppNotification) => {
    setOpen(false);
    setReplyTarget(item);
    setReplyContent("");
    setReplyError("");
    setReplySuccess("");
  };

  const handleReplySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyTarget) return;
    if (!replyContent.trim()) {
      setReplyError("Vui lòng nhập nội dung phản hồi.");
      return;
    }
    setReplySubmitting(true);
    setReplyError("");
    setReplySuccess("");
    try {
      const res = await replyToNotification(replyTarget.id, replyContent.trim());
      setReplySuccess(res.message);
      setNotifications((prev) =>
        prev.map((n) => (n.id === replyTarget.id ? { ...n, isRead: true } : n)),
      );
      if (!replyTarget.isRead) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
      setTimeout(() => {
        setReplyTarget(null);
        setReplySuccess("");
      }, 900);
    } catch {
      setReplyError("Không thể gửi phản hồi. Vui lòng thử lại.");
    } finally {
      setReplySubmitting(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className={`relative cursor-pointer ${buttonClassName}`}
        title="Thông báo"
      >
        <Bell size={iconSize} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center leading-none shadow-xs">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-9 w-[360px] rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
            <span className="text-xs font-bold text-slate-900">
              Thông báo ({unreadCount} chưa đọc)
            </span>
            <div className="flex items-center gap-2">
              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setFeedbackOpen(true);
                  }}
                  className="text-[11px] font-semibold text-blue-600 hover:underline"
                >
                  Gửi phản ánh
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-blue-700"
                  title="Đánh dấu tất cả đã đọc"
                >
                  <CheckCheck size={13} />
                  Đọc hết
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Chưa có thông báo nào.
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={`px-4 py-3 transition hover:bg-slate-50 ${
                    item.isRead ? "bg-white" : "bg-blue-50/50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void handleItemClick(item)}
                    className="w-full text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-xs ${
                          item.isRead
                            ? "font-semibold text-slate-700"
                            : "font-bold text-slate-900"
                        }`}
                      >
                        {item.title}
                      </p>
                      {!item.isRead && (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                      {item.message}
                    </p>
                  </button>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <p className="text-[10px] text-slate-400">
                      {new Date(item.createdAt).toLocaleString("vi-VN")}
                    </p>
                    {isAdmin &&
                      item.type === "LECTURER_FEEDBACK" &&
                      item.sender && (
                        <button
                          type="button"
                          onClick={() => handleOpenReply(item)}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Reply size={11} />
                          Phản hồi
                        </button>
                      )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {!isAdmin && (
        <FeedbackModal
          open={feedbackOpen}
          onClose={() => setFeedbackOpen(false)}
        />
      )}

      {isAdmin && replyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Reply size={16} className="text-blue-600" />
                Phản hồi giảng viên
              </h3>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleReplySubmit} className="p-5 space-y-4">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                <p className="font-bold text-slate-900">{replyTarget.title}</p>
                <p className="mt-1 text-slate-600">{replyTarget.message}</p>
              </div>

              {replyError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {replyError}
                </div>
              )}
              {replySuccess && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
                  {replySuccess}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nội dung phản hồi <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  value={replyContent}
                  onChange={(e) => setReplyContent(e.target.value)}
                  placeholder="Nhập nội dung phản hồi gửi lại giảng viên..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={replySubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#165aa7] px-4 py-2 text-xs font-bold text-white hover:bg-[#124a8a] disabled:opacity-50"
                >
                  <Send size={13} />
                  {replySubmitting ? "Đang gửi..." : "Gửi phản hồi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
