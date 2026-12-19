"use client";

import { FormEvent, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Send,
  UserCheck,
} from "lucide-react";

export interface PublicQuestion {
  id: number;
  questionText: string;
  type: "single" | "multiple" | "text" | "rating" | string;
  required: boolean;
  options: string[];
  groupNo: number;
  groupTitle: string;
  sortOrder: number;
}

export interface PublicSurvey {
  id: number;
  code: string;
  title: string;
  description: string;
  year: string;
  classes: string;
  isCdr: boolean;
  enabled: boolean;
  questions: PublicQuestion[];
}

interface Props {
  slug: string;
  initialSurvey: PublicSurvey | null;
  initialError?: string;
}

export default function SurveyFormClient({ slug, initialSurvey, initialError = "" }: Props) {
  const [survey] = useState<PublicSurvey | null>(initialSurvey);
  const [error, setError] = useState(initialError);
  const [fullName, setFullName] = useState("");
  const [className, setClassName] = useState("");
  const [studentCode, setStudentCode] = useState("");
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  function handleSingleChange(qId: number, value: string) {
    setAnswers((prev) => ({ ...prev, [String(qId)]: value }));
  }

  function handleMultipleToggle(qId: number, value: string) {
    setAnswers((prev) => {
      const current = Array.isArray(prev[String(qId)]) ? (prev[String(qId)] as string[]) : [];
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      return { ...prev, [String(qId)]: next };
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!survey || submitting) return;

    if (!fullName.trim()) {
      setError("Vui lòng nhập Họ và tên của bạn trước khi gửi khảo sát.");
      return;
    }
    if (!className.trim()) {
      setError("Vui lòng nhập Lớp hoặc Đơn vị của bạn trước khi gửi khảo sát.");
      return;
    }

    for (const q of survey.questions) {
      if (!q.required) continue;
      const val = answers[String(q.id)];
      const empty =
        val === undefined ||
        (typeof val === "string" && val.trim() === "") ||
        (Array.isArray(val) && val.length === 0);
      if (empty) {
        setError(`Vui lòng trả lời câu hỏi bắt buộc: "${q.questionText}"`);
        return;
      }
    }

    setSubmitting(true);
    setError("");
    try {
      const payloadAnswers = {
        ...answers,
        _respondent: {
          fullName: fullName.trim(),
          className: className.trim(),
          studentCode: studentCode.trim(),
        },
      };
      const res = await fetch(`/api/surveys/take/${encodeURIComponent(slug)}/responses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: payloadAnswers }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        throw new Error(detail.message || "Không thể gửi phản hồi khảo sát.");
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi gửi phản hồi.");
    } finally {
      setSubmitting(false);
    }
  }

  if (error && !survey) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm space-y-4">
          <AlertCircle size={36} className="mx-auto text-red-500" />
          <h1 className="text-lg font-bold text-slate-900">Không mở được phiếu khảo sát</h1>
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      </main>
    );
  }

  if (!survey) return null;

  return (
    <main className="min-h-screen bg-[#f4f8fc] px-4 py-8 font-sans text-slate-800">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-md bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-800 border border-blue-200">
              {survey.code}
            </span>
          </div>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">{survey.title}</h1>
          {survey.description && (
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">{survey.description}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
            <span>Năm học: <strong>{survey.year || "—"}</strong></span>
            {survey.classes && <span>Đối tượng: <strong>{survey.classes}</strong></span>}
            {survey.isCdr && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 border border-emerald-200">
                Khảo sát Chuẩn đầu ra (OBE)
              </span>
            )}
          </div>
        </header>

        {!survey.enabled ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-800">
            Phiếu khảo sát này hiện đang tạm đóng.
          </div>
        ) : submitted ? (
          <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm space-y-4">
            <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
            <h2 className="text-xl font-bold text-slate-900">Gửi khảo sát thành công!</h2>
            <p className="text-sm text-slate-600">
              Cảm ơn <strong>{fullName}</strong> ({className}) đã hoàn thành phiếu khảo sát. Phản hồi của bạn đã được ghi nhận vào hệ thống.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setFullName("");
                  setClassName("");
                  setStudentCode("");
                  setAnswers({});
                  setSubmitted(false);
                }}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Gửi thêm phản hồi khác
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <AlertCircle size={18} className="shrink-0" />
                {error}
              </div>
            )}

            {/* Thông tin người tham gia khảo sát */}
            <section className="rounded-2xl border border-blue-200/80 bg-white p-5 shadow-sm space-y-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <UserCheck size={17} className="text-blue-700" />
                Thông tin người tham gia khảo sát
              </h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Họ và tên <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ví dụ: Nguyễn Văn A"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Lớp / Đơn vị <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    placeholder="Ví dụ: 22KTPM"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Mã sinh viên (nếu có)
                  </label>
                  <input
                    type="text"
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    placeholder="Ví dụ: 2251220001"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </section>

            {survey.questions.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Phiếu khảo sát này chưa có câu hỏi nào. Hãy thêm câu hỏi tại trang Quản lý khảo sát.
              </div>
            ) : (
              survey.questions.map((q, idx) => (
                <section
                  key={q.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm space-y-3"
                >
                  <p className="text-sm font-semibold text-slate-900">
                    <span className="mr-1.5 text-blue-700">Câu {idx + 1}:</span>
                    {q.questionText}
                    {q.required && <span className="ml-1 text-red-500">*</span>}
                  </p>

                  {q.type === "text" ? (
                    <textarea
                      rows={3}
                      value={typeof answers[String(q.id)] === "string" ? (answers[String(q.id)] as string) : ""}
                      onChange={(e) => handleSingleChange(q.id, e.target.value)}
                      placeholder="Nhập ý kiến đóng góp của bạn..."
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500"
                    />
                  ) : q.type === "multiple" ? (
                    <div className="space-y-2">
                      {q.options.map((opt) => {
                        const selected =
                          Array.isArray(answers[String(q.id)]) &&
                          (answers[String(q.id)] as string[]).includes(opt);
                        return (
                          <label
                            key={opt}
                            className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                              selected
                                ? "border-blue-500 bg-blue-50/70 font-medium text-blue-900"
                                : "border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => handleMultipleToggle(q.id, opt)}
                              className="h-4 w-4 accent-blue-700"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-5">
                      {(q.options.length > 0 ? q.options : ["1", "2", "3", "4", "5"]).map((opt) => {
                        const selected = answers[String(q.id)] === opt;
                        return (
                          <label
                            key={opt}
                            className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs sm:text-sm transition ${
                              selected
                                ? "border-blue-600 bg-blue-50 font-semibold text-blue-900 shadow-sm"
                                : "border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="radio"
                              name={`q-${q.id}`}
                              checked={selected}
                              onChange={() => handleSingleChange(q.id, opt)}
                              className="h-4 w-4 accent-blue-700"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </section>
              ))
            )}

            {survey.questions.length > 0 && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60 transition"
                >
                  {submitting ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Send size={16} />
                  )}
                  {submitting ? "Đang gửi..." : "Gửi khảo sát"}
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
