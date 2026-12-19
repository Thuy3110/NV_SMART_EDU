"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminLayout from "@/components/layout/AdminLayout";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileSpreadsheet,
  HelpCircle,
  MessageSquareText,
  RefreshCw,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import * as XLSX from "xlsx";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/$/, "");

type QuestionSummary = {
  id: number;
  questionText: string;
  type: string;
  responseCount: number;
  average: number | null;
  counts: Record<string, number>;
};

type RespondentItem = {
  id: number;
  fullName: string;
  className: string;
  studentCode?: string;
  submittedAt: string;
};

type FormReport = {
  id: number;
  code: string;
  year: string;
  title: string;
  enabled: boolean;
  questionCount: number;
  responseCount: number;
  lastSubmittedAt?: string | null;
  questions?: QuestionSummary[];
  respondents?: RespondentItem[];
};

type Report = {
  totalForms: number;
  activeForms: number;
  totalResponses: number;
  totalQuestions: number;
  forms: FormReport[];
};

const QUESTION_TYPE_LABELS: Record<string, { label: string; badge: string }> = {
  single: { label: "Một lựa chọn", badge: "bg-blue-50 text-blue-700 border-blue-200" },
  multiple: { label: "Nhiều lựa chọn", badge: "bg-violet-50 text-violet-700 border-violet-200" },
  rating: { label: "Đánh giá sao", badge: "bg-amber-50 text-amber-700 border-amber-200" },
  text: { label: "Tự luận / Góp ý", badge: "bg-slate-100 text-slate-700 border-slate-200" },
};

function formatDateTime(value?: string | null) {
  if (!value) return "Chưa có phản hồi";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function SurveysReportsPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [selectedFormId, setSelectedFormId] = useState<number | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API}/reports/surveys`, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Không tải được báo cáo khảo sát (HTTP ${response.status}).`);
      }
      const data = (await response.json()) as Report;
      setReport(data);

      // Mặc định chọn phiếu có phản hồi đầu tiên (hoặc phiếu đầu tiên)
      if (data.forms?.length > 0) {
        const preferred = data.forms.find((f) => f.responseCount > 0) || data.forms[0];
        setSelectedFormId((prev) =>
          prev && data.forms.some((f) => f.id === prev) ? prev : preferred.id
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được báo cáo khảo sát.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const availableYears = useMemo(() => {
    if (!report) return [];
    const set = new Set(report.forms.map((f) => f.year).filter(Boolean));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [report]);

  const filteredForms = useMemo(() => {
    if (!report) return [];
    const q = search.trim().toLowerCase();
    return report.forms.filter((f) => {
      if (yearFilter !== "all" && f.year !== yearFilter) return false;
      if (statusFilter === "active" && !f.enabled) return false;
      if (statusFilter === "inactive" && f.enabled) return false;
      if (q && !f.code.toLowerCase().includes(q) && !f.title.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [report, search, yearFilter, statusFilter]);

  const selectedForm = useMemo(() => {
    if (!report) return null;
    return (
      filteredForms.find((f) => f.id === selectedFormId) ||
      report.forms.find((f) => f.id === selectedFormId) ||
      filteredForms[0] ||
      null
    );
  }, [report, filteredForms, selectedFormId]);

  const chartData = useMemo(() => {
    return filteredForms.slice(0, 10).map((f) => ({
      name: f.code,
      fullTitle: f.title,
      phanHoi: f.responseCount,
      cauHoi: f.questionCount,
    }));
  }, [filteredForms]);

  function handleExportExcel() {
    if (!report) return;

    const formRows = filteredForms.map((f, idx) => ({
      STT: idx + 1,
      "Mã phiếu": f.code,
      "Tên phiếu khảo sát": f.title,
      "Năm học": f.year,
      "Số câu hỏi": f.questionCount,
      "Lượt phản hồi": f.responseCount,
      "Trạng thái": f.enabled ? "Đang bật" : "Đã tắt",
      "Phản hồi gần nhất": formatDateTime(f.lastSubmittedAt),
    }));

    const questionRows: Array<Record<string, string | number>> = [];
    filteredForms.forEach((f) => {
      (f.questions || []).forEach((q, qIdx) => {
        const dist = Object.entries(q.counts || {})
          .map(([k, v]) => `${k}: ${v}`)
          .join("; ");
        questionRows.push({
          "Mã phiếu": f.code,
          "Tên phiếu": f.title,
          STT: qIdx + 1,
          "Nội dung câu hỏi": q.questionText,
          Loại: QUESTION_TYPE_LABELS[q.type]?.label || q.type,
          "Số lượt trả lời": q.responseCount,
          "Điểm TB": q.average ?? "—",
          "Phân bố đáp án": dist || "Chưa có dữ liệu",
        });
      });
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(formRows), "Tong_hop_phieu");
    if (questionRows.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(questionRows), "Chi_tiet_cau_hoi");
    }
    XLSX.writeFile(wb, `Bao-cao-khao-sat-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 rounded-2xl border border-rose-100 bg-gradient-to-r from-white via-rose-50/40 to-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100/80 px-3 py-1 text-xs font-semibold text-[#881337]">
              <BarChart3 size={13} />
              Đánh giá gián tiếp & Phản hồi người học
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Thống kê & Báo cáo Khảo sát
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Tổng hợp trực tiếp số liệu phiếu khảo sát, lượt phản hồi và phân bố câu trả lời từ cơ sở dữ liệu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadReport()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60 transition"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!report || filteredForms.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#881337] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#6e0f2c] disabled:opacity-50 transition"
            >
              <Download size={15} />
              Xuất Excel
            </button>
          </div>
        </div>

        {/* Lỗi */}
        {error && (
          <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && !report && (
          <div className="grid gap-4 md:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
            ))}
          </div>
        )}

        {report && (
          <>
            {/* 4 thẻ KPI tổng quan */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Tổng phiếu khảo sát
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-[#881337]">
                    <ClipboardList size={18} />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-bold text-slate-900">{report.totalForms}</p>
                <p className="mt-1 text-xs text-slate-500">Phiếu đang lưu trong hệ thống</p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Phiếu đang mở
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <CheckCircle2 size={18} />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-bold text-emerald-700">{report.activeForms}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {report.totalForms - report.activeForms} phiếu đang tạm tắt
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Tổng lượt phản hồi
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                    <MessageSquareText size={18} />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-bold text-blue-700">{report.totalResponses}</p>
                <p className="mt-1 text-xs text-slate-500">Lượt sinh viên/giảng viên đã gửi</p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Tổng số câu hỏi
                  </span>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <HelpCircle size={18} />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-bold text-slate-900">{report.totalQuestions}</p>
                <p className="mt-1 text-xs text-slate-500">Câu hỏi đánh giá trên tất cả phiếu</p>
              </div>
            </div>

            {/* Thanh tìm kiếm & bộ lọc */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm theo mã phiếu hoặc tên khảo sát..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-3 text-sm outline-none focus:border-[#881337] focus:bg-white transition"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#881337] focus:bg-white"
                >
                  <option value="all">Tất cả năm học</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      Năm {y}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-[#881337] focus:bg-white"
                >
                  <option value="all">Mọi trạng thái</option>
                  <option value="active">Đang bật</option>
                  <option value="inactive">Đã tắt</option>
                </select>
              </div>
            </div>

            {/* Biểu đồ so sánh lượt phản hồi & câu hỏi */}
            {chartData.length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Biểu đồ tương quan Câu hỏi & Lượt phản hồi theo phiếu
                    </h2>
                    <p className="text-xs text-slate-500">
                      Hiển thị tối đa 10 phiếu khảo sát theo bộ lọc hiện tại.
                    </p>
                  </div>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#475569" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#475569" }} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid #e2e8f0",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="phanHoi" name="Lượt phản hồi" fill="#881337" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="cauHoi" name="Số câu hỏi" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Bố cục 2 phần: Danh sách phiếu + Chi tiết phân tích câu hỏi */}
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Bảng danh sách phiếu */}
              <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700 flex items-center gap-2">
                    <FileSpreadsheet size={16} className="text-[#881337]" />
                    Danh sách phiếu khảo sát ({filteredForms.length})
                  </h2>
                  <span className="text-xs text-slate-500">Bấm vào dòng để xem chi tiết câu hỏi</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Mã</th>
                        <th className="px-4 py-3">Tên phiếu khảo sát</th>
                        <th className="px-4 py-3 text-center">Năm</th>
                        <th className="px-4 py-3 text-center">Câu hỏi</th>
                        <th className="px-4 py-3 text-center">Phản hồi</th>
                        <th className="px-4 py-3 text-center">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredForms.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-400">
                            Không có phiếu khảo sát nào khớp với bộ lọc.
                          </td>
                        </tr>
                      ) : (
                        filteredForms.map((form) => {
                          const isSelected = selectedForm?.id === form.id;
                          return (
                            <tr
                              key={form.id}
                              onClick={() => setSelectedFormId(form.id)}
                              className={`cursor-pointer transition ${
                                isSelected ? "bg-rose-50/70" : "hover:bg-slate-50"
                              }`}
                            >
                              <td className="px-4 py-3 font-mono text-xs font-bold text-[#881337]">
                                {form.code}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-medium text-slate-900 line-clamp-2">{form.title}</p>
                                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                                  <Clock size={11} />
                                  {formatDateTime(form.lastSubmittedAt)}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-center text-xs font-medium text-slate-600">
                                {form.year}
                              </td>
                              <td className="px-4 py-3 text-center font-semibold text-slate-700">
                                {form.questionCount}
                              </td>
                              <td className="px-4 py-3 text-center">
                                <span className="inline-flex min-w-[2.2rem] justify-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700">
                                  {form.responseCount}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-center">
                                {form.enabled ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
                                    <CheckCircle2 size={12} />
                                    Đang bật
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500 border border-slate-200">
                                    <XCircle size={12} />
                                    Đã tắt
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Panel Chi tiết từng câu hỏi của phiếu đang chọn */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white shadow-sm flex flex-col overflow-hidden">
                <div className="border-b border-slate-100 bg-rose-50/40 px-5 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold uppercase tracking-wide text-[#881337] flex items-center gap-2">
                      <Sparkles size={15} />
                      Chi tiết câu hỏi & Phân bố đáp án
                    </h2>
                    {selectedForm && (
                      <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#881337] border border-rose-200">
                        {selectedForm.code}
                      </span>
                    )}
                  </div>
                  {selectedForm && (
                    <p className="mt-1 text-xs font-medium text-slate-700 line-clamp-2">
                      {selectedForm.title} ({selectedForm.responseCount} lượt phản hồi)
                    </p>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[600px]">
                  {selectedForm && selectedForm.respondents && selectedForm.respondents.length > 0 && (
                    <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-blue-900">
                        Người đã tham gia khảo sát ({selectedForm.respondents.length})
                      </p>
                      <div className="max-h-36 overflow-y-auto divide-y divide-blue-100/70">
                        {selectedForm.respondents.map((r) => (
                          <div key={r.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                            <span className="font-medium text-slate-800">
                              {r.fullName}
                              {r.studentCode ? ` (${r.studentCode})` : ""}
                            </span>
                            <span className="rounded bg-white px-2 py-0.5 font-semibold text-blue-800 border border-blue-200">
                              {r.className}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {!selectedForm ? (
                    <p className="py-10 text-center text-sm text-slate-400">
                      Chọn một phiếu khảo sát ở bảng bên trái để xem thống kê chi tiết.
                    </p>
                  ) : !selectedForm.questions || selectedForm.questions.length === 0 ? (
                    <p className="py-10 text-center text-sm text-slate-400">
                      Phiếu khảo sát này chưa có câu hỏi nào.
                    </p>
                  ) : (
                    selectedForm.questions.map((q, idx) => {
                      const typeInfo = QUESTION_TYPE_LABELS[q.type] || {
                        label: q.type,
                        badge: "bg-slate-100 text-slate-700 border-slate-200",
                      };
                      const entries = Object.entries(q.counts || {});

                      return (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 leading-snug">
                              <span className="mr-1.5 text-[#881337]">Câu {idx + 1}:</span>
                              {q.questionText}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className={`rounded-full border px-2.5 py-0.5 font-medium ${typeInfo.badge}`}>
                              {typeInfo.label}
                            </span>
                            <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-slate-600">
                              {q.responseCount} lượt trả lời
                            </span>
                            {q.average !== null && (
                              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-bold text-emerald-700">
                                Điểm TB: {q.average}
                              </span>
                            )}
                          </div>

                          {/* Thanh phân bố đáp án */}
                          {entries.length === 0 ? (
                            <p className="text-xs italic text-slate-400">
                              Chưa có dữ liệu trả lời cho câu hỏi này.
                            </p>
                          ) : (
                            <div className="space-y-2 pt-1">
                              {entries.map(([option, count]) => {
                                const percent =
                                  q.responseCount > 0
                                    ? Math.round((count / q.responseCount) * 100)
                                    : 0;
                                return (
                                  <div key={option} className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-medium text-slate-700 truncate max-w-[70%]">
                                        {option}
                                      </span>
                                      <span className="font-semibold text-slate-600">
                                        {count} ({percent}%)
                                      </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                                      <div
                                        className="h-full rounded-full bg-[#881337] transition-all"
                                        style={{ width: `${percent}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
