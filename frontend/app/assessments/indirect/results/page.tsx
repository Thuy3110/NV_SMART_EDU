"use client";

import { ChangeEvent, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Upload,
  Users,
} from "lucide-react";
import * as XLSX from "xlsx";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"
).replace(/\/$/, "");

const importHeaders = [
  "studentCode",
  "studentName",
  "majorCode",
  "cohortYear",
  "courseCode",
  "cloCode",
  "score",
];

interface MajorSummary {
  id: number;
  majorCode: string;
  majorName: string;
  subjectCount: number;
  plo: number;
  clo: number;
}

interface PloResult {
  ploId: number;
  code: string;
  description: string;
  scorePercent: number | null;
  achieved: boolean | null;
}

interface StudentResult {
  id: number;
  studentCode: string;
  fullName: string;
  totalPloScorePercent: number | null;
  totalPloAchieved: boolean | null;
  ploResults: PloResult[];
}

interface PloResultsData {
  major: { id: number; code: string; name: string };
  cohortYear: number;
  mappedPloCount: number;
  attainmentThresholdPercent: number;
  studentCount: number;
  evaluatedCount: number;
  achievedCount: number;
  attainmentRate: number | null;
  plos: Array<{ id: number; code: string; description: string }>;
  students: StudentResult[];
}

interface IndirectSurveyQuestion {
  id: number;
  questionText: string;
  type: string;
  ploCode: string | null;
  responseCount: number;
  averageLikert: number | null;
  convertedPercent: number | null;
  achieved: boolean | null;
}

interface IndirectSurveyForm {
  id: number;
  code: string;
  title: string;
  year: string;
  classes: string;
  isCdr: boolean;
  enabled: boolean;
  matchesMajor: boolean;
  responseCount: number;
  questionCount: number;
  averageLikert: number | null;
  convertedPercent: number | null;
  achieved: boolean | null;
  questions: IndirectSurveyQuestion[];
}

interface IndirectSurveyData {
  major: { id: number; code: string; name: string } | null;
  thresholdPercent: number;
  surveyCount: number;
  cdrSurveyCount: number;
  totalResponses: number;
  overallAverageLikert: number | null;
  overallPercent: number | null;
  achieved: boolean | null;
  forms: IndirectSurveyForm[];
}

function isMajorSummary(value: unknown): value is MajorSummary {
  if (!value || typeof value !== "object") return false;
  const major = value as Record<string, unknown>;
  return (
    typeof major.id === "number" &&
    typeof major.majorCode === "string" &&
    typeof major.majorName === "string"
  );
}

function authorizationHeader(): { Authorization: string } {
  const token = window.localStorage.getItem("accessToken");
  if (!token) throw new Error("Phiên đăng nhập không tồn tại. Vui lòng đăng nhập lại.");
  return { Authorization: `Bearer ${token}` };
}

function ResultsPageContent() {
  const searchParams = useSearchParams();
  const requestedMajorId = searchParams.get("majorId") ?? "";
  const requestedCohortYear = Number(searchParams.get("cohortYear"));
  const initialCohortYear = Number.isInteger(requestedCohortYear) &&
    requestedCohortYear >= 1900 && requestedCohortYear <= 2200
    ? requestedCohortYear
    : new Date().getFullYear();
  const [majors, setMajors] = useState<MajorSummary[]>([]);
  const [selectedMajorId, setSelectedMajorId] = useState(requestedMajorId);
  // Giữ giá trị dạng chuỗi để ô nhập có thể rỗng khi người dùng xóa.
  // Khi nhập lại, Number(value) loại bỏ số 0 cũ ở đầu (ví dụ 05 -> 5).
  const [cohortYear, setCohortYear] = useState(String(initialCohortYear));
  const [results, setResults] = useState<PloResultsData | null>(null);
  const [surveyResults, setSurveyResults] = useState<IndirectSurveyData | null>(null);
  const [loadingSurveys, setLoadingSurveys] = useState(false);
  const [activeTab, setActiveTab] = useState<"survey" | "clo">("survey");
  const [loadingMajors, setLoadingMajors] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMajors() {
      setLoadingMajors(true);
      setError("");
      try {
        const response = await fetch(`${API_BASE}/majors`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Không tải được danh sách ngành (HTTP ${response.status}).`);
        }

        const data: unknown = await response.json();
        if (!Array.isArray(data) || !data.every(isMajorSummary)) {
          throw new Error("API /majors không trả về danh sách ngành hợp lệ.");
        }
        setMajors(data);
        setSelectedMajorId((current) =>
          current && data.some((major) => String(major.id) === current)
            ? current
            : data[0] ? String(data[0].id) : "",
        );
      } catch (cause) {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Không thể tải danh sách ngành.");
      } finally {
        if (!controller.signal.aborted) setLoadingMajors(false);
      }
    }

    void loadMajors();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchResults() {
      if (!selectedMajorId || !cohortYear) {
        setResults(null);
        return;
      }
      setLoadingResults(true);
      setError("");
      try {
        const params = new URLSearchParams({
          majorId: selectedMajorId,
          cohortYear: String(cohortYear),
        });
        const response = await fetch(`${API_BASE}/assessments/plo-results?${params}`, {
          cache: "no-store",
          signal: controller.signal,
          headers: authorizationHeader(),
        });
        if (!response.ok) {
          const detail = await response.text();
          throw new Error(`Không tải được kết quả đánh giá (HTTP ${response.status}). ${detail}`);
        }
        setResults(await response.json() as PloResultsData);
      } catch (cause) {
        if (cause instanceof Error && cause.name === "AbortError") return;
        setResults(null);
        setError(cause instanceof Error ? cause.message : "Không thể tải kết quả đánh giá.");
      } finally {
        if (!controller.signal.aborted) setLoadingResults(false);
      }
    }

    void fetchResults();
    return () => controller.abort();
  }, [cohortYear, selectedMajorId]);

  useEffect(() => {
    if (!selectedMajorId) return;
    const controller = new AbortController();

    async function fetchSurveyResults() {
      setLoadingSurveys(true);
      try {
        const response = await fetch(
          `${API_BASE}/assessments/indirect-survey-results?majorId=${selectedMajorId}`,
          {
            cache: "no-store",
            signal: controller.signal,
            headers: authorizationHeader(),
          },
        );
        if (response.ok) {
          setSurveyResults((await response.json()) as IndirectSurveyData);
        }
      } catch {
        // Bỏ qua nếu abort
      } finally {
        if (!controller.signal.aborted) setLoadingSurveys(false);
      }
    }

    void fetchSurveyResults();
    return () => controller.abort();
  }, [selectedMajorId]);

  const loadResults = useCallback(async () => {
    if (!selectedMajorId) return;
    setLoadingResults(true);
    setError("");
    try {
      const params = new URLSearchParams({
        majorId: selectedMajorId,
        cohortYear: String(cohortYear),
      });
      const response = await fetch(`${API_BASE}/assessments/plo-results?${params}`, {
        cache: "no-store",
        headers: authorizationHeader(),
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`Không tải được kết quả đánh giá (HTTP ${response.status}). ${detail}`);
      }
      setResults(await response.json() as PloResultsData);
    } catch (cause) {
      setResults(null);
      setError(cause instanceof Error ? cause.message : "Không thể tải kết quả đánh giá.");
    } finally {
      setLoadingResults(false);
    }
  }, [cohortYear, selectedMajorId]);

  async function downloadTemplate() {
    setError("");
    setMessage("");

    const parsedYear = Number(cohortYear);
    if (!selectedMajorId || !Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2200) {
      const worksheet = XLSX.utils.aoa_to_sheet([importHeaders]);
      worksheet["!cols"] = importHeaders.map((header) => ({ wch: Math.max(header.length + 3, 16) }));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Diem CLO");
      XLSX.writeFile(workbook, "Mau-nhap-diem-CLO.xlsx");
      return;
    }

    try {
      const params = new URLSearchParams({
        majorId: selectedMajorId,
        cohortYear: String(parsedYear),
      });
      const response = await fetch(`${API_BASE}/assessments/clo-template?${params}`, {
        cache: "no-store",
        headers: authorizationHeader(),
      });
      if (!response.ok) {
        throw new Error(`Không tải được mẫu theo ngành (HTTP ${response.status}).`);
      }

      const data = (await response.json()) as {
        majorCode: string;
        cohortYear: number;
        studentCount: number;
        courseCloCount: number;
        rows: Array<{
          studentCode: string;
          studentName: string;
          majorCode: string;
          cohortYear: number;
          courseCode: string;
          cloCode: string;
          score: number | "";
        }>;
      };

      const sheetData: Array<Array<string | number>> = [
        importHeaders,
        ...data.rows.map((r) => [
          r.studentCode,
          r.studentName,
          r.majorCode,
          r.cohortYear,
          r.courseCode,
          r.cloCode,
          r.score,
        ]),
      ];

      const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
      worksheet["!cols"] = [
        { wch: 15 },
        { wch: 24 },
        { wch: 12 },
        { wch: 12 },
        { wch: 14 },
        { wch: 16 },
        { wch: 10 },
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Diem CLO");
      XLSX.writeFile(workbook, `Mau-nhap-diem-CLO-${data.majorCode}-K${data.cohortYear}.xlsx`);

      if (data.rows.length > 0) {
        setMessage(
          `Đã tải mẫu Excel ngành ${data.majorCode} khóa ${data.cohortYear} (${data.studentCount} sinh viên, ${data.courseCloCount} CLO, ${data.rows.length} dòng). Bạn chỉ cần nhập cột score (dòng nào không nhập có thể xóa hoặc để trống).`
        );
      } else {
        setMessage(`Đã tải mẫu Excel ngành ${data.majorCode} khóa ${data.cohortYear} (chưa có sinh viên hoặc môn học gắn CLO).`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể tải mẫu Excel theo ngành.");
    }
  }

  async function importScores(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setError("");
    setMessage("");
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!firstSheet) throw new Error("File Excel không có trang tính.");

      const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: "" });
      const nonEmptyRecords = records.filter((record) =>
        Object.values(record).some((value) => String(value).trim() !== ""),
      );
      const rows = nonEmptyRecords
        .map((record, index) => {
          const normalized = new Map(
            Object.entries(record).map(([key, value]) => [key.trim().toLowerCase(), value]),
          );
          const value = (header: string) => normalized.get(header.toLowerCase());
          const rawScore = String(value("score") ?? "").trim();
          // Bỏ qua những dòng người dùng để trống cột score (chưa chấm điểm)
          if (!rawScore) return null;

          const row = {
            studentCode: String(value("studentCode") ?? "").trim(),
            studentName: String(value("studentName") ?? "").trim(),
            majorCode: String(value("majorCode") ?? "").trim(),
            cohortYear: Number(value("cohortYear")),
            courseCode: String(value("courseCode") ?? "").trim(),
            cloCode: String(value("cloCode") ?? "").trim(),
            score: Number(rawScore),
          };
          if (
            !row.studentCode || !row.studentName || !row.majorCode ||
            !row.courseCode || !row.cloCode ||
            !Number.isInteger(row.cohortYear) || !Number.isFinite(row.score)
          ) {
            throw new Error(`Dòng ${index + 2}: thiếu cột bắt buộc hoặc dữ liệu không hợp lệ.`);
          }
          return row;
        })
        .filter((row): row is NonNullable<typeof row> => row !== null);

      if (rows.length === 0) throw new Error("File không có dòng điểm CLO.");
      if (!selectedMajor) throw new Error("Hãy chọn ngành trước khi nhập điểm.");
      if (rows.some((row) => row.majorCode.toUpperCase() !== selectedMajor.majorCode.toUpperCase())) {
        throw new Error(`Mã ngành trong file phải là ${selectedMajor.majorCode} đã chọn trên màn hình.`);
      }
      if (rows.some((row) => row.cohortYear !== Number(cohortYear))) {
        throw new Error(`Năm khóa trong file phải khớp với khóa ${cohortYear} đã chọn trên màn hình.`);
      }
      const response = await fetch(`${API_BASE}/assessments/import-clo-scores`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authorizationHeader(),
        },
        body: JSON.stringify({ rows }),
      });
      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`Không nhập được điểm CLO (HTTP ${response.status}). ${detail}`);
      }

      const imported = await response.json() as { importedRows: number; studentCount: number };
      setMessage(`Đã nhập/cập nhật ${imported.importedRows} dòng điểm cho ${imported.studentCount} sinh viên.`);
      await loadResults();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể nhập file Excel.");
    } finally {
      setImporting(false);
      event.target.value = "";
    }
  }

  function exportResults() {
    if (!results || results.students.length === 0) return;

    const studentRows = results.students.map((student) => {
      const row: Record<string, string | number> = {
        "Mã sinh viên": student.studentCode,
        "Tên sinh viên": student.fullName,
        "Tổng PLO (%)": student.totalPloScorePercent ?? "Chưa có dữ liệu",
        "Tổng PLO - Kết quả": student.totalPloAchieved === null
          ? "Chưa có dữ liệu"
          : student.totalPloAchieved ? "Đạt" : "Chưa đạt",
      };
      for (const plo of results.plos) {
        const result = student.ploResults.find((item) => item.ploId === plo.id);
        row[`${plo.code} (%)`] = result?.scorePercent ?? "Chưa có dữ liệu";
        row[`${plo.code} - Kết quả`] = result?.achieved === null || result?.achieved === undefined
          ? "Chưa có dữ liệu"
          : result.achieved ? "Đạt" : "Chưa đạt";
      }
      return row;
    });
    const summary = [
      { Thông_tin: "Ngành", Giá_trị: `${results.major.code} - ${results.major.name}` },
      { Thông_tin: "Khóa", Giá_trị: results.cohortYear },
      { Thông_tin: "Ngưỡng đạt PLO (%)", Giá_trị: results.attainmentThresholdPercent },
      { Thông_tin: "Tỷ lệ đạt", Giá_trị: results.attainmentRate ?? "Chưa có dữ liệu" },
      { Thông_tin: "Số sinh viên", Giá_trị: results.studentCount },
      { Thông_tin: "Lượt đánh giá PLO", Giá_trị: results.evaluatedCount },
      { Thông_tin: "Lượt đạt PLO", Giá_trị: results.achievedCount },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(studentRows), "Ket qua sinh vien");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summary), "Tong hop");
    XLSX.writeFile(workbook, `Ket-qua-PLO-${results.major.code}-K${results.cohortYear}.xlsx`);
  }

  const selectedMajor = majors.find((major) => String(major.id) === selectedMajorId);

  return (
    <main className="min-h-screen bg-[#f4f8fc] px-4 py-6 font-sans text-slate-800 sm:px-8">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">
              Đo lường - Đánh giá chuẩn đầu ra
            </p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Kết quả đánh giá sinh viên theo ngành
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Tính mức đạt từng PLO từ điểm CLO của sinh viên và trọng số ma trận CLO–PLO.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
              <button
              type="button"
              onClick={() => void downloadTemplate()}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <FileSpreadsheet size={16} />
              Tải mẫu Excel
            </button>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={importing}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 text-sm font-semibold text-blue-700 shadow-sm hover:bg-blue-50 disabled:opacity-60"
            >
              {importing ? <RefreshCw size={16} className="animate-spin" /> : <Upload size={16} />}
              {importing ? "Đang nhập..." : "Nhập điểm CLO"}
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(event) => void importScores(event)}
            />
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <Printer size={16} />
              In trang
            </button>
            <button
              type="button"
              onClick={exportResults}
              disabled={!results || results.students.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download size={16} />
              Xuất báo cáo
            </button>
          </div>
        </header>

        {error && (
          <div role="alert" className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} />
            {error}
          </div>
        )}
        {message && (
          <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            {message}
          </div>
        )}

        {/* Thanh chuyển chế độ theo đúng chuẩn OBE */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("survey")}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === "survey"
                  ? "bg-blue-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              1. Đánh giá gián tiếp từ Khảo sát (Chuẩn OBE: Likert 1–5 → %)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("clo")}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                activeTab === "clo"
                  ? "bg-blue-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              2. Nhập & Xem điểm CLO sinh viên theo ngành
            </button>
          </div>
          <span className="px-3 text-xs text-slate-500">
            {activeTab === "survey"
              ? "Đo lường từ phiếu khảo sát (SV, cựu SV, doanh nghiệp)"
              : "Đo lường từ bảng điểm CLO của sinh viên"}
          </span>
        </div>

        {/* TAB 1: ĐÁNH GIÁ GIÁN TIẾP TỪ PHIẾU KHẢO SÁT (ĐÚNG LÝ THUYẾT OBE) */}
        {activeTab === "survey" && (
          <div className="space-y-5">
            <section className="grid gap-4 lg:grid-cols-[1fr_1fr_1fr_1.5fr]">
              <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-sm text-slate-500">
                  <span>Phiếu khảo sát CĐR</span>
                  <FileSpreadsheet size={18} className="text-blue-700" />
                </div>
                <p className="mt-3 text-3xl font-bold">
                  {loadingSurveys ? "…" : surveyResults?.surveyCount ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {surveyResults ? `${surveyResults.cdrSurveyCount} phiếu gắn chuẩn đầu ra` : "Đang tải"}
                </p>
              </article>

              <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-sm text-slate-500">
                  <span>Tổng lượt phản hồi</span>
                  <Users size={18} className="text-blue-700" />
                </div>
                <p className="mt-3 text-3xl font-bold">
                  {loadingSurveys ? "…" : surveyResults?.totalResponses ?? 0}
                </p>
                <p className="mt-1 text-xs text-slate-400">Lượt khảo sát đã ghi nhận</p>
              </article>

              <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-sm text-slate-500">
                  <span>Mức đạt quy đổi (%)</span>
                  <BarChart3 size={18} className="text-emerald-700" />
                </div>
                <p className="mt-3 text-3xl font-bold text-emerald-700">
                  {loadingSurveys
                    ? "…"
                    : surveyResults?.overallPercent === null || !surveyResults
                      ? "—"
                      : `${surveyResults.overallPercent}%`}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {surveyResults?.overallAverageLikert != null
                    ? `TB Likert: ${surveyResults.overallAverageLikert}/5.0 (Ngưỡng: ${surveyResults.thresholdPercent}%)`
                    : `Ngưỡng đạt: ${surveyResults?.thresholdPercent ?? 75}%`}
                </p>
              </article>

              <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                <label htmlFor="major-select-survey" className="mb-2 block text-sm font-semibold text-slate-700">
                  Lọc theo Ngành đào tạo
                </label>
                <select
                  id="major-select-survey"
                  value={selectedMajorId}
                  onChange={(event) => setSelectedMajorId(event.target.value)}
                  disabled={loadingMajors || majors.length === 0}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-blue-400 focus:bg-white"
                >
                  {majors.map((major) => (
                    <option key={major.id} value={String(major.id)}>
                      {major.majorCode} - {major.majorName}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-slate-400">
                  Công thức quy đổi: (Điểm TB Likert / 5) × 100%
                </p>
              </article>
            </section>

            {!loadingSurveys && (!surveyResults || surveyResults.forms.length === 0) ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
                Chưa có phiếu khảo sát nào gắn với ngành này. Bạn có thể tạo phiếu khảo sát tại mục <strong>Khảo sát</strong> và bật cờ <strong>Chuẩn đầu ra (isCdr)</strong>.
              </div>
            ) : (
              <div className="space-y-4">
                {(surveyResults?.forms || []).map((form) => (
                  <section
                    key={form.id}
                    className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-blue-100 px-2 py-0.5 font-mono text-xs font-bold text-blue-800">
                            {form.code}
                          </span>
                          <h2 className="text-base font-bold text-slate-900">{form.title}</h2>
                          {form.isCdr && (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              Khảo sát CĐR
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Năm: {form.year} · Đối tượng/Lớp: {form.classes || "Tất cả"} · {form.responseCount} lượt phản hồi
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-xs text-slate-500">Quy đổi đạt</p>
                          <p className="text-lg font-bold text-slate-900">
                            {form.convertedPercent !== null ? `${form.convertedPercent}%` : "Chưa có dữ liệu"}
                          </p>
                        </div>
                        {form.achieved === true && (
                          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                            Đạt (≥ {surveyResults?.thresholdPercent}%)
                          </span>
                        )}
                        {form.achieved === false && (
                          <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
                            Chưa đạt
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {form.questions.map((q, qIdx) => (
                        <div key={q.id} className="flex flex-col gap-2 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="space-y-1">
                            <p className="text-sm font-medium text-slate-800">
                              <span className="mr-1.5 font-semibold text-blue-700">Câu {qIdx + 1}:</span>
                              {q.questionText}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              {q.ploCode && (
                                <span className="rounded bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                                  Gắn {q.ploCode}
                                </span>
                              )}
                              <span>{q.responseCount} lượt trả lời</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 shrink-0">
                            {q.averageLikert !== null && q.convertedPercent !== null ? (
                              <>
                                <div className="w-32">
                                  <div className="mb-1 flex justify-between text-xs font-semibold">
                                    <span>{q.averageLikert}/5.0</span>
                                    <span className="text-blue-700">{q.convertedPercent}%</span>
                                  </div>
                                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                                    <div
                                      className={`h-full rounded-full ${q.achieved ? "bg-emerald-600" : "bg-amber-500"}`}
                                      style={{ width: `${Math.min(100, q.convertedPercent)}%` }}
                                    />
                                  </div>
                                </div>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                    q.achieved
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-red-100 text-red-800"
                                  }`}
                                >
                                  {q.achieved ? "Đạt" : "Chưa đạt"}
                                </span>
                              </>
                            ) : (
                              <span className="text-xs italic text-slate-400">
                                {q.type === "text" ? "Câu hỏi góp ý mở" : "Chưa có dữ liệu thang 1–5"}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: NHẬP & XEM ĐIỂM CLO SINH VIÊN */}
        {activeTab === "clo" && (
          <>
        <section className="mb-5 grid gap-4 lg:grid-cols-[1fr_1fr_1.8fr]">
          <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>Sinh viên có dữ liệu</span>
              <Users size={18} className="text-blue-700" />
            </div>
            <p className="mt-3 text-3xl font-bold">{loadingResults ? "…" : results?.studentCount ?? 0}</p>
            <p className="mt-1 text-xs text-slate-400">Đã nhập điểm CLO trong khóa được chọn</p>
          </article>

          <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>Tỷ lệ đạt PLO</span>
              <BarChart3 size={18} className="text-blue-700" />
            </div>
            <p className="mt-3 text-3xl font-bold">
              {loadingResults ? "…" : results?.attainmentRate === null || !results ? "—" : `${results.attainmentRate}%`}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {results ? `${results.achievedCount}/${results.evaluatedCount} lượt đánh giá đạt` : "Chưa có kết quả"}
            </p>
          </article>

          <article className="grid gap-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:grid-cols-2">
            <div>
              <label htmlFor="major-select" className="mb-2 block text-sm font-semibold text-slate-700">
                Ngành đào tạo
              </label>
              <select
                id="major-select"
                value={selectedMajorId}
                onChange={(event) => setSelectedMajorId(event.target.value)}
                disabled={loadingMajors || majors.length === 0}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-blue-400 focus:bg-white"
              >
                {loadingMajors && <option value="">Đang tải danh sách ngành...</option>}
                {!loadingMajors && majors.length === 0 && <option value="">Chưa có ngành</option>}
                {majors.map((major) => (
                  <option key={major.id} value={String(major.id)}>
                    {major.majorCode} - {major.majorName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cohort-year" className="mb-2 block text-sm font-semibold text-slate-700">
                Khóa nhập học
              </label>
              <input
                id="cohort-year"
                type="number"
                min={1900}
                max={2200}
                value={cohortYear}
                onChange={(event) => {
                  const value = event.target.value;
                  setCohortYear(value === "" ? "" : String(Number(value)));
                }}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-blue-400 focus:bg-white"
              />
              <p className="mt-2 text-xs text-slate-500">
                PLO: {loadingResults ? "…" : results?.plos.length ?? selectedMajor?.plo ?? 0}
                {" · "}Ngưỡng đạt: {results?.attainmentThresholdPercent ?? 75}%
              </p>
            </div>
          </article>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-bold">Chi tiết kết quả PLO</h2>
              <p className="mt-1 text-xs text-slate-500">
                {selectedMajor
                  ? `${selectedMajor.majorCode} - ${selectedMajor.majorName} · Khóa ${cohortYear}`
                  : "Chọn ngành để xem kết quả"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadResults()}
              disabled={loadingResults}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={14} className={loadingResults ? "animate-spin" : ""} />
              Làm mới
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4">Mã sinh viên</th>
                  <th className="px-5 py-4">Tên sinh viên</th>
                  {(results?.plos ?? []).map((plo) => (
                    <th key={plo.id} className="min-w-24 px-3 py-4 text-center" title={plo.description}>
                      {plo.code}
                    </th>
                  ))}
                  <th className="px-5 py-4 text-center">Tổng PLO</th>
                  <th className="px-5 py-4 text-center">Kết quả</th>
                </tr>
              </thead>
              <tbody>
                {loadingResults ? (
                  <tr><td colSpan={Math.max(4, (results?.plos.length ?? 0) + 4)} className="px-6 py-14 text-center text-sm text-slate-500">Đang tải kết quả đánh giá...</td></tr>
                ) : !results || results.students.length === 0 ? (
                  <tr>
                    <td colSpan={Math.max(4, (results?.plos.length ?? 0) + 4)} className="px-6 py-14 text-center">
                      <p className="font-semibold text-slate-800">Chưa có điểm CLO cho ngành/khóa này</p>
                      <p className="mt-2 text-sm text-slate-500">
                        Tải mẫu Excel, nhập mỗi dòng một điểm CLO của sinh viên rồi bấm “Nhập điểm CLO”.
                      </p>
                    </td>
                  </tr>
                ) : (
                  results.students.map((student) => {
                    return (
                      <tr key={student.id} className="border-t border-slate-100 text-sm">
                        <td className="px-5 py-4 font-semibold text-blue-700">{student.studentCode}</td>
                        <td className="px-5 py-4">{student.fullName}</td>
                        {results.plos.map((plo) => {
                          const item = student.ploResults.find((result) => result.ploId === plo.id);
                          return (
                            <td key={plo.id} className="px-3 py-4 text-center">
                              {item?.scorePercent === null || item?.scorePercent === undefined ? (
                                <span className="text-slate-300">—</span>
                              ) : (
                                <span className={item.achieved ? "font-semibold text-emerald-700" : "font-semibold text-red-700"}>
                                  {item.scorePercent}%
                                </span>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-5 py-4 text-center">
                          {student.totalPloScorePercent === null ? (
                            <span className="text-slate-300">—</span>
                          ) : (
                            <span className={student.totalPloAchieved ? "font-semibold text-emerald-700" : "font-semibold text-red-700"}>
                              {student.totalPloScorePercent}%
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-center">
                          {student.totalPloAchieved === true ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800"><CheckCircle2 size={13} /> Đạt</span>
                          ) : student.totalPloAchieved === false ? (
                            <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">Chưa đạt</span>
                          ) : (
                            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Thiếu dữ liệu</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {results && results.students.length > 0 && results.evaluatedCount === 0 && (
          <div role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {results.mappedPloCount === 0
              ? "Chưa thể tính kết quả PLO: hiện không có liên kết CLO–PLO trong ma trận cho ngành này. Hãy cấu hình ma trận trước khi xem kết quả."
              : "Chưa thể tính kết quả PLO: chưa có điểm CLO nào khớp với các CLO đã liên kết trong ma trận cho ngành này."}
          </div>
        )}

        <aside className="mt-5 flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-sm text-blue-900">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-blue-700" />
          <p>
            Điểm CLO nhập theo thang 0–10. Điểm PLO được tính bằng trung bình có trọng số mức đóng góp trong ma trận CLO–PLO; kết quả đạt khi bằng hoặc cao hơn ngưỡng PLO cấu hình ({results?.attainmentThresholdPercent ?? 75}%). Mỗi lần nhập cùng sinh viên, học phần và CLO sẽ cập nhật điểm đã có.
          </p>
        </aside>
          </>
        )}
      </div>
    </main>
  );
}

export default function IndirectAssessmentResultsPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#f4f8fc] p-8 text-slate-500">Đang mở kết quả đánh giá...</main>}>
      <ResultsPageContent />
    </Suspense>
  );
}
