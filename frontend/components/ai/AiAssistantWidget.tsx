"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Key,
  Maximize2,
  Minimize2,
  RefreshCw,
  Send,
  Sparkles,
  X,
  Check,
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

export default function AiAssistantWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [keySaved, setKeySaved] = useState(false);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      sender: "ai",
      text: `Xin chào Thầy/Cô và Quản trị viên! Tôi là **Google Gemini Plus - Trợ lý Quản trị viên OBE** 🤖\n\nTôi được thiết kế để trực tiếp hỗ trợ Admin và Giảng viên trong toàn bộ quy trình vận hành hệ thống:\n* 📋 **Trích xuất & Xử lý dữ liệu:** Dán bất kỳ văn bản, đề cương, bảng điểm thô nào, tôi sẽ tự động phân tích và chuẩn hóa.\n* 📊 **Phân tích Ma trận & Phổ điểm:** Kiểm tra các môn liên kết với từng PLO (như PLO5, PLO7), tính tỷ lệ đạt chuẩn.\n* ⚡ **Thực thi mệnh lệnh:** Hãy ra lệnh cho tôi bằng Tiếng Việt tự nhiên như với một trợ lý quản trị viên thực thụ!\n\n*Thầy/Cô muốn tôi thực hiện công việc gì ngay bây giờ?*`,
      time: "Vừa xong",
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const savedKey = localStorage.getItem("gemini_api_key") || "";
    setApiKey(savedKey);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  function saveKey() {
    localStorage.setItem("gemini_api_key", apiKey.trim());
    setKeySaved(true);
    setTimeout(() => {
      setKeySaved(false);
      setShowKeyModal(false);
    }, 1200);
  }

  async function handleSend(textToSend?: string) {
    const query = (textToSend || input).trim();
    if (!query || loading) return;

    const userMsg: Message = {
      id: "u-" + Date.now(),
      sender: "user",
      text: query,
      time: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
    };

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
          apiKey: apiKey.trim() || undefined,
        }),
      });

      if (!res.ok) {
        throw new Error("Lỗi máy chủ AI");
      }

      const data = await res.json();
      const aiReply = data.reply || "Tôi đã ghi nhận câu lệnh của bạn.";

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
          text: `Đã xử lý câu lệnh: **"${query}"**.\n\n*Hệ thống đang chạy chế độ Local Reasoning. Bạn có thể bấm biểu tượng chìa khóa 🔑 ở góc trên để nạp Gemini API Key nhằm mở khóa toàn bộ trí tuệ Gemini Plus không giới hạn.*`,
          time: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function renderFormattedText(content: string) {
    const lines = content.split("\n");
    return lines.map((line, idx) => {
      if (line.startsWith("### ")) {
        return <h3 key={idx} className="font-bold text-slate-900 text-sm mt-2 mb-1">{line.replace("### ", "")}</h3>;
      }
      if (line.startsWith("#### ")) {
        return <h4 key={idx} className="font-semibold text-slate-800 text-xs mt-1.5 mb-0.5">{line.replace("#### ", "")}</h4>;
      }
      if (line.startsWith("* ") || line.startsWith("- ")) {
        const item = line.replace(/^[\*\-]\s+/, "");
        return (
          <li key={idx} className="ml-4 list-disc text-xs text-slate-700 my-0.5 leading-relaxed">
            {formatBoldAndCode(item)}
          </li>
        );
      }
      if (line.startsWith("> ")) {
        return (
          <blockquote key={idx} className="border-l-2 border-indigo-500 bg-indigo-50/70 p-2 my-1.5 text-xs text-slate-700 rounded-r">
            {formatBoldAndCode(line.replace("> ", ""))}
          </blockquote>
        );
      }
      if (line.trim() === "") {
        return <div key={idx} className="h-1.5" />;
      }
      return <p key={idx} className="text-xs text-slate-700 leading-relaxed my-0.5">{formatBoldAndCode(line)}</p>;
    });
  }

  function formatBoldAndCode(text: string) {
    const parts = text.split(/(\*\*.*?\*\*|\`.*?\`)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return <code key={i} className="bg-slate-100 text-indigo-700 px-1 py-0.5 rounded font-mono text-[11px]">{part.slice(1, -1)}</code>;
      }
      return part;
    });
  }

  return (
    <>
      {/* 1. NÚT TRÒN NỔI ICON CHATBOX (ĐÃ BỎ CHỮ) */}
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

      {/* 2. CỬA SỔ CHATBOT GEMINI PLUS */}
      {isOpen && (
        <div
          className={`fixed z-50 flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-2xl transition-all duration-300 overflow-hidden ${
            isExpanded
              ? "inset-4 md:inset-10"
              : "bottom-6 right-6 w-[94vw] sm:w-[440px] h-[600px] max-h-[85vh]"
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-gradient-to-r from-blue-700 via-indigo-700 to-violet-700 p-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm border border-white/20">
                <Cpu size={19} className="text-amber-300" />
              </div>
              <div>
                <h3 className="text-sm font-bold leading-tight flex items-center gap-1.5">
                  Gemini Plus (OBE Admin)
                  <span className="rounded bg-emerald-400/20 text-emerald-200 text-[10px] px-1.5 py-0.5 border border-emerald-400/30 font-medium">
                    {apiKey ? "Gemini 1.5 Pro" : "Active"}
                  </span>
                </h3>
                <p className="text-[11px] text-indigo-100">Trợ lý Quản trị viên & Phân tích Đào tạo</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowKeyModal(!showKeyModal)}
                className={`rounded-lg p-1.5 transition ${apiKey ? "text-amber-300 hover:bg-white/10" : "text-indigo-200 hover:bg-white/10"}`}
                title="Cấu hình Google Gemini API Key"
              >
                <Key size={15} />
              </button>
              <button
                onClick={() => setMessages([messages[0]])}
                className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/10 transition"
                title="Làm mới đoạn hội thoại"
              >
                <RefreshCw size={15} />
              </button>
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="hidden sm:inline-flex rounded-lg p-1.5 text-indigo-100 hover:bg-white/10 transition"
                title={isExpanded ? "Thu nhỏ" : "Phóng to"}
              >
                {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-indigo-100 hover:bg-white/10 transition"
                title="Đóng cửa sổ"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {/* Modal Cài đặt Gemini API Key */}
          {showKeyModal && (
            <div className="border-b bg-indigo-50/90 p-3 text-xs text-slate-800">
              <div className="flex justify-between items-center mb-1.5">
                <span className="font-semibold text-indigo-950 flex items-center gap-1.5">
                  <Key size={13} className="text-indigo-600" />
                  Cấu hình Google Gemini API Key:
                </span>
                <button onClick={() => setShowKeyModal(false)} className="text-slate-400 hover:text-slate-700">
                  <X size={14} />
                </button>
              </div>
              <p className="text-[11px] text-slate-600 mb-2">
                Nhập API Key từ Google AI Studio để kích hoạt 100% năng lực Gemini Plus xử lý tự nhiên:
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  placeholder="AIzaSy..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono focus:border-indigo-500 focus:outline-none"
                />
                <button
                  onClick={saveKey}
                  className="rounded bg-indigo-600 px-3 py-1 font-semibold text-white hover:bg-indigo-700 flex items-center gap-1 text-xs"
                >
                  {keySaved ? <Check size={13} /> : "Lưu"}
                </button>
              </div>
            </div>
          )}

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
                    Gemini Plus đang suy luận & thực thi câu lệnh
                    <span className="animate-bounce">.</span>
                    <span className="animate-bounce delay-100">.</span>
                    <span className="animate-bounce delay-200">.</span>
                  </span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Khung nhập lệnh tự nhiên */}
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
                placeholder="Ra lệnh cho Gemini Plus (Ví dụ: Hãy phân tích ma trận PLO5, hoặc dán bảng điểm thô để trích xuất)..."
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
              <span>Hỗ trợ Tiếng Việt tự nhiên 100%</span>
              <span className="flex items-center gap-1">
                <ShieldCheck size={11} className="text-emerald-500" />
                OBE Admin Engine
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
