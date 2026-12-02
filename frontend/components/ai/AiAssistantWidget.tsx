"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Maximize2,
  Minimize2,
  Minus,
  RefreshCw,
  Send,
  Sparkles,
  X,
  ShieldCheck,
  Cpu,
} from "lucide-react";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  time: string;
}

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/$/, "");

const WELCOME_MESSAGE: Message = {
  id: "welcome",
  sender: "ai",
  text: `Xin chào! Tôi là **Trợ lý AI NV-Smart-Edu** 🤖\n\nBạn có thể hỏi tôi bất kỳ câu hỏi nào bằng Tiếng Việt tự nhiên — từ tra cứu **Chương trình đào tạo, Môn học, PLO, CLO, Ma trận** trong hệ thống đến giải thích kiến thức, phân tích số liệu hoặc hỗ trợ công việc hàng ngày.\n\n*Bạn muốn hỏi hoặc trao đổi nội dung gì ngay bây giờ?*`,
  time: "Vừa xong",
};

export default function AiAssistantWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  async function handleSend(textToSend?: string) {
    const query = (textToSend || input).trim();
    if (!query || loading) return;

    const userMsg: Message = {
      id: "u-" + Date.now(),
      sender: "user",
      text: query,
      time: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
    };

    const historyPayload = messages
      .filter((m) => m.id !== "welcome")
      .slice(-10)
      .map((m) => ({
        role: m.sender === "user" ? ("user" as const) : ("assistant" as const),
        content: m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
      const res = await fetch(`${API}/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          prompt: query,
          history: historyPayload,
        }),
      });

      if (!res.ok) {
        throw new Error("Lỗi máy chủ AI");
      }

      const data = await res.json();
      const aiReply = data.reply || "Tôi đã ghi nhận câu hỏi của bạn.";

      setMessages((prev) => [
        ...prev,
        {
          id: "ai-" + Date.now(),
          sender: "ai",
          text: aiReply,
          time: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: "ai-" + Date.now(),
          sender: "ai",
          text: `Không thể kết nối tới máy chủ AI (${API}/ai/chat). Vui lòng kiểm tra Backend đã khởi động chưa.`,
          time: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function formatInline(text: string) {
    const parts = text.split(/(\*\*.*?\*\*|\`.*?\`|\*[^*]+\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={i} className="bg-slate-100 text-indigo-700 px-1 py-0.5 rounded font-mono text-[11px]">{part.slice(1, -1)}</code>;
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return <em key={i} className="italic text-slate-700">{part.slice(1, -1)}</em>;
      }
      return part;
    });
  }

  function renderFormattedText(content: string) {
    const lines = content.split("\n");
    const elements: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Bảng Markdown
      if (line.trim().startsWith("|") && line.trim().endsWith("|")) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          tableLines.push(lines[i].trim());
          i++;
        }

        const parsedRows = tableLines
          .filter((l) => !/^\|[\s\-:|]+\|$/.test(l))
          .map((l) =>
            l
              .slice(1, -1)
              .split("|")
              .map((cell) => cell.trim())
          );

        if (parsedRows.length > 0) {
          const [headerRow, ...bodyRows] = parsedRows;
          elements.push(
            <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100 font-semibold text-slate-700 border-b border-slate-200">
                  <tr>
                    {headerRow.map((cell, cIdx) => (
                      <th key={cIdx} className="px-2 py-1.5 whitespace-nowrap">
                        {formatInline(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {bodyRows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-2 py-1.5 text-slate-700">
                          {formatInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          continue;
        }
      }

      if (line.startsWith("### ")) {
        elements.push(
          <h3 key={i} className="font-bold text-slate-900 text-sm mt-2 mb-1">
            {formatInline(line.replace("### ", ""))}
          </h3>
        );
      } else if (line.startsWith("#### ")) {
        elements.push(
          <h4 key={i} className="font-semibold text-slate-800 text-xs mt-1.5 mb-0.5">
            {formatInline(line.replace("#### ", ""))}
          </h4>
        );
      } else if (line.startsWith("* ") || line.startsWith("- ")) {
        const item = line.replace(/^[\*\-]\s+/, "");
        elements.push(
          <li key={i} className="ml-4 list-disc text-xs text-slate-700 my-0.5 leading-relaxed">
            {formatInline(item)}
          </li>
        );
      } else if (line.startsWith("> ")) {
        elements.push(
          <blockquote key={i} className="border-l-2 border-indigo-500 bg-indigo-50/70 p-2 my-1.5 text-xs text-slate-700 rounded-r">
            {formatInline(line.replace("> ", ""))}
          </blockquote>
        );
      } else if (line.trim() === "") {
        elements.push(<div key={i} className="h-1.5" />);
      } else {
        elements.push(
          <p key={i} className="text-xs text-slate-700 leading-relaxed my-0.5">
            {formatInline(line)}
          </p>
        );
      }
      i++;
    }

    return elements;
  }

  return (
    <>
      {/* 1. NÚT TRÒN NỔI ICON CHATBOX */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-tr from-blue-600 via-indigo-600 to-violet-600 text-white shadow-2xl hover:shadow-indigo-500/50 hover:scale-110 active:scale-95 transition-all duration-200 border border-white/30 group"
          title="Trợ lý AI - Trò chuyện hỗ trợ"
        >
          <div className="relative flex items-center justify-center">
            <Bot size={26} className="group-hover:rotate-12 transition-transform duration-200" />
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border border-white"></span>
            </span>
          </div>
        </button>
      )}

      {/* 2. CỬA SỔ CHATBOT */}
      {isOpen && (
        <div
          className={`fixed z-50 flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-2xl transition-all duration-300 overflow-hidden ${
            isExpanded
              ? "inset-4 md:inset-10"
              : "bottom-6 right-6 w-[94vw] sm:w-[440px] h-[600px] max-h-[85vh]"
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-700 p-3.5 text-white select-none">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm border border-white/20">
                <Cpu size={19} className="text-amber-300" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold leading-tight flex items-center gap-1.5 truncate">
                  Trợ lý AI (NV-Smart-Edu)
                  <span className="rounded bg-emerald-400/20 text-emerald-200 text-[10px] px-1.5 py-0.5 border border-emerald-400/30 font-medium">
                    Online
                  </span>
                </h3>
                <p className="text-[11px] text-indigo-100 truncate">
                  Hỏi đáp thông minh & Hỗ trợ Quản lý Đào tạo
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => setMessages([WELCOME_MESSAGE])}
                className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/15 transition"
                title="Làm mới đoạn hội thoại"
              >
                <RefreshCw size={15} />
              </button>
              {/* Nút dấu "-" thu gọn khung chat về chỉ còn icon */}
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/15 transition"
                title="Thu gọn thành icon"
              >
                <Minus size={16} />
              </button>
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="hidden sm:inline-flex rounded-lg p-1.5 text-indigo-100 hover:bg-white/15 transition"
                title={isExpanded ? "Thu nhỏ kích thước" : "Phóng to"}
              >
                {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/15 transition"
                title="Đóng cửa sổ"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {/* Danh sách tin nhắn */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-slate-50/40">
            {messages.map((msg) => {
              const isAi = msg.sender === "ai";
              return (
                <div key={msg.id} className={`flex gap-2.5 ${isAi ? "justify-start" : "justify-end"}`}>
                  {isAi && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 text-white mt-0.5 shadow-sm">
                      <Sparkles size={14} className="text-amber-200" />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm text-xs leading-relaxed ${
                      isAi
                        ? "bg-white text-slate-800 border border-slate-200/80 rounded-tl-sm"
                        : "bg-indigo-700 text-white rounded-tr-sm font-medium"
                    }`}
                  >
                    {isAi ? renderFormattedText(msg.text) : <p className="whitespace-pre-wrap">{msg.text}</p>}
                    <span
                      className={`block text-[9px] mt-1 text-right ${
                        isAi ? "text-slate-400" : "text-indigo-200"
                      }`}
                    >
                      {msg.time}
                    </span>
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex gap-2.5 items-center text-xs text-slate-500">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
                  <Sparkles size={14} className="animate-spin" />
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-2 text-slate-600 shadow-sm">
                  <span className="inline-flex gap-1 items-center">
                    AI đang xử lý câu hỏi
                    <span className="animate-bounce">.</span>
                    <span className="animate-bounce delay-100">.</span>
                    <span className="animate-bounce delay-200">.</span>
                  </span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Khung nhập câu hỏi tự nhiên */}
          <div className="border-t bg-white p-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex items-end gap-2"
            >
              <textarea
                ref={inputRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Nhập bất kỳ câu hỏi hoặc yêu cầu nào..."
                className="flex-1 max-h-28 resize-none rounded-xl border border-slate-300 px-3.5 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-indigo-700 text-white hover:from-blue-700 hover:to-indigo-800 disabled:bg-slate-200 disabled:text-slate-400 transition shadow"
              >
                <Send size={16} />
              </button>
            </form>
            <div className="mt-1.5 flex justify-between items-center px-1 text-[10px] text-slate-400">
              <span>Hỗ trợ hỏi đáp tự nhiên 100%</span>
              <span className="flex items-center gap-1">
                <ShieldCheck size={11} className="text-emerald-500" />
                NV-Smart-Edu AI
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
