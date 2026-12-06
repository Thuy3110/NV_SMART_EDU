"use client";

import { useEffect, useRef, useState, KeyboardEvent, ClipboardEvent } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  FileUp,
  GraduationCap,
  Plus,
  RefreshCw,
  Search,
  Table as TableIcon,
  Trash2,
  Upload,
  Users,
  X,
  Edit3
} from "lucide-react";
import * as XLSX from "xlsx";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/$/, "");
const headers = ["MaSV", "MaMH", "MaCLO", "Diem", "GhiChu"];

type Major = { id: number; code?: string; majorCode?: string; name?: string; majorName?: string };
type Course = { id: number; code: string; name: string };
type Cohort = { id: number; year: number };
type Clo = { id: number; code: string; description?: string };
type Row = {
  id?: string;
  studentCode: string;
  courseCode: string;
  cloCode: string;
  score: number | string;
  rowNumber: number;
  status: "valid" | "invalid";
  message?: string;
};

function auth(): HeadersInit {
  const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
  return token ? { Authorization: "Bearer " + token } : {};
}

function norm(value: unknown) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeCourseCode(value: string) {
  const compact = value.trim().toUpperCase().replace(/O/g, "0").replace(/[^A-Z0-9]/g, "");
  const match = compact.match(/^([A-Z]+)(\d+)$/);
  return match ? match[1] + Number(match[2]) : compact;
}

function valueOf(record: Record<string, unknown>, names: string[]) {
  const map = new Map(Object.entries(record).map(([key, value]) => [norm(key), value]));
  for (const name of names) {
    const value = map.get(norm(name));
    if (value !== undefined && String(value).trim() !== "") return String(value).trim();
  }
  return "";
}

export default function ImportPage() {
  const input = useRef<HTMLInputElement>(null);
  const [majors, setMajors] = useState<Major[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [clos, setClos] = useState<Clo[]>([]);
  const [majorId, setMajorId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [cloCode, setCloCode] = useState("");

  // Phương thức nhập liệu: "excel" | "paste" | "grid"
  const [inputMode, setInputMode] = useState<"excel" | "paste" | "grid">("excel");

  // State cho File Excel truyền thống
  const [file, setFile] = useState<File | null>(null);

  // State cho Smart Paste
  const [pasteContent, setPasteContent] = useState("");

  // State cho Smart Web-Grid (các dòng nhập trực tiếp)
  const [gridRows, setGridRows] = useState<
    Array<{ id: string; studentCode: string; courseCode: string; cloCode: string; score: string }>
  >([
    { id: "1", studentCode: "", courseCode: "", cloCode: "", score: "" },
    { id: "2", studentCode: "", courseCode: "", cloCode: "", score: "" },
    { id: "3", studentCode: "", courseCode: "", cloCode: "", score: "" },
    { id: "4", studentCode: "", courseCode: "", cloCode: "", score: "" },
    { id: "5", studentCode: "", courseCode: "", cloCode: "", score: "" },
  ]);

  // Bảng Preview kết quả chung cho cả 3 cách
  const [preview, setPreview] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const course = courses.find((item) => String(item.id) === courseId);
  const valid = preview.filter((item) => item.status === "valid").length;
  const invalid = preview.length - valid;

  // Tự động điền mã môn và CLO vào các dòng Grid mới khi chọn học phần
  useEffect(() => {
    if (course && inputMode === "grid") {
      setGridRows((prev) =>
        prev.map((r) => ({
          ...r,
          courseCode: r.courseCode || course.code,
          cloCode: r.cloCode || (clos[0]?.code ?? ""),
        }))
      );
    }
  }, [courseId, course, clos, inputMode]);

  useEffect(() => {
    fetch(API + "/majors", { headers: auth(), cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Không tải được danh sách ngành."))))
      .then((data) => setMajors(Array.isArray(data) ? data : []))
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    setCourses([]);
    setCohorts([]);
    setClos([]);
    setCourseId("");
    setCohortId("");
    setCloCode("");
    setPreview([]);
    if (!majorId) return;
    setBusy(true);
    Promise.all([
      fetch(API + "/courses?majorId=" + majorId, { headers: auth() }).then((r) => r.json()),
      fetch(API + "/courses/cohorts?majorId=" + majorId, { headers: auth() }).then((r) => r.json()),
      fetch(API + "/majors/" + majorId, { headers: auth() }).then((r) => r.json()),
    ])
      .then(([courseData, cohortData, majorData]) => {
        setCourses(Array.isArray(courseData) ? courseData : []);
        setCohorts(Array.isArray(cohortData) ? cohortData : []);
        setClos(Array.isArray(majorData?.clos) ? majorData.clos : []);
      })
      .catch(() => setError("Không tải được dữ liệu ngành, học phần, khóa hoặc CLO."))
      .finally(() => setBusy(false));
  }, [majorId]);

  // 1. Logic cho Cách 1: File Excel truyền thống
  function chooseFile(selected?: File) {
    setError("");
    setSuccess("");
    setPreview([]);
    if (!selected) return;
    if (!/\.(xlsx|xls)$/i.test(selected.name)) return setError("Chỉ chấp nhận file .xlsx hoặc .xls.");
    if (selected.size > 10 * 1024 * 1024) return setError("File không được vượt quá 10 MB.");
    setFile(selected);
  }

  async function previewFile() {
    setError("");
    setSuccess("");
    if (!majorId || !courseId || !cohortId) return setError("Vui lòng chọn ngành, học phần và khóa.");
    if (!file) return setError("Vui lòng chọn file Excel.");
    try {
      setBusy(true);
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = workbook.Sheets["Nhap diem"] || workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("File không có worksheet.");
      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (!data.length) throw new Error("Worksheet không có dữ liệu.");
      processRawRecords(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đọc được file Excel.");
    } finally {
      setBusy(false);
    }
  }

  // Xử lý mảng thô thành preview và kiểm tra lỗi logic (tự động bỏ qua dòng để trống điểm)
  function processRawRecords(data: Array<Record<string, unknown>>) {
    const rows = data
      .map((record, index) => {
        const studentCode = valueOf(record, ["MaSV", "studentCode", "maSinhVien"]);
        const courseCodeVal = valueOf(record, ["MaMH", "courseCode", "maHocPhan"]) || course?.code || "";
        const code = valueOf(record, ["MaCLO", "cloCode", "clo"]) || cloCode || (clos[0]?.code ?? "");
        const raw = valueOf(record, ["Diem", "score", "diemClo"]);

        // Nếu người dùng để trống cột Diem thì bỏ qua dòng này (chưa chấm)
        if (raw === "") return null;

        const score = Number(raw);
        const errors: string[] = [];

        if (!studentCode) errors.push("Thiếu MaSV");
        if (!courseCodeVal) errors.push("Thiếu MaMH");
        if (!code) errors.push("Thiếu MaCLO");
        if (!Number.isFinite(score) || score < 0 || score > 10) errors.push("Điểm phải từ 0 đến 10");
        if (course && normalizeCourseCode(courseCodeVal) !== normalizeCourseCode(course.code))
          errors.push("Sai học phần đã chọn");
        if (cloCode && code.toLowerCase() !== cloCode.toLowerCase()) errors.push("Sai CLO đã chọn");

        return {
          id: "row-" + (index + 1),
          studentCode,
          courseCode: courseCodeVal,
          cloCode: code,
          score: Number.isFinite(score) ? score : raw,
          rowNumber: index + 1,
          status: (errors.length ? "invalid" : "valid") as "valid" | "invalid",
          message: errors.join("; "),
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    if (rows.length === 0) {
      setError("Không có dòng nào đã nhập điểm (cột Diem đang trống).");
    }
    setPreview(rows);
  }

  // 2. Logic cho Cách 2: Smart Paste từ Clipboard (Copy từ Excel/Google Sheets -> Ctrl+V)
  function handleSmartPaste(text: string) {
    if (!text.trim()) return;
    setError("");
    const lines = text
      .trim()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return;

    const parsed: Array<Record<string, unknown>> = [];

    // Kiểm tra dòng đầu có phải header không
    const firstLineCells = lines[0].split(/\t|,/).map((c) => c.trim());
    const hasHeader = firstLineCells.some((c) => /masv|student|mamh|course|maclo|clo|diem|score/i.test(norm(c)));
    const startIdx = hasHeader ? 1 : 0;

    for (let i = startIdx; i < lines.length; i++) {
      const cells = lines[i].split(/\t|,/).map((c) => c.trim());
      if (cells.length === 0 || cells.every((c) => !c)) continue;

      let stCode = "";
      let crCode = course?.code || "";
      let clCode = cloCode || (clos[0]?.code ?? "");
      let sc = "";

      if (cells.length === 1) {
        // Chỉ dán mỗi điểm, gán theo thứ tự
        sc = cells[0];
      } else if (cells.length === 2) {
        // MaSV và Diem
        stCode = cells[0];
        sc = cells[1];
      } else if (cells.length === 3) {
        // MaSV, MaCLO, Diem
        stCode = cells[0];
        clCode = cells[1] || clCode;
        sc = cells[2];
      } else {
        // Đầy đủ MaSV, MaMH, MaCLO, Diem
        stCode = cells[0];
        crCode = cells[1] || crCode;
        clCode = cells[2] || clCode;
        sc = cells[3];
      }

      parsed.push({
        MaSV: stCode,
        MaMH: crCode,
        MaCLO: clCode,
        Diem: sc,
      });
    }

    if (!parsed.length) {
      setError("Không tìm thấy dữ liệu hợp lệ trong nội dung đã dán.");
      return;
    }

    processRawRecords(parsed);
    setSuccess(`Đã trích xuất thông minh ${parsed.length} dòng dữ liệu từ Clipboard!`);
  }

  // 3. Logic cho Cách 3: Smart Web-Grid (Nhập trực tiếp trên bảng Web)
  function handleGridChange(index: number, field: "studentCode" | "courseCode" | "cloCode" | "score", value: string) {
    const updated = [...gridRows];
    updated[index] = { ...updated[index], [field]: value };
    setGridRows(updated);
  }

  function addGridRow() {
    setGridRows((prev) => [
      ...prev,
      {
        id: String(Date.now() + Math.random()),
        studentCode: "",
        courseCode: course?.code || "",
        cloCode: cloCode || (clos[0]?.code ?? ""),
        score: "",
      },
    ]);
  }

  function addMultipleGridRows(count: number) {
    const newItems = Array.from({ length: count }, () => ({
      id: String(Date.now() + Math.random()),
      studentCode: "",
      courseCode: course?.code || "",
      cloCode: cloCode || (clos[0]?.code ?? ""),
      score: "",
    }));
    setGridRows((prev) => [...prev, ...newItems]);
  }

  function removeGridRow(index: number) {
    setGridRows((prev) => prev.filter((_, i) => i !== index));
  }

  function convertGridToPreview() {
    setError("");
    const filled = gridRows.filter((r) => r.studentCode.trim() !== "" || r.score.trim() !== "");
    if (!filled.length) {
      setError("Vui lòng nhập ít nhất một dòng dữ liệu trên bảng Web.");
      return;
    }
    const raw = filled.map((r) => ({
      MaSV: r.studentCode,
      MaMH: r.courseCode || course?.code || "",
      MaCLO: r.cloCode || cloCode || (clos[0]?.code ?? ""),
      Diem: r.score,
    }));
    processRawRecords(raw);
    setSuccess(`Đã chuyển đổi ${raw.length} dòng từ bảng Web sang bảng xem trước!`);
  }

  // Hỗ trợ chỉnh sửa trực tiếp trên bảng Preview (In-place editing)
  function updatePreviewRow(index: number, field: "studentCode" | "courseCode" | "cloCode" | "score", value: string) {
    const updated = [...preview];
    const item = { ...updated[index], [field]: value };
    const raw = field === "score" ? value : item.score;
    const scoreNum = Number(raw);
    const errors: string[] = [];

    if (!item.studentCode) errors.push("Thiếu MaSV");
    if (!item.courseCode) errors.push("Thiếu MaMH");
    if (!item.cloCode) errors.push("Thiếu MaCLO");
    if (raw === "" || !Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > 10) errors.push("Điểm phải từ 0 đến 10");
    if (course && normalizeCourseCode(item.courseCode) !== normalizeCourseCode(course.code))
      errors.push("Sai học phần đã chọn");
    if (cloCode && item.cloCode.toLowerCase() !== cloCode.toLowerCase()) errors.push("Sai CLO đã chọn");

    item.score = raw !== "" && Number.isFinite(scoreNum) ? scoreNum : raw;
    item.status = errors.length ? "invalid" : "valid";
    item.message = errors.join("; ");
    updated[index] = item;
    setPreview(updated);
  }

  function removePreviewRow(index: number) {
    setPreview((prev) => prev.filter((_, i) => i !== index));
  }

  // 4. Lưu dữ liệu chung lên Server: tạo virtual Excel Workbook trong RAM và gửi
  async function importData() {
    if (!preview.length || invalid > 0) return;
    try {
      setBusy(true);
      setError("");
      setSuccess("");

      // Chuyển preview thành workbook ảo
      const excelRows = preview.map((p) => ({
        MaSV: p.studentCode,
        MaMH: p.courseCode,
        MaCLO: p.cloCode,
        Diem: Number(p.score),
        GhiChu: "",
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(excelRows, { header: headers });
      XLSX.utils.book_append_sheet(wb, ws, "Nhap diem");
      const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      const blob = new Blob([excelBuffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const body = new FormData();
      body.append("file", blob, "import-scores.xlsx");

      const response = await fetch(API + "/student-scores/import-excel", {
        method: "POST",
        headers: auth(),
        body,
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Không thể lưu điểm.");
      setSuccess("Đã lưu thành công " + String(result.successCount ?? preview.length) + " kết quả đánh giá CLO vào hệ thống!");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể lưu điểm.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadTemplate() {
    setError("");
    setSuccess("");

    if (!majorId) {
      const sheet = XLSX.utils.aoa_to_sheet([headers]);
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Nhap diem");
      XLSX.writeFile(book, "mau-nhap-diem-CLO.xlsx");
      return;
    }

    const selectedCohort = cohorts.find((c) => String(c.id) === cohortId);
    const targetYear = selectedCohort?.year || cohorts[0]?.year || new Date().getFullYear();

    try {
      setBusy(true);
      const params = new URLSearchParams({
        majorId,
        cohortYear: String(targetYear),
      });
      const response = await fetch(`${API}/assessments/clo-template?${params}`, {
        headers: auth(),
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(`Không tải được mẫu theo ngành (HTTP ${response.status}).`);
      }

      const data = (await response.json()) as {
        majorCode: string;
        cohortYear: number;
        rows: Array<{
          studentCode: string;
          courseCode: string;
          cloCode: string;
          score: number | "";
        }>;
      };

      let filteredRows = data.rows;
      if (course) {
        filteredRows = filteredRows.filter(
          (r) => normalizeCourseCode(r.courseCode) === normalizeCourseCode(course.code)
        );
      }
      if (cloCode) {
        filteredRows = filteredRows.filter(
          (r) => r.cloCode.trim().toUpperCase() === cloCode.trim().toUpperCase()
        );
      }

      const sheetData: Array<Array<string | number>> = [
        headers,
        ...filteredRows.map((r) => [
          r.studentCode,
          r.courseCode,
          r.cloCode,
          r.score !== "" ? r.score : "",
          r.score !== "" ? "Đã có điểm" : "",
        ]),
      ];

      const sheet = XLSX.utils.aoa_to_sheet(sheetData);
      sheet["!cols"] = [
        { wch: 15 },
        { wch: 14 },
        { wch: 16 },
        { wch: 10 },
        { wch: 16 },
      ];
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Nhap diem");
      const suffix = course ? `-${course.code}` : "";
      XLSX.writeFile(book, `mau-nhap-diem-CLO-${data.majorCode}-K${data.cohortYear}${suffix}.xlsx`);

      setSuccess(
        `Đã tải mẫu Excel ngành ${data.majorCode} khóa ${data.cohortYear} (${filteredRows.length} dòng). Dòng nào đã có điểm sẽ hiện sẵn, dòng chưa có điểm được để trống để bạn tự nhập.`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể tải file Excel mẫu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="mb-2 text-sm text-slate-500">Quản lý đào tạo / Đánh giá học phần</p>
            <h1 className="text-2xl font-bold text-slate-900">Nạp kết quả đánh giá CLO</h1>
            <p className="mt-1 text-sm text-slate-500">
              Hỗ trợ linh hoạt 3 phương thức: File Excel, Dán từ Clipboard (Ctrl+V) hoặc Nhập trực tiếp trên Web.
            </p>
          </div>
          <button
            onClick={() => void downloadTemplate()}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-medium text-blue-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 transition"
          >
            <Download size={17} />
            Tải file Excel mẫu
          </button>
        </div>

        {/* Thông báo Alert */}
        {error && (
          <div className="flex gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="shrink-0" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError("")}>
              <X size={17} />
            </button>
          </div>
        )}
        {success && (
          <div className="flex gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            <CheckCircle2 className="shrink-0" />
            {success}
          </div>
        )}

        {/* Thông tin chọn ngành, học phần, khóa */}
        <section className="rounded-xl border bg-white shadow-sm">
          <div className="border-b p-5">
            <div className="flex items-center gap-3">
              <ClipboardCheck className="text-blue-700" />
              <div>
                <h2 className="font-semibold text-slate-900">1. Thông tin cấu hình đánh giá</h2>
                <p className="text-sm text-slate-500">Chọn ngành, học phần và khóa để ánh xạ điểm vào CLO chính xác.</p>
              </div>
            </div>
          </div>
          <div className="grid gap-5 p-5 md:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm font-medium text-slate-700">
              <span className="mb-2 block">
                <GraduationCap size={16} className="mr-2 inline text-blue-600" />
                Ngành
              </span>
              <select
                value={majorId}
                onChange={(e) => setMajorId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">-- Chọn ngành --</option>
                {majors.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code || item.majorCode} - {item.name || item.majorName}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              <span className="mb-2 block">
                <BookOpen size={16} className="mr-2 inline text-blue-600" />
                Học phần
              </span>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                disabled={!majorId}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="">-- Chọn học phần --</option>
                {courses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} - {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              <span className="mb-2 block">
                <Users size={16} className="mr-2 inline text-blue-600" />
                Khóa
              </span>
              <select
                value={cohortId}
                onChange={(e) => setCohortId(e.target.value)}
                disabled={!majorId}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="">-- Chọn khóa --</option>
                {cohorts.map((item) => (
                  <option key={item.id} value={item.id}>
                    Khóa {item.year}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              <span className="mb-2 block">CLO mục tiêu (tùy chọn)</span>
              <select
                value={cloCode}
                onChange={(e) => setCloCode(e.target.value)}
                disabled={!majorId}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="">-- Tất cả CLO --</option>
                {clos.map((item) => (
                  <option key={item.id} value={item.code}>
                    {item.code} {item.description ? `- ${item.description.slice(0, 30)}...` : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {/* 2. Bộ chuyển đổi 3 Phương thức Nhập liệu */}
        <section className="rounded-xl border bg-white shadow-sm overflow-hidden">
          <div className="border-b bg-slate-50/70 p-4">
            <h2 className="font-semibold text-slate-900 mb-3">2. Chọn phương thức nạp dữ liệu</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setInputMode("excel")}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition ${inputMode === "excel"
                  ? "bg-blue-700 text-white shadow"
                  : "bg-white text-slate-700 border hover:bg-slate-100"
                  }`}
              >
                <FileSpreadsheet size={16} />
                Cách 1: File Excel truyền thống
              </button>
              <button
                type="button"
                onClick={() => setInputMode("paste")}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition ${inputMode === "paste"
                  ? "bg-blue-700 text-white shadow"
                  : "bg-white text-slate-700 border hover:bg-slate-100"
                  }`}
              >
                <ClipboardPaste size={16} />
                Cách 2: Dán thông minh từ Clipboard (Smart Paste)
              </button>
              <button
                type="button"
                onClick={() => setInputMode("grid")}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition ${inputMode === "grid"
                  ? "bg-blue-700 text-white shadow"
                  : "bg-white text-slate-700 border hover:bg-slate-100"
                  }`}
              >
                <TableIcon size={16} />
                Cách 3: Smart Web-Grid (Nhập trực tiếp trên Web)
              </button>
            </div>
          </div>

          <div className="p-5">
            {/* TAB 1: FILE EXCEL TRUYỀN THỐNG */}
            {inputMode === "excel" && (
              <div className="space-y-4">
                <input
                  ref={input}
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  onChange={(e) => chooseFile(e.target.files?.[0])}
                />
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => input.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    chooseFile(e.dataTransfer.files?.[0]);
                  }}
                  className="cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center hover:bg-slate-100 transition"
                >
                  <FileUp size={36} className="mx-auto text-blue-700" />
                  <p className="mt-3 font-semibold text-slate-800">Kéo thả file Excel hoặc nhấn để chọn</p>
                  <p className="mt-1 text-xs text-slate-500">Định dạng hỗ trợ: .xlsx, .xls (Tối đa 10 MB)</p>
                </div>
                {file && (
                  <div className="flex items-center justify-between rounded-lg bg-blue-50 border border-blue-200 p-4">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <FileSpreadsheet className="text-emerald-700" />
                      {file.name} ({(file.size / 1024).toFixed(1)} KB)
                    </span>
                    <button
                      onClick={() => {
                        setFile(null);
                        setPreview([]);
                      }}
                      className="text-slate-500 hover:text-red-600"
                    >
                      <X size={18} />
                    </button>
                  </div>
                )}
                <div className="flex justify-end">
                  <button
                    onClick={previewFile}
                    disabled={busy || !file}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white disabled:bg-slate-300 transition"
                  >
                    <Search size={17} />
                    {busy ? "Đang xử lý..." : "Kiểm tra file Excel"}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: SMART PASTE (CLIPBOARD) */}
            {inputMode === "paste" && (
              <div className="space-y-4">
                <div className="rounded-lg bg-blue-50 p-4 border border-blue-100 text-sm text-slate-700">
                  <p className="font-semibold text-blue-900 flex items-center gap-2">
                    <ClipboardPaste size={16} /> Mẹo dán dữ liệu thông minh:
                  </p>
                  <ul className="list-disc pl-5 mt-1 space-y-1 text-xs text-slate-600">
                    <li>Copy các cột từ Excel hoặc Google Sheets (Ví dụ: cột <strong>MaSV</strong> và <strong>Diem</strong>).</li>
                    <li>Dán trực tiếp (Ctrl+V) vào ô bên dưới, hệ thống sẽ tự động tách hàng, cột và kiểm tra lỗi.</li>
                    <li>Mã học phần và Mã CLO sẽ tự động điền theo cấu hình ở Mục 1 nếu bảng copy không có.</li>
                  </ul>
                </div>
                <textarea
                  rows={6}
                  placeholder={`Dán bảng điểm tại đây (Ctrl+V). Ví dụ:\nSV001\t8.5\nSV002\t7.0\nhoặc:\nSV001\tITP101\tCLO1\t9.0`}
                  value={pasteContent}
                  onChange={(e) => setPasteContent(e.target.value)}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text");
                    if (text) {
                      setPasteContent(text);
                      handleSmartPaste(text);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs focus:border-blue-500 focus:outline-none"
                />
                <div className="flex justify-between items-center">
                  <span className="text-xs text-slate-500">
                    {pasteContent.trim() ? `${pasteContent.trim().split("\n").length} dòng được phát hiện` : "Chưa có nội dung"}
                  </span>
                  <button
                    onClick={() => handleSmartPaste(pasteContent)}
                    disabled={!pasteContent.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white disabled:bg-slate-300 transition"
                  >
                    <Search size={16} />
                    Phân tích & Kiểm tra dữ liệu dán
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: SMART WEB-GRID (NHẬP TRỰC TIẾP NHƯ GOOGLE SHEETS) */}
            {inputMode === "grid" && (
              <div className="space-y-4">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <p className="text-xs text-slate-500">
                    Nhập trực tiếp các dòng điểm cho sinh viên. Nhấn <strong>Tab</strong> để sang ô kế tiếp.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={addGridRow}
                      className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus size={14} /> Thêm 1 dòng
                    </button>
                    <button
                      type="button"
                      onClick={() => addMultipleGridRows(5)}
                      className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus size={14} /> Thêm 5 dòng
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-100 text-xs font-semibold text-slate-700 uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-2.5 w-12 text-center">#</th>
                        <th className="px-4 py-2.5 min-w-[150px]">Mã SV *</th>
                        <th className="px-4 py-2.5 min-w-[140px]">Mã Học phần</th>
                        <th className="px-4 py-2.5 min-w-[140px]">Mã CLO</th>
                        <th className="px-4 py-2.5 min-w-[120px]">Điểm (0-10) *</th>
                        <th className="px-4 py-2.5 w-16 text-center">Xóa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {gridRows.map((r, i) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2 text-center text-xs text-slate-400">{i + 1}</td>
                          <td className="px-4 py-2">
                            <input
                              type="text"
                              placeholder="SV001"
                              value={r.studentCode}
                              onChange={(e) => handleGridChange(i, "studentCode", e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs uppercase focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-4 py-2">
                            <input
                              type="text"
                              value={r.courseCode || course?.code || ""}
                              onChange={(e) => handleGridChange(i, "courseCode", e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs uppercase focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-4 py-2">
                            <select
                              value={r.cloCode || cloCode || (clos[0]?.code ?? "")}
                              onChange={(e) => handleGridChange(i, "cloCode", e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
                            >
                              {clos.length ? (
                                clos.map((c) => (
                                  <option key={c.id} value={c.code}>
                                    {c.code}
                                  </option>
                                ))
                              ) : (
                                <option value="CLO1">CLO1</option>
                              )}
                            </select>
                          </td>
                          <td className="px-4 py-2">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="10"
                              placeholder="8.5"
                              value={r.score}
                              onChange={(e) => handleGridChange(i, "score", e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-4 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeGridRow(i)}
                              className="text-slate-400 hover:text-red-600 transition"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={convertGridToPreview}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 transition"
                  >
                    <Search size={16} />
                    Kiểm tra bảng Web & Chuyển sang Xem trước
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 3. BẢNG XEM TRƯỚC VÀ CHỈNH SỬA TRỰC TIẾP (IN-PLACE EDITING) */}
        <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b p-5 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-slate-900 text-lg">3. Xem trước dữ liệu & Sửa lỗi trực tiếp</h2>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                  <Edit3 size={12} className="inline mr-1" />
                  Có thể sửa trực tiếp ô bị sai
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                Học phần: <strong>{course?.code ? `${course.code} - ${course.name}` : "Chưa chọn"}</strong>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
                Hợp lệ: {valid}
              </span>
              <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 border border-red-200">
                Lỗi: {invalid}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[480px]">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 sticky top-0 border-b">
                <tr>
                  <th className="px-5 py-3 w-16">Dòng</th>
                  <th className="px-5 py-3">Mã SV</th>
                  <th className="px-5 py-3">Mã MH</th>
                  <th className="px-5 py-3">Mã CLO</th>
                  <th className="px-5 py-3 w-28">Điểm</th>
                  <th className="px-5 py-3">Trạng thái / Lý do lỗi</th>
                  <th className="px-5 py-3 w-16 text-center">Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {preview.length ? (
                  preview.map((row, idx) => {
                    const isErr = row.status === "invalid";
                    return (
                      <tr key={row.id || idx} className={isErr ? "bg-red-50/40" : "hover:bg-slate-50"}>
                        <td className="px-5 py-3 text-xs text-slate-400">{row.rowNumber}</td>
                        <td className="px-5 py-2">
                          <input
                            type="text"
                            value={row.studentCode}
                            onChange={(e) => updatePreviewRow(idx, "studentCode", e.target.value)}
                            className={`w-full rounded px-2 py-1 text-xs font-medium uppercase border ${!row.studentCode ? "border-red-400 bg-red-50" : "border-slate-300 bg-white"
                              }`}
                          />
                        </td>
                        <td className="px-5 py-2">
                          <input
                            type="text"
                            value={row.courseCode}
                            onChange={(e) => updatePreviewRow(idx, "courseCode", e.target.value)}
                            className="w-full rounded px-2 py-1 text-xs uppercase border border-slate-300 bg-white"
                          />
                        </td>
                        <td className="px-5 py-2">
                          <input
                            type="text"
                            value={row.cloCode}
                            onChange={(e) => updatePreviewRow(idx, "cloCode", e.target.value)}
                            className="w-full rounded px-2 py-1 text-xs uppercase border border-slate-300 bg-white"
                          />
                        </td>
                        <td className="px-5 py-2">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            max="10"
                            value={row.score}
                            onChange={(e) => updatePreviewRow(idx, "score", e.target.value)}
                            className={`w-full rounded px-2 py-1 text-xs font-semibold border ${row.score === "" || Number(row.score) < 0 || Number(row.score) > 10
                              ? "border-red-400 bg-red-50 text-red-700"
                              : "border-slate-300 bg-white text-slate-900"
                              }`}
                          />
                        </td>
                        <td className="px-5 py-3">
                          {row.status === "valid" ? (
                            <span className="inline-flex items-center text-xs font-medium text-emerald-700">
                              <CheckCircle2 size={14} className="mr-1 inline" />
                              Hợp lệ
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-xs font-medium text-red-600">
                              <AlertCircle size={14} className="mr-1 inline shrink-0" />
                              {row.message}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-center">
                          <button
                            type="button"
                            onClick={() => removePreviewRow(idx)}
                            className="text-slate-400 hover:text-red-600 transition"
                            title="Xóa dòng này"
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="px-5 py-14 text-center text-slate-400">
                      Chưa có dữ liệu xem trước. Hãy chọn một trong 3 cách nhập ở Mục 2 để nạp dữ liệu.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between border-t p-5 gap-3 bg-slate-50">
            <p className="text-xs text-slate-500">
              {invalid > 0
                ? "⚠️ Còn dòng bị lỗi (được bôi đỏ). Vui lòng bấm vào ô bị lỗi để sửa hoặc xóa dòng trước khi lưu."
                : preview.length > 0
                  ? "✅ Toàn bộ dữ liệu đã hợp lệ và sẵn sàng lưu vào hệ thống."
                  : ""}
            </p>
            <button
              onClick={importData}
              disabled={!preview.length || invalid > 0 || busy}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-white shadow hover:bg-emerald-800 disabled:bg-slate-300 transition"
            >
              <Upload size={17} />
              {busy ? "Đang lưu vào hệ thống..." : `Xác nhận lưu ${preview.length} dòng đánh giá`}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
