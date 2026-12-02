"use client";

import { useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  ListPlus,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Table as TableIcon,
  Trash2,
  Upload,
  Wand2,
  X,
  FileText,
} from "lucide-react";
import * as XLSX from "xlsx";
import api from "@/services/api";
import { CtdtImportPayload, importProgram } from "@/services/programs.service";

interface SmartCtdtBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

type PloItem = {
  id: string;
  code: string;
  desc: string;
  target: number;
};

type CourseRow = {
  id: string;
  semester: number;
  code: string;
  name: string;
  credits: number;
  clos: string; // VD: "CLO1, CLO2"
  ploLevels: Record<string, number>;
};

type CloItem = {
  id: string;
  courseCode: string;
  code: string;
  desc: string;
};

// Bộ tạo Học phần gợi ý theo ngành (0ms)
function getLocalCoursesForMajor(name: string, majorCodePrefix = ""): CourseRow[] {
  const q = name.toLowerCase();
  const prefix = (majorCodePrefix || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4) || "HP";
  let items: Array<{ semester: number; code: string; name: string; credits: number; clos: string }> = [];

  if (q.includes("thông tin") || q.includes("phần mềm") || q.includes("máy tính") || q.includes("cntt") || q.includes("trí tuệ") || q.includes("dữ liệu")) {
    items = [
      { semester: 1, code: `${prefix}101`, name: "Nhập môn Công nghệ thông tin", credits: 3, clos: "CLO1, CLO2" },
      { semester: 1, code: `${prefix}102`, name: "Cơ sở lập trình", credits: 4, clos: "CLO1, CLO2, CLO3" },
      { semester: 2, code: `${prefix}201`, name: "Cấu trúc dữ liệu và giải thuật", credits: 4, clos: "CLO1, CLO2, CLO3" },
      { semester: 2, code: `${prefix}202`, name: "Kiến trúc máy tính & Hệ điều hành", credits: 3, clos: "CLO1, CLO2" },
      { semester: 3, code: `${prefix}301`, name: "Cơ sở dữ liệu", credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 3, code: `${prefix}302`, name: "Mạng máy tính", credits: 3, clos: "CLO1, CLO2" },
      { semester: 4, code: `${prefix}401`, name: "Công nghệ phần mềm", credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 4, code: `${prefix}402`, name: "Phát triển ứng dụng Web", credits: 3, clos: "CLO1, CLO2, CLO3" },
    ];
  } else if (q.includes("xây dựng") || q.includes("công trình") || q.includes("cầu đường") || q.includes("kết cấu")) {
    items = [
      { semester: 1, code: `${prefix}101`, name: "Hình học họa hình & Vẽ kỹ thuật", credits: 3, clos: "CLO1, CLO2" },
      { semester: 1, code: `${prefix}102`, name: "Cơ học lý thuyết", credits: 3, clos: "CLO1, CLO2" },
      { semester: 2, code: `${prefix}201`, name: "Sức bền vật liệu", credits: 4, clos: "CLO1, CLO2, CLO3" },
      { semester: 2, code: `${prefix}202`, name: "Địa chất công trình & Trắc địa", credits: 3, clos: "CLO1, CLO2" },
      { semester: 3, code: `${prefix}301`, name: "Kết cấu bê tông cốt thép", credits: 4, clos: "CLO1, CLO2, CLO3" },
      { semester: 4, code: `${prefix}401`, name: "Tổ chức & Quản lý thi công xây dựng", credits: 3, clos: "CLO1, CLO2" },
    ];
  } else if (q.includes("kiến trúc") || q.includes("quy hoạch") || q.includes("nội thất")) {
    items = [
      { semester: 1, code: `${prefix}101`, name: "Cơ sở tạo hình kiến trúc", credits: 3, clos: "CLO1, CLO2" },
      { semester: 1, code: `${prefix}102`, name: "Vẽ kỹ thuật & Hình học họa hình", credits: 3, clos: "CLO1, CLO2" },
      { semester: 2, code: `${prefix}201`, name: "Lịch sử kiến trúc", credits: 3, clos: "CLO1, CLO2" },
      { semester: 2, code: `${prefix}202`, name: "Nguyên lý thiết kế kiến trúc dân dụng", credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 3, code: `${prefix}301`, name: "Cấu tạo kiến trúc & Vật liệu", credits: 3, clos: "CLO1, CLO2" },
      { semester: 4, code: `${prefix}401`, name: "Ứng dụng BIM trong thiết kế kiến trúc", credits: 3, clos: "CLO1, CLO2, CLO3" },
    ];
  } else if (q.includes("quản trị") || q.includes("kinh doanh") || q.includes("marketing") || q.includes("thương mại") || q.includes("logistics")) {
    items = [
      { semester: 1, code: `${prefix}101`, name: "Kinh tế học đại cương", credits: 3, clos: "CLO1, CLO2" },
      { semester: 1, code: `${prefix}102`, name: "Quản trị học", credits: 3, clos: "CLO1, CLO2" },
      { semester: 2, code: `${prefix}201`, name: "Marketing căn bản", credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 2, code: `${prefix}202`, name: "Quản trị nguồn nhân lực", credits: 3, clos: "CLO1, CLO2" },
      { semester: 3, code: `${prefix}301`, name: "Quản trị tài chính doanh nghiệp", credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 4, code: `${prefix}401`, name: "Quản trị chiến lược", credits: 3, clos: "CLO1, CLO2, CLO3" },
    ];
  } else if (q.includes("tài chính") || q.includes("ngân hàng") || q.includes("kế toán") || q.includes("kiểm toán") || q.includes("kinh tế")) {
    items = [
      { semester: 1, code: `${prefix}101`, name: "Kinh tế vi mô", credits: 3, clos: "CLO1, CLO2" },
      { semester: 1, code: `${prefix}102`, name: "Nguyên lý kế toán", credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 2, code: `${prefix}201`, name: "Tài chính - Tiền tệ", credits: 3, clos: "CLO1, CLO2" },
      { semester: 2, code: `${prefix}202`, name: "Kế toán tài chính", credits: 4, clos: "CLO1, CLO2, CLO3" },
      { semester: 3, code: `${prefix}301`, name: "Phân tích báo cáo tài chính", credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 4, code: `${prefix}401`, name: "Kiểm toán căn bản", credits: 3, clos: "CLO1, CLO2" },
    ];
  } else if (q.includes("cơ khí") || q.includes("cơ điện") || q.includes("chế tạo") || q.includes("ô tô")) {
    items = [
      { semester: 1, code: `${prefix}101`, name: "Vẽ kỹ thuật cơ khí", credits: 3, clos: "CLO1, CLO2" },
      { semester: 1, code: `${prefix}102`, name: "Cơ học kỹ thuật", credits: 3, clos: "CLO1, CLO2" },
      { semester: 2, code: `${prefix}201`, name: "Nguyên lý máy & Chi tiết máy", credits: 4, clos: "CLO1, CLO2, CLO3" },
      { semester: 3, code: `${prefix}301`, name: "Công nghệ chế tạo máy", credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 4, code: `${prefix}401`, name: "Thiết kế CAD/CAM/CNC", credits: 3, clos: "CLO1, CLO2, CLO3" },
    ];
  } else if (q.includes("điện") || q.includes("tự động") || q.includes("viễn thông") || q.includes("iot") || q.includes("điện tử")) {
    items = [
      { semester: 1, code: `${prefix}101`, name: "Mạch điện", credits: 3, clos: "CLO1, CLO2" },
      { semester: 2, code: `${prefix}201`, name: "Điện tử tương tự & Kỹ thuật số", credits: 4, clos: "CLO1, CLO2, CLO3" },
      { semester: 3, code: `${prefix}301`, name: "Vi điều khiển & Hệ thống nhúng", credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 3, code: `${prefix}302`, name: "Lý thuyết điều khiển tự động", credits: 3, clos: "CLO1, CLO2" },
      { semester: 4, code: `${prefix}401`, name: "Lập trình PLC & Mạng truyền thông công nghiệp", credits: 3, clos: "CLO1, CLO2, CLO3" },
    ];
  } else {
    const label = name.trim() || "chuyên ngành";
    items = [
      { semester: 1, code: `${prefix}101`, name: `Nhập môn ${label}`, credits: 3, clos: "CLO1, CLO2" },
      { semester: 1, code: `${prefix}102`, name: "Phương pháp nghiên cứu khoa học", credits: 2, clos: "CLO1, CLO2" },
      { semester: 2, code: `${prefix}201`, name: `Cơ sở ngành ${label}`, credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 3, code: `${prefix}301`, name: `Chuyên đề thực hành ${label}`, credits: 3, clos: "CLO1, CLO2, CLO3" },
      { semester: 4, code: `${prefix}401`, name: `Đồ án / Khóa luận ${label}`, credits: 4, clos: "CLO1, CLO2, CLO3" },
    ];
  }

  return items.map((item, idx) => ({
    id: `course-auto-${Date.now()}-${idx + 1}`,
    semester: item.semester,
    code: item.code,
    name: item.name,
    credits: item.credits,
    clos: item.clos,
    ploLevels: {},
  }));
}

// Bộ tạo PLO chuyên ngành nội bộ dự phòng tức thì (0ms)
function getLocalPlosForMajor(name: string): PloItem[] {
  const q = name.toLowerCase();
  let items: Array<{ code: string; desc: string; target: number }> = [];

  if (q.includes("xây dựng") || q.includes("công trình") || q.includes("cầu đường") || q.includes("kết cấu")) {
    items = [
      { code: "PLO1", desc: "Vận dụng kiến thức toán học, khoa học cơ bản và cơ học công trình trong tính toán kết cấu xây dựng.", target: 75 },
      { code: "PLO2", desc: "Có khả năng khảo sát địa chất, trắc địa công trình và đánh giá điều kiện hiện trường xây dựng.", target: 75 },
      { code: "PLO3", desc: "Thiết kế, tính toán kết cấu bê tông cốt thép, kết cấu thép và móng công trình theo quy chuẩn xây dựng hiện hành.", target: 75 },
      { code: "PLO4", desc: "Lập biện pháp thi công, tổ chức quản lý dự án xây dựng, an toàn lao động và lập dự toán công trình.", target: 75 },
      { code: "PLO5", desc: "Sử dụng thành thạo các phần mềm chuyên ngành xây dựng (AutoCAD, SAP2000, ETABS, Revit).", target: 75 },
      { code: "PLO6", desc: "Kỹ năng giao tiếp chuyên môn, thuyết minh bảo vệ đồ án kỹ thuật và làm việc nhóm liên ngành.", target: 75 },
      { code: "PLO7", desc: "Thể hiện đạo đức nghề nghiệp, ý thức tuân thủ pháp luật xây dựng, trách nhiệm cộng đồng và bảo vệ môi trường.", target: 75 },
      { code: "PLO8", desc: "Khả năng tự học, nghiên cứu và cập nhật công nghệ vật liệu mới cùng giải pháp công trình xanh.", target: 75 },
    ];
  } else if (q.includes("kiến trúc") || q.includes("quy hoạch") || q.includes("nội thất") || q.includes("cảnh quan")) {
    items = [
      { code: "PLO1", desc: "Vận dụng kiến thức lịch sử kiến trúc, mỹ thuật và lý thuyết tạo hình không gian.", target: 75 },
      { code: "PLO2", desc: "Khảo sát, phân tích hiện trạng khu đất, điều kiện tự nhiên, văn hóa và bối cảnh quy hoạch đô thị.", target: 75 },
      { code: "PLO3", desc: "Sáng tạo ý tưởng kiến trúc, thiết kế mặt bằng công năng và hình khối công trình dân dụng - công nghiệp.", target: 75 },
      { code: "PLO4", desc: "Ứng dụng giải pháp cấu tạo kiến trúc, vật liệu bền vững và công nghệ chiếu sáng - thông gió tự nhiên.", target: 75 },
      { code: "PLO5", desc: "Sử dụng thành thạo phần mềm thiết kế 2D, 3D, mô hình hóa thông tin công trình (BIM) và render phối cảnh.", target: 75 },
      { code: "PLO6", desc: "Kỹ năng thuyết minh đồ án kiến trúc, đàm phán ý tưởng với chủ đầu tư và phối hợp với kỹ sư công trình.", target: 75 },
      { code: "PLO7", desc: "Tuân thủ quy chuẩn xây dựng Việt Nam, bản quyền tác giả và đạo đức hành nghề kiến trúc sư.", target: 75 },
      { code: "PLO8", desc: "Tư duy phản biện độc lập, năng lực đổi mới sáng tạo và tinh thần học tập suốt đời.", target: 75 },
    ];
  } else if (q.includes("quản trị") || q.includes("kinh doanh") || q.includes("marketing") || q.includes("thương mại") || q.includes("logistics")) {
    items = [
      { code: "PLO1", desc: "Vận dụng kiến thức kinh tế học, tài chính và quản trị học hiện đại vào phân tích hoạt động doanh nghiệp.", target: 75 },
      { code: "PLO2", desc: "Hoạch định chiến lược kinh doanh, xây dựng kế hoạch marketing và phát triển thị trường.", target: 75 },
      { code: "PLO3", desc: "Tổ chức quản trị nhân sự, điều hành chuỗi cung ứng và quản lý rủi ro kinh doanh.", target: 75 },
      { code: "PLO4", desc: "Phân tích báo cáo tài chính và thẩm định tính khả thi của các dự án đầu tư kinh doanh.", target: 75 },
      { code: "PLO5", desc: "Kỹ năng đàm phán thương mại, giao tiếp chuyên nghiệp và khả năng lãnh đạo, làm việc nhóm.", target: 75 },
      { code: "PLO6", desc: "Ứng dụng công nghệ thông tin và phân tích dữ liệu kinh doanh trong việc ra quyết định quản trị.", target: 75 },
      { code: "PLO7", desc: "Tuân thủ đạo đức kinh doanh, trách nhiệm xã hội của doanh nghiệp (CSR) và pháp luật thương mại.", target: 75 },
      { code: "PLO8", desc: "Tư duy đổi mới sáng tạo, tinh thần khởi nghiệp và khả năng thích ứng linh hoạt với thị trường toàn cầu.", target: 75 },
    ];
  } else if (q.includes("tài chính") || q.includes("ngân hàng") || q.includes("kế toán") || q.includes("kiểm toán") || q.includes("kinh tế")) {
    items = [
      { code: "PLO1", desc: "Vận dụng nền tảng kinh tế vĩ mô, vi mô và lý thuyết tài chính - tiền tệ - ngân hàng.", target: 75 },
      { code: "PLO2", desc: "Phân tích biến động thị trường tài chính, chứng khoán và định giá các loại tài sản tài chính.", target: 75 },
      { code: "PLO3", desc: "Thực hiện nghiệp vụ tín dụng ngân hàng, thẩm định dự án cho vay và kiểm soát rủi ro thanh khoản.", target: 75 },
      { code: "PLO4", desc: "Lập, kiểm tra, phân tích báo cáo tài chính và hoạch định chính sách thuế doanh nghiệp.", target: 75 },
      { code: "PLO5", desc: "Sử dụng thành thạo các phần mềm kế toán, hệ thống Core Banking và công cụ phân tích dữ liệu nâng cao.", target: 75 },
      { code: "PLO6", desc: "Kỹ năng giao tiếp khách hàng, đàm phán nghiệp vụ tài chính và kỹ năng làm việc nhóm chuyên nghiệp.", target: 75 },
      { code: "PLO7", desc: "Tuân thủ chuẩn mực đạo đức nghề nghiệp kế toán - tài chính, bảo mật thông tin và pháp luật kinh tế.", target: 75 },
      { code: "PLO8", desc: "Khả năng tự nghiên cứu, thích ứng với xu hướng tài chính công nghệ (Fintech) và ngân hàng số.", target: 75 },
    ];
  } else if (q.includes("cơ khí") || q.includes("cơ điện") || q.includes("chế tạo") || q.includes("ô tô") || q.includes("động lực")) {
    items = [
      { code: "PLO1", desc: "Vận dụng kiến thức toán học, vật lý kỹ thuật, sức bền vật liệu và nguyên lý máy trong thiết kế cơ khí.", target: 75 },
      { code: "PLO2", desc: "Đọc, thiết kế và lập bản vẽ kỹ thuật cơ khí theo tiêu chuẩn quốc gia và quốc tế.", target: 75 },
      { code: "PLO3", desc: "Tính toán, thiết kế chi tiết máy, hệ thống truyền động và kết cấu cơ khí chính xác.", target: 75 },
      { code: "PLO4", desc: "Vận hành, lập trình máy công cụ CNC, công nghệ gia công kim loại và tự động hóa quá trình sản xuất.", target: 75 },
      { code: "PLO5", desc: "Sử dụng thành thạo các phần mềm thiết kế và mô phỏng CAD/CAM/CAE (SolidWorks, Inventor, AutoCAD).", target: 75 },
      { code: "PLO6", desc: "Kỹ năng giải quyết sự cố kỹ thuật, làm việc nhóm tại xưởng và giao tiếp kỹ thuật chuyên ngành.", target: 75 },
      { code: "PLO7", desc: "Tuân thủ an toàn lao động, vệ sinh công nghiệp, bảo vệ môi trường và đạo đức nghề nghiệp kỹ sư.", target: 75 },
      { code: "PLO8", desc: "Khả năng tự cập nhật công nghệ chế tạo tiên tiến, vật liệu mới và xu hướng Công nghiệp 4.0.", target: 75 },
    ];
  } else if (q.includes("điện") || q.includes("tự động") || q.includes("viễn thông") || q.includes("iot") || q.includes("điện tử")) {
    items = [
      { code: "PLO1", desc: "Vận dụng kiến thức mạch điện, trường điện từ, lý thuyết điều khiển tự động và kỹ thuật số.", target: 75 },
      { code: "PLO2", desc: "Thiết kế, chế tạo mạch điện tử, hệ thống vi điều khiển, nhúng và các thiết bị IoT.", target: 75 },
      { code: "PLO3", desc: "Lập trình điều khiển PLC, SCADA, robot công nghiệp và tự động hóa dây chuyền sản xuất.", target: 75 },
      { code: "PLO4", desc: "Thiết kế hệ thống cung cấp điện công nghiệp, dân dụng và giải pháp năng lượng tái tạo.", target: 75 },
      { code: "PLO5", desc: "Sử dụng thành thạo phần mềm thiết kế mô phỏng mạch điện (Altium Designer, MATLAB/Simulink).", target: 75 },
      { code: "PLO6", desc: "Kỹ năng chẩn đoán sự cố hệ thống điện, giao tiếp kỹ thuật và làm việc nhóm trong môi trường công nghiệp.", target: 75 },
      { code: "PLO7", desc: "Tuân thủ tiêu chuẩn an toàn điện lưới, an toàn thiết bị và bảo vệ tài nguyên môi trường.", target: 75 },
      { code: "PLO8", desc: "Năng lực nghiên cứu, làm chủ công nghệ điều khiển thông minh và lưới điện thông minh (Smart Grid).", target: 75 },
    ];
  } else if (q.includes("thông tin") || q.includes("phần mềm") || q.includes("máy tính") || q.includes("cntt") || q.includes("trí tuệ") || q.includes("dữ liệu") || q.includes("khoa học máy tính")) {
    items = [
      { code: "PLO1", desc: "Vận dụng kiến thức toán rời rạc, xác suất thống kê và thuật toán trong giải quyết bài toán tin học.", target: 75 },
      { code: "PLO2", desc: "Khảo sát, phân tích yêu cầu người dùng và thiết kế kiến trúc hệ thống phần mềm hướng đối tượng.", target: 75 },
      { code: "PLO3", desc: "Lập trình thành thạo trên các nền tảng (Web, Mobile, Cloud) bằng các ngôn ngữ hiện đại.", target: 75 },
      { code: "PLO4", desc: "Thiết kế, tối ưu cơ sở dữ liệu quan hệ và NoSQL, triển khai bảo mật và an toàn thông tin.", target: 75 },
      { code: "PLO5", desc: "Áp dụng quy trình phát triển phần mềm chuẩn (Agile/Scrum), kiểm thử và đảm bảo chất lượng hệ thống.", target: 75 },
      { code: "PLO6", desc: "Kỹ năng giao tiếp chuyên ngành, đọc hiểu tài liệu tiếng Anh kỹ thuật và làm việc nhóm hiệu quả.", target: 75 },
      { code: "PLO7", desc: "Tuân thủ đạo đức nghề nghiệp công nghệ thông tin, sở hữu trí tuệ và quyền riêng tư dữ liệu.", target: 75 },
      { code: "PLO8", desc: "Khả năng tự học, nghiên cứu ứng dụng công nghệ mới (Trí tuệ nhân tạo, DevOps, Điện toán đám mây).", target: 75 },
    ];
  } else {
    items = [
      { code: "PLO1", desc: `Vận dụng hệ thống kiến thức khoa học cơ bản và kiến thức chuyên ngành ${name || "đào tạo"} vào thực tiễn nghề nghiệp.`, target: 75 },
      { code: "PLO2", desc: "Nắm vững lý thuyết chuyên sâu, quy trình tác nghiệp và phương pháp giải quyết vấn đề chuyên môn.", target: 75 },
      { code: "PLO3", desc: "Kỹ năng thực hành nghề nghiệp thành thạo, đáp ứng tiêu chuẩn kiểm định chất lượng trong nước và quốc tế.", target: 75 },
      { code: "PLO4", desc: "Kỹ năng ứng dụng công nghệ thông tin và công cụ số hóa chuyên môn trong công việc thực tế.", target: 75 },
      { code: "PLO5", desc: "Kỹ năng giao tiếp chuyên nghiệp, thuyết trình và sử dụng ngoại ngữ trong môi trường hội nhập.", target: 75 },
      { code: "PLO6", desc: "Kỹ năng làm việc nhóm hiệu quả, tư duy phản biện và khả năng lãnh đạo, quản lý dự án.", target: 75 },
      { code: "PLO7", desc: "Thể hiện ý thức trách nhiệm công dân, tuân thủ đạo đức nghề nghiệp và pháp luật hiện hành.", target: 75 },
      { code: "PLO8", desc: "Năng lực tư duy đổi mới sáng tạo, khả năng thích ứng linh hoạt và tinh thần học tập suốt đời.", target: 75 },
    ];
  }

  return items.map((item, idx) => ({
    id: `plo-auto-${Date.now()}-${idx + 1}`,
    code: item.code,
    desc: item.desc,
    target: item.target,
  }));
}

export default function SmartCtdtBuilderModal({
  isOpen,
  onClose,
  onSuccess,
}: SmartCtdtBuilderModalProps) {
  // 1. THÔNG TIN CHUNG CTĐT & NGÀNH (Không fix cứng CNTT, để trống tự do nhập)
  const [ctdtCode, setCtdtCode] = useState("");
  const [ctdtName, setCtdtName] = useState("");
  const [ctdtDesc, setCtdtDesc] = useState("");
  const [majorCode, setMajorCode] = useState("");
  const [majorName, setMajorName] = useState("");

  // 2. DANH SÁCH PLO LINH HOẠT THEO NGÀNH (Tự động cập nhật gợi ý theo Tên ngành)
  const [plos, setPlos] = useState<PloItem[]>([]);
  const [isSuggestingPlos, setIsSuggestingPlos] = useState(false);
  const [suggestedForMajor, setSuggestedForMajor] = useState<string>("");

  // Tab con trong mục PLO: "list" (danh sách chỉnh sửa) | "paste" (dán từ văn bản)
  const [ploInputTab, setPloInputTab] = useState<"list" | "paste">("list");
  const [ploPasteText, setPloPasteText] = useState("");

  // 3. DANH SÁCH MÔN HỌC (Smart Web-Grid)
  const [courses, setCourses] = useState<CourseRow[]>([
    {
      id: "c-1",
      semester: 1,
      code: "",
      name: "",
      credits: 3,
      clos: "CLO1",
      ploLevels: {},
    },
    {
      id: "c-2",
      semester: 1,
      code: "",
      name: "",
      credits: 3,
      clos: "CLO1",
      ploLevels: {},
    },
    {
      id: "c-3",
      semester: 2,
      code: "",
      name: "",
      credits: 3,
      clos: "CLO1",
      ploLevels: {},
    },
  ]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showPloEditor, setShowPloEditor] = useState(true);

  // Tab & gợi ý cho Học phần (giống PLO)
  const [courseInputTab, setCourseInputTab] = useState<"list" | "paste">("list");
  const [coursePasteText, setCoursePasteText] = useState("");
  const [suggestedCoursesForMajor, setSuggestedCoursesForMajor] = useState<string>("");

  // Quản lý chi tiết CLO & Nhập Excel CLO
  const [cloItems, setCloItems] = useState<CloItem[]>([]);
  const [cloInputTab, setCloInputTab] = useState<"list" | "paste">("list");
  const [cloPasteText, setCloPasteText] = useState("");

  // Giữ nguyên danh sách ma trận chi tiết theo từng CLO khi import từ sheet MA_TRAN_CLO_PLO
  const [importedMatrixRows, setImportedMatrixRows] = useState<
    Array<{ courseCode: string; cloCode: string; ploCode: string; level: number; method: string }>
  >([]);

  if (!isOpen) return null;

  // --- CÁC HÀM XỬ LÝ PLO LINH HOẠT ---

  // Tự động gợi ý danh sách PLO khi người dùng nhập xong thông tin Tên ngành / CTĐT
  async function handleAutoSuggestPlos(forcedMajorName?: string, forceOverwrite = false) {
    const targetMajor = (forcedMajorName !== undefined ? forcedMajorName : majorName).trim();
    const targetCtdt = ctdtName.trim();
    const effectiveName = targetMajor || targetCtdt;

    if (!effectiveName) return;

    // Nếu không ép buộc ghi đè, và danh sách PLO đã có mô tả thật và đã gợi ý đúng ngành này rồi thì không ghi đè
    const hasMeaningfulPlos = plos.some((p) => p.desc.trim().length > 0);
    if (hasMeaningfulPlos && !forceOverwrite && targetMajor && targetMajor === suggestedForMajor) {
      return;
    }

    setIsSuggestingPlos(true);
    try {
      // 1. Gọi API Backend AI đề xuất PLO
      const res = await api.post("/ai/generate-plos", {
        majorName: targetMajor,
        ctdtName: targetCtdt,
      });

      if (res?.data?.plos && Array.isArray(res.data.plos) && res.data.plos.length > 0) {
        setPlos(
          res.data.plos.map((p: any, idx: number) => ({
            id: `plo-suggested-${Date.now()}-${idx + 1}`,
            code: p.code || `PLO${idx + 1}`,
            desc: p.desc || p.description || "",
            target: Number(p.target) || 75,
          }))
        );
        setSuggestedForMajor(targetMajor || targetCtdt);
        setIsSuggestingPlos(false);
        return;
      }
    } catch (err) {
      console.warn("Backend AI không phản hồi, dùng bộ đề xuất chuyên ngành nội bộ:", err);
    }

    // 2. Fallback sang bộ đề xuất nội bộ ngay lập tức (đảm bảo không bị gián đoạn)
    const localPlos = getLocalPlosForMajor(effectiveName);
    setPlos(localPlos);
    setSuggestedForMajor(targetMajor || targetCtdt);
    setIsSuggestingPlos(false);
  }

  // Xóa toàn bộ danh sách PLO
  function clearAllPlos() {
    setPlos([]);
  }

  // Thêm 1 PLO mới
  function addPlo() {
    const nextIndex = plos.length + 1;
    setPlos((prev) => [
      ...prev,
      {
        id: `plo-${Date.now()}`,
        code: `PLO${nextIndex}`,
        desc: `Chuẩn đầu ra ${nextIndex} của ngành`,
        target: 75,
      },
    ]);
  }

  // Cập nhật thông tin PLO
  function updatePlo(id: string, field: "code" | "desc" | "target", value: any) {
    setPlos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
    );
  }

  // Xóa PLO
  function removePlo(id: string) {
    setPlos((prev) => prev.filter((p) => p.id !== id));
  }

  // Nhập danh sách PLO từ file Excel riêng
  async function handleImportPloExcel(file: File) {
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const sheet = wb.Sheets["PLO"] || wb.Sheets[wb.SheetNames[0]];
      if (!sheet) return;

      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      const importedPlos: PloItem[] = [];

      data.forEach((row, idx) => {
        const code = String(row["MaPLO"] || row["code"] || row["PLO"] || `PLO${idx + 1}`).trim().toUpperCase();
        const desc = String(row["MoTaPLO"] || row["desc"] || row["description"] || row["MoTa"] || "").trim();
        const target = Number(row["NguongDat"] || row["target"] || 75);

        if (code && desc) {
          importedPlos.push({
            id: `plo-excel-${idx + 1}`,
            code,
            desc,
            target: Number.isFinite(target) && target > 0 ? target : 75,
          });
        }
      });

      if (importedPlos.length) {
        setPlos(importedPlos);
      }
    } catch (e) {
      console.error("Lỗi đọc file Excel PLO:", e);
      setError("Không đọc được file Excel PLO. Hãy kiểm tra định dạng cột: MaPLO, MoTaPLO, NguongDat.");
    }
  }

  // Dán nhanh danh sách PLO từ văn bản (Word / PDF)
  function handlePastePlos() {
    if (!ploPasteText.trim()) return;
    const lines = ploPasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed: PloItem[] = [];
    lines.forEach((line, idx) => {
      // Phân tách nếu có dấu hai chấm ":" hoặc tab "\t"
      const parts = line.split(/[:\t]/);
      let code = `PLO${idx + 1}`;
      let desc = line;

      if (parts.length >= 2 && /^PLO\d+/i.test(parts[0].trim())) {
        code = parts[0].trim().toUpperCase();
        desc = parts.slice(1).join(":").trim();
      }

      parsed.push({
        id: `plo-paste-${idx + 1}`,
        code,
        desc,
        target: 75,
      });
    });

    if (parsed.length) {
      setPlos(parsed);
      setPloPasteText("");
      setPloInputTab("list");
    }
  }

  // --- CÁC HÀM XỬ LÝ MÔN HỌC & MA TRẬN ĐỘNG ---

  function addCourseRow() {
    setCourses((prev) => [
      ...prev,
      {
        id: String(Date.now() + Math.random()),
        semester: prev.length ? prev[prev.length - 1].semester : 1,
        code: "",
        name: "",
        credits: 3,
        clos: "CLO1",
        ploLevels: {},
      },
    ]);
  }

  function addMultipleCourseRows(count: number) {
    const newItems = Array.from({ length: count }, () => ({
      id: String(Date.now() + Math.random()),
      semester: 1,
      code: "",
      name: "",
      credits: 3,
      clos: "CLO1",
      ploLevels: {},
    }));
    setCourses((prev) => [...prev, ...newItems]);
  }

  function updateCourseRow(id: string, field: keyof CourseRow, value: any) {
    setCourses((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
  }

  function removeCourseRow(id: string) {
    setCourses((prev) => prev.filter((c) => c.id !== id));
  }

  function clearAllCourses() {
    setCourses([]);
    setSuggestedCoursesForMajor("");
    setImportedMatrixRows([]);
  }

  function handleSuggestCourses() {
    const effectiveName = majorName.trim() || ctdtName.trim();
    if (!effectiveName) return;
    const suggested = getLocalCoursesForMajor(effectiveName, majorCode.trim());
    setCourses(suggested);
    setSuggestedCoursesForMajor(effectiveName);
    setCourseInputTab("list");
  }

  function parseCloSheet(wb: XLSX.WorkBook): CloItem[] {
    const sheet =
      wb.Sheets["CLO"] ||
      wb.Sheets["clo"] ||
      wb.Sheets["ChuanDauRaHocPhan"] ||
      wb.Sheets[wb.SheetNames[0]];
    if (!sheet) return [];

    const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
    const importedClos: CloItem[] = [];

    data.forEach((row, idx) => {
      const courseCode = String(
        row["MaHocPhan"] ||
          row["MaMH"] ||
          row["courseCode"] ||
          row["Mã học phần"] ||
          row["Mã môn"] ||
          ""
      )
        .trim()
        .toUpperCase();
      const code = String(
        row["MaCLO"] || row["CLO"] || row["code"] || row["Mã CLO"] || ""
      )
        .trim()
        .toUpperCase();
      const desc = String(
        row["MoTaCLO"] ||
          row["MoTa"] ||
          row["desc"] ||
          row["description"] ||
          row["Mô tả CLO"] ||
          row["Mô tả"] ||
          ""
      ).trim();

      if (courseCode && code) {
        importedClos.push({
          id: `clo-excel-${Date.now()}-${idx + 1}`,
          courseCode,
          code,
          desc: desc || `Chuẩn đầu ra ${code} của học phần ${courseCode}`,
        });
      }
    });

    return importedClos;
  }

  function syncClosToCourses(items: CloItem[]) {
    if (!items.length) return;
    const grouped = new Map<string, string[]>();
    items.forEach((item) => {
      const cCode = item.courseCode.trim().toUpperCase();
      const clCode = item.code.trim().toUpperCase();
      if (!cCode || !clCode) return;
      const list = grouped.get(cCode) || [];
      if (!list.includes(clCode)) list.push(clCode);
      grouped.set(cCode, list);
    });

    setCourses((prev) =>
      prev.map((c) => {
        const key = c.code.trim().toUpperCase();
        const matched = grouped.get(key);
        if (!matched || matched.length === 0) return c;
        return { ...c, clos: matched.join(", ") };
      })
    );
  }

  function parsePloLevelValue(val: unknown): number {
    if (val === null || val === undefined) return 0;
    const raw = String(val).trim().toUpperCase();
    if (!raw || raw === "-" || raw === "0") return 0;

    if (raw === "3" || /\bM\b/.test(raw) || raw.includes("MASTERY")) return 3;
    if (raw === "2" || /\bR\b/.test(raw) || raw.includes("REINFORCE")) return 2;
    if (raw === "1" || /\bI\b/.test(raw) || raw.includes("INTRO")) return 1;

    const num = Number(raw);
    if (num === 1 || num === 2 || num === 3) return num;
    return 0;
  }

  // Nhập danh sách Học phần từ file Excel riêng (hỗ trợ luôn cột PLO1, PLO2... dạng I/R/M hoặc 1/2/3, và sheet CLO/Matrix nếu có)
  async function handleImportCourseExcel(file: File) {
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const sheet =
        wb.Sheets["HOCPHAN"] ||
        wb.Sheets["HocPhan"] ||
        wb.Sheets["MonHoc"] ||
        wb.Sheets[wb.SheetNames[0]];
      if (!sheet) return;

      const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      const importedCourses: CourseRow[] = [];
      const detectedPloCodes = new Set<string>();

      data.forEach((row, idx) => {
        const code = String(
          row["MaHocPhan"] ||
            row["MaMH"] ||
            row["code"] ||
            row["Mã học phần"] ||
            row["Mã môn"] ||
            ""
        )
          .trim()
          .toUpperCase();
        const name = String(
          row["TenHocPhan"] ||
            row["TenMH"] ||
            row["name"] ||
            row["Tên học phần"] ||
            row["Tên môn"] ||
            ""
        ).trim();
        const creditsRaw = Number(
          row["SoTinChi"] || row["TC"] || row["credits"] || row["Số tín chỉ"] || 3
        );
        const semesterRaw = Number(
          row["HocKy"] || row["HK"] || row["semester"] || row["Học kỳ"] || 1
        );
        const closRaw = String(
          row["MaCLO"] || row["CLO"] || row["clos"] || row["Mã CLO"] || "CLO1"
        )
          .trim()
          .toUpperCase();

        // Đọc các cột PLO1, PLO2, ... ngay trên dòng học phần (chuyển I -> 1, R -> 2, M -> 3)
        const ploLevels: Record<string, number> = {};
        Object.keys(row).forEach((colKey) => {
          const ploMatch = colKey.trim().match(/^PLO\s*[-_.]?\s*(\d+)$/i);
          if (ploMatch) {
            const normalizedPlo = `PLO${ploMatch[1]}`;
            detectedPloCodes.add(normalizedPlo);
            const lvl = parsePloLevelValue(row[colKey]);
            if (lvl > 0) {
              ploLevels[normalizedPlo] = lvl;
            }
          }
        });

        if (code && name) {
          importedCourses.push({
            id: `course-excel-${Date.now()}-${idx + 1}`,
            semester: Number.isFinite(semesterRaw) && semesterRaw >= 1 && semesterRaw <= 9 ? semesterRaw : 1,
            code,
            name,
            credits: Number.isFinite(creditsRaw) && creditsRaw > 0 ? creditsRaw : 3,
            clos: closRaw || "CLO1",
            ploLevels,
          });
        }
      });

      if (!importedCourses.length) {
        setError("Không tìm thấy dữ liệu học phần hợp lệ. Kiểm tra cột: MaHocPhan, TenHocPhan, SoTinChi, HocKy.");
        return;
      }

      // Nếu workbook có sheet MA_TRAN_CLO_PLO / MATRIX thì nạp thêm mức đóng góp I/R/M -> 1/2/3 và giữ nguyên chi tiết theo từng CLO
      const matrixSheet =
        wb.Sheets["MA_TRAN_CLO_PLO"] ||
        wb.Sheets["MA_TRAN"] ||
        wb.Sheets["MATRIX"] ||
        wb.Sheets["MaTran"];
      const detailedMatrix: Array<{
        courseCode: string;
        cloCode: string;
        ploCode: string;
        level: number;
        method: string;
      }> = [];

      if (matrixSheet) {
        const matrixRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(matrixSheet, { defval: "" });
        const courseMap = new Map(importedCourses.map((c) => [c.code, c]));
        matrixRows.forEach((mRow) => {
          const cCode = String(mRow["MaHocPhan"] || mRow["MaMH"] || mRow["courseCode"] || "").trim().toUpperCase();
          const clCode = String(mRow["MaCLO"] || mRow["CLO"] || mRow["cloCode"] || "").trim().toUpperCase();
          const pCodeRaw = String(mRow["MaPLO"] || mRow["PLO"] || mRow["ploCode"] || "").trim().toUpperCase();
          const pMatch = pCodeRaw.match(/^PLO\s*[-_.]?\s*(\d+)$/i);
          const pCode = pMatch ? `PLO${pMatch[1]}` : pCodeRaw;
          const lvl = parsePloLevelValue(mRow["MucDongGop"] || mRow["Muc"] || mRow["level"]);
          const method = String(mRow["PhuongPhap"] || mRow["method"] || "TT").trim().toUpperCase() || "TT";

          if (cCode && pCode && lvl > 0) {
            detectedPloCodes.add(pCode);
            const targetCourse = courseMap.get(cCode);
            if (targetCourse) {
              targetCourse.ploLevels[pCode] = Math.max(targetCourse.ploLevels[pCode] || 0, lvl);
            }
            if (clCode) {
              detailedMatrix.push({
                courseCode: cCode,
                cloCode: clCode,
                ploCode: pCode,
                level: lvl,
                method,
              });
            }
          }
        });
      }
      setImportedMatrixRows(detailedMatrix);

      // Nếu người dùng chưa tạo danh sách PLO ở Mục 2 mà file Excel đã có các cột PLO1..PLOn thì tự động tạo cột PLO tương ứng
      if (detectedPloCodes.size > 0) {
        const sortedDetected = Array.from(detectedPloCodes).sort((a, b) => {
          const na = Number(a.replace(/\D/g, "")) || 0;
          const nb = Number(b.replace(/\D/g, "")) || 0;
          return na - nb;
        });

        setPlos((prev) => {
          if (prev.length === 0) {
            return sortedDetected.map((pCode, i) => ({
              id: `plo-auto-excel-${Date.now()}-${i + 1}`,
              code: pCode,
              desc: `Chuẩn đầu ra ${pCode}`,
              target: 75,
            }));
          }
          const existingCodes = new Set(prev.map((p) => p.code.trim().toUpperCase()));
          const missing = sortedDetected.filter((c) => !existingCodes.has(c));
          if (missing.length === 0) return prev;
          return [
            ...prev,
            ...missing.map((pCode, i) => ({
              id: `plo-auto-excel-${Date.now()}-${i + 1}`,
              code: pCode,
              desc: `Chuẩn đầu ra ${pCode}`,
              target: 75,
            })),
          ];
        });
      }

      // Nếu workbook có sheet CLO riêng thì nạp luôn
      if (wb.Sheets["CLO"] || wb.Sheets["clo"] || wb.Sheets["ChuanDauRaHocPhan"]) {
        const extraClos = parseCloSheet(wb);
        if (extraClos.length) {
          setCloItems(extraClos);
          const grouped = new Map<string, string[]>();
          extraClos.forEach((item) => {
            const list = grouped.get(item.courseCode) || [];
            if (!list.includes(item.code)) list.push(item.code);
            grouped.set(item.courseCode, list);
          });
          importedCourses.forEach((c) => {
            const matched = grouped.get(c.code);
            if (matched?.length) c.clos = matched.join(", ");
          });
        }
      }

      setCourses(importedCourses);
      setSuggestedCoursesForMajor("");
      setCourseInputTab("list");
    } catch (e) {
      console.error("Lỗi đọc file Excel Học phần:", e);
      setError("Không đọc được file Excel Học phần. Hãy kiểm tra định dạng cột: MaHocPhan, TenHocPhan, SoTinChi, HocKy.");
    }
  }

  // Dán nhanh danh sách Học phần từ Word / Excel
  function handlePasteCourses() {
    if (!coursePasteText.trim()) return;
    const lines = coursePasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed: CourseRow[] = [];
    lines.forEach((line, idx) => {
      let semester = 1;
      let code = "";
      let name = "";
      let credits = 3;
      let clos = "CLO1";

      if (line.includes("\t")) {
        const cols = line.split("\t").map((s) => s.trim());
        // Hỗ trợ: [HK, MaMH, TenMH, TC, CLO] hoặc [MaMH, TenMH, TC, HK]
        if (cols.length >= 3 && /^\d+$/.test(cols[0]) && Number(cols[0]) <= 9) {
          semester = Number(cols[0]) || 1;
          code = (cols[1] || "").toUpperCase();
          name = cols[2] || "";
          credits = Number(cols[3]) || 3;
          clos = (cols[4] || "CLO1").toUpperCase();
        } else {
          code = (cols[0] || "").toUpperCase();
          name = cols[1] || "";
          credits = Number(cols[2]) || 3;
          semester = Number(cols[3]) || 1;
          clos = (cols[4] || "CLO1").toUpperCase();
        }
      } else {
        // Dạng "INT101: Nhập môn CNTT (3 TC, HK1)" hoặc "INT101 - Nhập môn CNTT"
        const match = line.match(/^([A-Za-z0-9_.-]+)\s*[:|\-]\s*(.+)$/);
        if (match) {
          code = match[1].trim().toUpperCase();
          name = match[2].trim();
          const tcMatch = name.match(/(\d+)\s*(?:tc|tín chỉ)/i);
          if (tcMatch) {
            credits = Number(tcMatch[1]) || 3;
            name = name.replace(tcMatch[0], "").trim();
          }
          const hkMatch = name.match(/(?:hk|học kỳ)\s*(\d+)/i);
          if (hkMatch) {
            semester = Math.min(9, Math.max(1, Number(hkMatch[1]) || 1));
            name = name.replace(hkMatch[0], "").trim();
          }
          name = name.replace(/[(),\-–\s]+$/g, "").replace(/^\s*[,|\-–]+\s*/g, "").trim();
        } else {
          code = `HP${idx + 1}`;
          name = line;
        }
      }

      if (code && name) {
        parsed.push({
          id: `course-paste-${Date.now()}-${idx + 1}`,
          semester,
          code,
          name,
          credits,
          clos: clos || "CLO1",
          ploLevels: {},
        });
      }
    });

    if (parsed.length) {
      setCourses(parsed);
      setSuggestedCoursesForMajor("");
      setCoursePasteText("");
      setCourseInputTab("list");
    }
  }

  // --- CÁC HÀM XỬ LÝ CLO & NHẬP EXCEL CLO ---

  function addCloItem() {
    const defaultCourse = courses.find((c) => c.code.trim())?.code.trim().toUpperCase() || "";
    setCloItems((prev) => [
      ...prev,
      {
        id: `clo-${Date.now()}`,
        courseCode: defaultCourse,
        code: `CLO${prev.filter((i) => i.courseCode === defaultCourse).length + 1}`,
        desc: "",
      },
    ]);
  }

  function updateCloItem(id: string, field: keyof CloItem, value: string) {
    setCloItems((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, [field]: value } : item));
      return next;
    });
  }

  function removeCloItem(id: string) {
    setCloItems((prev) => prev.filter((item) => item.id !== id));
  }

  function clearAllClos() {
    setCloItems([]);
  }

  async function handleImportCloExcel(file: File) {
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const importedClos = parseCloSheet(wb);

      if (!importedClos.length) {
        setError("Không tìm thấy dữ liệu CLO hợp lệ. Kiểm tra cột: MaHocPhan, MaCLO, MoTaCLO.");
        return;
      }

      setCloItems(importedClos);
      syncClosToCourses(importedClos);
      setCloInputTab("list");
    } catch (e) {
      console.error("Lỗi đọc file Excel CLO:", e);
      setError("Không đọc được file Excel CLO. Hãy kiểm tra định dạng cột: MaHocPhan, MaCLO, MoTaCLO.");
    }
  }

  function handlePasteClos() {
    if (!cloPasteText.trim()) return;
    const lines = cloPasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed: CloItem[] = [];
    lines.forEach((line, idx) => {
      let courseCode = "";
      let code = "";
      let desc = "";

      if (line.includes("\t") || line.includes("|")) {
        const sep = line.includes("\t") ? "\t" : "|";
        const cols = line.split(sep).map((s) => s.trim());
        courseCode = (cols[0] || "").toUpperCase();
        code = (cols[1] || `CLO${idx + 1}`).toUpperCase();
        desc = cols.slice(2).join(" ").trim();
      } else {
        const match = line.match(/^([A-Za-z0-9_.-]+)\s*[:|\-]\s*(CLO\d+)\s*[:|\-]?\s*(.*)$/i);
        if (match) {
          courseCode = match[1].trim().toUpperCase();
          code = match[2].trim().toUpperCase();
          desc = match[3].trim();
        }
      }

      if (courseCode && code) {
        parsed.push({
          id: `clo-paste-${Date.now()}-${idx + 1}`,
          courseCode,
          code,
          desc: desc || `Chuẩn đầu ra ${code} của học phần ${courseCode}`,
        });
      }
    });

    if (parsed.length) {
      setCloItems(parsed);
      syncClosToCourses(parsed);
      setCloPasteText("");
      setCloInputTab("list");
    }
  }

  // Click chọn mức độ PLO: 0 -> 1 -> 2 -> 3 -> 0
  function togglePloLevel(courseId: string, ploCode: string) {
    setCourses((prev) =>
      prev.map((c) => {
        if (c.id !== courseId) return c;
        const current = c.ploLevels[ploCode] || 0;
        const next = current === 3 ? 0 : current + 1;
        const updated = { ...c.ploLevels };
        if (next === 0) {
          delete updated[ploCode];
        } else {
          updated[ploCode] = next;
        }
        return { ...c, ploLevels: updated };
      })
    );
  }

  // Gợi ý tự động gán ma trận thông minh theo các PLO hiện có
  function autoSuggestMatrix() {
    setCourses((prev) =>
      prev.map((c, idx) => {
        const updated = { ...c.ploLevels };
        // Gán mẫu nhẹ nhàng dựa trên các PLO đang có
        if (plos.length >= 1 && (idx === 0 || c.semester === 1)) {
          updated[plos[0].code] = 2;
        }
        if (plos.length >= 2 && c.semester <= 2) {
          updated[plos[1].code] = 2;
        }
        if (plos.length >= 3 && c.semester >= 2) {
          updated[plos[2].code] = 2;
        }
        if (plos.length >= 4 && c.semester >= 4) {
          updated[plos[3].code] = 3;
        }
        return { ...c, ploLevels: updated };
      })
    );
  }

  // LƯU CTĐT MỚI VÀO DATABASE
  async function handleSave() {
    setError("");

    if (!ctdtCode.trim() || !ctdtName.trim()) {
      setError("Vui lòng nhập Mã và Tên Chương trình đào tạo.");
      return;
    }
    if (!majorCode.trim() || !majorName.trim()) {
      setError("Vui lòng nhập Mã và Tên Ngành đào tạo.");
      return;
    }
    if (!plos.length) {
      setError("Chương trình đào tạo phải có ít nhất 1 Chuẩn đầu ra PLO.");
      return;
    }

    const validCourses = courses.filter((c) => c.code.trim() && c.name.trim());
    if (!validCourses.length) {
      setError("Vui lòng nhập ít nhất một môn học có đầy đủ Mã học phần và Tên học phần.");
      return;
    }

    // Kiểm tra trùng mã học phần
    const codeSet = new Set<string>();
    for (const c of validCourses) {
      const codeKey = c.code.trim().toUpperCase();
      if (codeSet.has(codeKey)) {
        setError(`Mã học phần bị trùng lặp: ${codeKey}. Mỗi môn học phải có mã duy nhất.`);
        return;
      }
      codeSet.add(codeKey);
    }

    setSaving(true);
    try {
      const mCode = majorCode.trim().toUpperCase();

      // 1. Sheet CTDT
      const ctdt = {
        MaCTDT: ctdtCode.trim().toUpperCase(),
        TenCTDT: ctdtName.trim(),
        MoTa: ctdtDesc.trim() || `Chương trình đào tạo ${ctdtName.trim()}`,
      };

      // 2. Sheet NGANH
      const nganh = [
        {
          MaNganh: mCode,
          TenNganh: majorName.trim(),
          MaCTDT: ctdt.MaCTDT,
          MoTa: `Ngành thuộc ${ctdt.TenCTDT}`,
        },
      ];

      // 3. Sheet PLO (Lấy chính xác danh sách PLO linh hoạt đã tạo/sửa)
      const plo = plos.map((p) => ({
        MaNganh: mCode,
        MaPLO: p.code.trim().toUpperCase(),
        MoTaPLO: p.desc.trim(),
        NguongDat: Number(p.target) || 75,
      }));

      // 4. Sheet HOCPHAN
      const hocphan = validCourses.map((c) => ({
        MaNganh: mCode,
        MaHocPhan: c.code.trim().toUpperCase(),
        TenHocPhan: c.name.trim(),
        SoTinChi: Number(c.credits) || 3,
        HocKy: Number(c.semester) || 1,
      }));

      // 5. Sheet CLO (Kết hợp từ cột Mã CLO của học phần và bảng CLO chi tiết / Excel)
      const cloDescMap = new Map<string, string>();
      cloItems.forEach((item) => {
        const key = `${item.courseCode.trim().toUpperCase()}::${item.code.trim().toUpperCase()}`;
        if (item.desc.trim()) {
          cloDescMap.set(key, item.desc.trim());
        }
      });

      const cloSeen = new Set<string>();
      const clo: Array<{ MaNganh: string; MaHocPhan: string; MaCLO: string; MoTaCLO: string }> = [];
      validCourses.forEach((c) => {
        const courseCode = c.code.trim().toUpperCase();
        const cloListFromRow = c.clos
          .split(/,/)
          .map((item) => item.trim().toUpperCase())
          .filter(Boolean);
        const cloListFromItems = cloItems
          .filter((item) => item.courseCode.trim().toUpperCase() === courseCode)
          .map((item) => item.code.trim().toUpperCase())
          .filter(Boolean);

        const mergedClos = Array.from(new Set([...cloListFromRow, ...cloListFromItems]));
        const effectiveClos = mergedClos.length ? mergedClos : ["CLO1"];

        effectiveClos.forEach((clCode) => {
          const key = `${courseCode}::${clCode}`;
          if (cloSeen.has(key)) return;
          cloSeen.add(key);
          clo.push({
            MaNganh: mCode,
            MaHocPhan: courseCode,
            MaCLO: clCode,
            MoTaCLO: cloDescMap.get(key) || `Chuẩn đầu ra ${clCode} của học phần ${c.name.trim()}`,
          });
        });
      });

      // 6. Sheet MA_TRAN_CLO_PLO (Ưu tiên giữ nguyên từng dòng CLO-PLO từ Excel nếu có; nếu chỉnh tay trên lưới thì gắn vào CLO đầu tiên)
      const matrix: Array<{
        MaNganh: string;
        MaHocPhan: string;
        MaCLO: string;
        MaPLO: string;
        MucDongGop: number;
        PhuongPhap: string;
      }> = [];
      const matrixSeen = new Set<string>();

      validCourses.forEach((c) => {
        const cCode = c.code.trim().toUpperCase();
        const courseClos = clo.filter((item) => item.MaHocPhan === cCode);
        const courseCloSet = new Set(courseClos.map((item) => item.MaCLO));
        const primaryClo = courseClos[0]?.MaCLO || "CLO1";

        Object.entries(c.ploLevels).forEach(([ploCodeRaw, level]) => {
          const pCode = ploCodeRaw.trim().toUpperCase();
          if (level > 0 && plos.some((p) => p.code.trim().toUpperCase() === pCode)) {
            const detailedMatches = importedMatrixRows.filter(
              (r) => r.courseCode === cCode && r.ploCode === pCode && courseCloSet.has(r.cloCode)
            );

            if (detailedMatches.length > 0) {
              detailedMatches.forEach((dm) => {
                const mKey = `${cCode}::${dm.cloCode}::${pCode}`;
                if (matrixSeen.has(mKey)) return;
                matrixSeen.add(mKey);
                matrix.push({
                  MaNganh: mCode,
                  MaHocPhan: cCode,
                  MaCLO: dm.cloCode,
                  MaPLO: pCode,
                  MucDongGop: dm.level,
                  PhuongPhap: dm.method || "TT",
                });
              });
            } else {
              const mKey = `${cCode}::${primaryClo}::${pCode}`;
              if (matrixSeen.has(mKey)) return;
              matrixSeen.add(mKey);
              matrix.push({
                MaNganh: mCode,
                MaHocPhan: cCode,
                MaCLO: primaryClo,
                MaPLO: pCode,
                MucDongGop: level,
                PhuongPhap: "TT",
              });
            }
          }
        });
      });

      const payload: CtdtImportPayload = {
        ctdt,
        nganh,
        hocphan,
        plo,
        clo,
        matrix,
      };

      await importProgram(payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Lỗi khi lưu CTĐT:", err);
      setError(err?.response?.data?.message || err?.message || "Không thể lưu CTĐT vào hệ thống.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4 md:p-6 overflow-y-auto">
      <div className="flex flex-col w-full max-w-7xl h-[94vh] rounded-2xl bg-white shadow-2xl overflow-hidden border border-slate-200">
        {/* Header Modal */}
        <div className="flex items-center justify-between bg-gradient-to-r from-blue-700 via-indigo-700 to-purple-800 p-4 md:px-6 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm border border-white/20">
              <TableIcon size={22} className="text-amber-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold leading-tight flex items-center gap-2">
                Tạo Chương trình Đào tạo Mới (Smart Web-Grid)
                <span className="rounded bg-emerald-400/20 text-emerald-200 text-[11px] px-2 py-0.5 border border-emerald-400/30 font-medium">
                  Linh hoạt theo ngành
                </span>
              </h2>
              <p className="text-xs text-blue-100">
                Nhập CTĐT, Ngành mới, tùy chỉnh Chuẩn đầu ra PLO linh hoạt, tự động sinh Ma trận trên 1 bảng duy nhất.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-blue-100 hover:bg-white/15 transition"
          >
            <X size={20} />
          </button>
        </div>

        {/* Nội dung chính cuộn dọc */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 bg-slate-50/50">
          {error && (
            <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <AlertCircle className="shrink-0" />
              <span className="flex-1">{error}</span>
              <button onClick={() => setError("")}>
                <X size={16} />
              </button>
            </div>
          )}

          {/* MỤC 1: KHAI BÁO THÔNG TIN CTĐT & NGÀNH MỚI (LINH HOẠT, KHÔNG GẮN CỨNG CNTT) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
              <GraduationCap size={16} className="text-blue-600" />
              1. Khai báo Chương trình đào tạo & Ngành mới
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã CTĐT *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: CTDT-KTXD-2026"
                  value={ctdtCode}
                  onChange={(e) => setCtdtCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold uppercase focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên Chương trình Đào tạo *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: CTĐT Kỹ thuật Xây dựng 2026"
                  value={ctdtName}
                  onChange={(e) => setCtdtName(e.target.value)}
                  onBlur={() => {
                    if (ctdtName.trim().length >= 3 && plos.length === 0) {
                      handleAutoSuggestPlos(undefined, false);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mã Ngành *</label>
                <input
                  type="text"
                  placeholder="Ví dụ: KTXD"
                  value={majorCode}
                  onChange={(e) => setMajorCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold uppercase focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Tên Ngành đào tạo *</label>
                  {(majorName.trim().length >= 2 || ctdtName.trim().length >= 2) && (
                    <button
                      type="button"
                      onClick={() => handleAutoSuggestPlos(majorName.trim(), true)}
                      disabled={isSuggestingPlos}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition flex items-center gap-1"
                      title="Bấm để tự động cập nhật gợi ý PLO theo ngành này"
                    >
                      <Sparkles size={11} className={isSuggestingPlos ? "animate-spin" : ""} />
                      {isSuggestingPlos ? "Đang gợi ý..." : "Gợi ý PLO"}
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Ví dụ: Kỹ thuật Xây dựng, Kiến trúc, QTKD..."
                  value={majorName}
                  onChange={(e) => setMajorName(e.target.value)}
                  onBlur={() => {
                    if (majorName.trim().length >= 2) {
                      const allEmpty = plos.length === 0 || plos.every((p) => !p.desc.trim());
                      if (allEmpty || suggestedForMajor !== majorName.trim()) {
                        handleAutoSuggestPlos(majorName.trim(), allEmpty);
                      }
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium focus:border-blue-500 focus:outline-none"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  💡 <em>Nhập xong khung Tên ngành, hệ thống sẽ tự động cập nhật các PLO gợi ý phù hợp ở Mục 2 bên dưới!</em>
                </p>
              </div>
            </div>
          </div>

          {/* MỤC 2: QUẢN LÝ CHUẨN ĐẦU RA PLO CỦA NGÀNH (HOÀN TOÀN LINH HOẠT) */}
          <div className="rounded-xl border border-indigo-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-indigo-950 uppercase tracking-wide flex items-center gap-2">
                  <Sparkles size={16} className="text-indigo-600" />
                  2. Chuẩn đầu ra (PLO) của ngành ({plos.length} PLO)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tùy chỉnh số lượng và nội dung PLO linh hoạt theo ngành mới. Các cột Ma trận bên dưới sẽ tự động thay đổi theo danh sách này!
                </p>
              </div>

              {/* Các công cụ nạp PLO linh hoạt: Excel, Dán từ Word hoặc Thêm thủ công */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Nút bấm chủ động gợi ý PLO theo Tên ngành */}
                <button
                  type="button"
                  onClick={() => handleAutoSuggestPlos(majorName.trim(), true)}
                  disabled={isSuggestingPlos || (!majorName.trim() && !ctdtName.trim())}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 transition"
                  title="Tự động cập nhật danh sách PLO gợi ý theo Tên ngành bạn đã nhập"
                >
                  <Sparkles size={13} className={isSuggestingPlos ? "animate-spin" : ""} />
                  {isSuggestingPlos ? "Đang gợi ý..." : "✨ Gợi ý PLO theo ngành"}
                </button>

                {/* Nạp từ file Excel riêng cho PLO */}
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition">
                  <FileSpreadsheet size={13} className="text-emerald-600" />
                  Nhập Excel PLO
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) handleImportPloExcel(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                </label>

                {/* Dán nhanh PLO từ Word */}
                <button
                  type="button"
                  onClick={() => setPloInputTab(ploInputTab === "paste" ? "list" : "paste")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
                >
                  <FileText size={13} />
                  {ploInputTab === "paste" ? "Quay lại danh sách" : "Dán nhanh từ Word"}
                </button>

                <button
                  type="button"
                  onClick={addPlo}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition"
                >
                  <Plus size={13} />
                  Thêm PLO
                </button>

                {plos.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllPlos}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 transition"
                    title="Xóa toàn bộ PLO để nhập lại từ đầu"
                  >
                    <Trash2 size={13} />
                    Xóa hết
                  </button>
                )}
              </div>
            </div>

            {/* THÔNG BÁO TỰ ĐỘNG GỢI Ý THEO NGÀNH */}
            {suggestedForMajor && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 rounded-lg bg-indigo-50/80 border border-indigo-200/80 px-3.5 py-2.5 text-xs text-indigo-950">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-indigo-600 shrink-0" />
                  <span>
                    Đã tự động cập nhật <strong>{plos.length} Chuẩn đầu ra (PLO)</strong> gợi ý cho ngành <strong>&ldquo;{suggestedForMajor}&rdquo;</strong>.
                    <span className="text-slate-600 ml-1">
                      Ý nào phù hợp thì bạn <strong>giữ lại</strong> (có thể sửa trực tiếp câu chữ), ý nào không cần thiết thì bấm biểu tượng thùng rác 🗑️ bên phải để xóa đi.
                    </span>
                  </span>
                </div>
              </div>
            )}

            {/* TAB DÁN NHANH PLO TỪ TEXT */}
            {ploInputTab === "paste" && (
              <div className="rounded-lg bg-indigo-50/60 p-4 border border-indigo-100 space-y-3">
                <p className="text-xs text-slate-700">
                  Dán danh sách PLO từ đề cương chi tiết (Mỗi dòng 1 PLO, ví dụ: <code>PLO1: Kiến thức toán học cơ sở...</code>):
                </p>
                <textarea
                  rows={4}
                  value={ploPasteText}
                  onChange={(e) => setPloPasteText(e.target.value)}
                  placeholder={`PLO1: Kiến thức cơ sở ngành và kỹ thuật\nPLO2: Kỹ năng phân tích và thiết kế hệ thống\nPLO3: Kỹ năng ngoại ngữ và giao tiếp chuyên nghiệp...`}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs font-mono focus:border-indigo-500 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPloInputTab("list")}
                    className="rounded-lg border bg-white px-3 py-1 text-xs text-slate-600"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handlePastePlos}
                    className="rounded-lg bg-indigo-600 px-4 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Áp dụng danh sách PLO vừa dán
                  </button>
                </div>
              </div>
            )}

            {/* BẢNG CHỈNH SỬA DANH SÁCH PLO LINH HOẠT */}
            {ploInputTab === "list" && (
              <div className="overflow-x-auto rounded-lg border border-slate-200 max-h-[260px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600 sticky top-0 border-b">
                    <tr>
                      <th className="px-3 py-2 w-12 text-center">#</th>
                      <th className="px-3 py-2 w-28">Mã PLO *</th>
                      <th className="px-3 py-2 min-w-[320px]">Mô tả Chuẩn đầu ra (PLO) *</th>
                      <th className="px-3 py-2 w-28 text-center">Ngưỡng đạt (%)</th>
                      <th className="px-3 py-2 w-16 text-center">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {plos.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          <p className="font-semibold text-xs text-slate-600">Chưa có Chuẩn đầu ra PLO nào cho ngành này.</p>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Bấm <strong>[+ Thêm PLO]</strong> để thêm từng dòng, <strong>[Nhập Excel PLO]</strong> hoặc <strong>[Dán nhanh từ Word]</strong> đề cương ngành.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      plos.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-3 py-1.5 text-center text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-1.5">
                          <input
                            type="text"
                            value={p.code}
                            onChange={(e) => updatePlo(p.id, "code", e.target.value.toUpperCase())}
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-bold text-blue-700 uppercase focus:border-blue-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <input
                            type="text"
                            value={p.desc}
                            placeholder="Nhập nội dung Chuẩn đầu ra PLO..."
                            onChange={(e) => updatePlo(p.id, "desc", e.target.value)}
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={p.target}
                            onChange={(e) => updatePlo(p.id, "target", Number(e.target.value))}
                            className="w-16 text-center rounded border border-slate-300 px-2 py-1 text-xs font-semibold focus:border-blue-500 focus:outline-none"
                          />
                        </td>
                        <td className="px-3 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removePlo(p.id)}
                            className="text-slate-400 hover:text-red-600 transition p-1"
                            title="Xóa PLO này"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* MỤC 3: SMART WEB-GRID MÔN HỌC & MA TRẬN ĐỘNG (TỰ ĐỘNG THÍCH ỨNG THEO DANH SÁCH PLO TRÊN) */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden space-y-4 p-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
                  <Layers size={16} className="text-blue-600" />
                  3. Danh mục Học phần (Môn học) & Ma trận Đóng góp PLO ({courses.length} môn)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bảng ma trận tự động hiển thị <strong>{plos.length} cột PLO</strong> tương ứng với ngành. Click vào từng ô để chọn mức đóng góp:{" "}
                  <span className="text-amber-700 font-semibold">1: I (Intro)</span> ·{" "}
                  <span className="text-blue-700 font-semibold">2: R (Reinforce)</span> ·{" "}
                  <span className="text-emerald-700 font-semibold">3: M (Mastery)</span>.
                </p>
              </div>

              {/* Các công cụ nạp Học phần y chang mục PLO */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSuggestCourses}
                  disabled={!majorName.trim() && !ctdtName.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50 transition"
                  title="Tự động gợi ý danh sách học phần theo Tên ngành đã nhập"
                >
                  <Sparkles size={13} />
                  ✨ Gợi ý Học phần theo ngành
                </button>

                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition">
                  <FileSpreadsheet size={13} className="text-emerald-600" />
                  Nhập Excel Học phần
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) handleImportCourseExcel(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setCourseInputTab(courseInputTab === "paste" ? "list" : "paste")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition"
                >
                  <FileText size={13} />
                  {courseInputTab === "paste" ? "Quay lại danh sách" : "Dán nhanh từ Word"}
                </button>

                <button
                  type="button"
                  onClick={autoSuggestMatrix}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
                  title="Tự động gợi ý ma trận theo các PLO hiện có"
                >
                  <Wand2 size={13} />
                  Gợi ý ma trận
                </button>

                <button
                  type="button"
                  onClick={addCourseRow}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition"
                >
                  <Plus size={13} />
                  Thêm học phần
                </button>

                <button
                  type="button"
                  onClick={() => addMultipleCourseRows(5)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  <Plus size={13} />
                  Thêm 5 dòng
                </button>

                {courses.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllCourses}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 transition"
                    title="Xóa toàn bộ học phần để nhập lại từ đầu"
                  >
                    <Trash2 size={13} />
                    Xóa hết
                  </button>
                )}
              </div>
            </div>

            {suggestedCoursesForMajor && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 rounded-lg bg-blue-50/80 border border-blue-200/80 px-3.5 py-2.5 text-xs text-blue-950">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-blue-600 shrink-0" />
                  <span>
                    Đã gợi ý <strong>{courses.length} Học phần</strong> cho ngành <strong>&ldquo;{suggestedCoursesForMajor}&rdquo;</strong>.
                    <span className="text-slate-600 ml-1">
                      Môn nào phù hợp thì giữ lại (có thể sửa trực tiếp), môn nào không cần thì bấm biểu tượng thùng rác 🗑️ bên phải để xóa.
                    </span>
                  </span>
                </div>
              </div>
            )}

            {/* TAB DÁN NHANH HỌC PHẦN TỪ WORD / EXCEL */}
            {courseInputTab === "paste" && (
              <div className="rounded-lg bg-blue-50/60 p-4 border border-blue-100 space-y-3">
                <p className="text-xs text-slate-700">
                  Dán danh sách học phần từ Word/Excel (Mỗi dòng 1 môn: <code>INT101: Nhập môn CNTT (3 TC, HK1)</code> hoặc copy bảng cột <code>Mã môn [Tab] Tên môn [Tab] Số TC [Tab] Học kỳ</code>):
                </p>
                <textarea
                  rows={5}
                  value={coursePasteText}
                  onChange={(e) => setCoursePasteText(e.target.value)}
                  placeholder={`INT101: Nhập môn Công nghệ thông tin (3 TC, HK1)\nINT102: Cơ sở lập trình (4 TC, HK1)\nINT201\tCấu trúc dữ liệu và giải thuật\t4\t2`}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs font-mono focus:border-blue-500 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCourseInputTab("list")}
                    className="rounded-lg border bg-white px-3 py-1 text-xs text-slate-600"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handlePasteCourses}
                    className="rounded-lg bg-blue-600 px-4 py-1 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Áp dụng danh sách Học phần vừa dán
                  </button>
                </div>
              </div>
            )}

            {/* BẢNG WEB-GRID TỰ ĐỘNG THAY ĐỔI CỘT THEO PLO */}
            {courseInputTab === "list" && (
              <div className="overflow-x-auto rounded-lg border border-slate-200 max-h-[460px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 font-semibold text-slate-700 sticky top-0 border-b z-10">
                    <tr>
                      <th className="px-3 py-2.5 w-10 text-center">#</th>
                      <th className="px-3 py-2.5 w-20">Học kỳ</th>
                      <th className="px-3 py-2.5 min-w-[110px]">Mã môn *</th>
                      <th className="px-3 py-2.5 min-w-[200px]">Tên học phần *</th>
                      <th className="px-3 py-2.5 w-16 text-center">Số TC</th>
                      <th className="px-3 py-2.5 min-w-[100px]">Mã CLO</th>

                      {/* RENDER ĐỘNG TẤT CẢ CÁC CỘT PLO CỦA NGÀNH */}
                      {plos.length === 0 ? (
                        <th className="px-3 py-2.5 text-center text-slate-400 italic font-normal border-l border-slate-200">
                          (Chưa có cột PLO nào - Vui lòng thêm PLO ở Mục 2 phía trên)
                        </th>
                      ) : (
                        plos.map((p) => (
                          <th
                            key={p.id}
                            className="px-2 py-2.5 min-w-[40px] text-center font-bold text-blue-900 border-l border-slate-200"
                            title={`${p.code}: ${p.desc}`}
                          >
                            {p.code}
                          </th>
                        ))
                      )}
                      <th className="px-3 py-2.5 w-12 text-center border-l">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {courses.length === 0 ? (
                      <tr>
                        <td colSpan={7 + (plos.length || 1)} className="px-4 py-8 text-center text-slate-400">
                          <p className="font-semibold text-xs text-slate-600">Chưa có Học phần nào trong chương trình đào tạo.</p>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Bấm <strong>[+ Thêm học phần]</strong>, <strong>[Nhập Excel Học phần]</strong>, <strong>[Dán nhanh từ Word]</strong> hoặc <strong>[✨ Gợi ý Học phần theo ngành]</strong>.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      courses.map((row, idx) => (
                        <tr key={row.id} className="hover:bg-slate-50/80 transition">
                          <td className="px-3 py-2 text-center text-slate-400 font-mono">{idx + 1}</td>
                          <td className="px-2 py-1.5">
                            <select
                              value={row.semester}
                              onChange={(e) => updateCourseRow(row.id, "semester", Number(e.target.value))}
                              className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs focus:border-blue-500 focus:outline-none"
                            >
                              {Array.from({ length: 9 }, (_, i) => (
                                <option key={i + 1} value={i + 1}>
                                  HK {i + 1}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              placeholder="Mã MH"
                              value={row.code}
                              onChange={(e) => updateCourseRow(row.id, "code", e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold uppercase focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              placeholder="Tên học phần..."
                              value={row.name}
                              onChange={(e) => updateCourseRow(row.id, "name", e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <input
                              type="number"
                              min={1}
                              max={15}
                              value={row.credits}
                              onChange={(e) => updateCourseRow(row.id, "credits", Number(e.target.value))}
                              className="w-12 text-center rounded border border-slate-300 px-1 py-1 text-xs font-semibold focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              placeholder="CLO1, CLO2"
                              value={row.clos}
                              onChange={(e) => updateCourseRow(row.id, "clos", e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs uppercase focus:border-blue-500 focus:outline-none"
                            />
                          </td>

                          {/* CÁC Ô TÍCH CHỌN MỨC ĐỘ PLO ĐỘNG (1, 2, 3) */}
                          {plos.map((p) => {
                            const ploKey = p.code.trim().toUpperCase();
                            const level = row.ploLevels[p.code] || row.ploLevels[ploKey] || 0;
                            let cellClass = "bg-white text-slate-300 border-slate-200 hover:border-blue-400";
                            if (level === 1) cellClass = "bg-amber-100 text-amber-800 font-bold border-amber-300";
                            if (level === 2) cellClass = "bg-blue-100 text-blue-800 font-bold border-blue-400";
                            if (level === 3) cellClass = "bg-emerald-600 text-white font-bold border-emerald-700";

                            return (
                              <td key={p.id} className="px-1 py-1.5 text-center border-l border-slate-100">
                                <button
                                  type="button"
                                  onClick={() => togglePloLevel(row.id, p.code)}
                                  className={`h-7 w-7 rounded border text-[11px] transition-all flex items-center justify-center mx-auto ${cellClass}`}
                                  title={`${p.code}: Mức ${level === 0 ? "Chưa chọn (Click để chọn 1)" : level}`}
                                >
                                  {level === 0 ? "-" : level}
                                </button>
                              </td>
                            );
                          })}

                          <td className="px-2 py-1.5 text-center border-l">
                            <button
                              type="button"
                              onClick={() => removeCourseRow(row.id)}
                              className="text-slate-400 hover:text-red-600 p-1 transition"
                              title="Xóa môn học này"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center text-xs text-slate-500 pt-1 gap-2">
              <span>
                Đang có <strong>{courses.length}</strong> học phần. Tổng số tín chỉ:{" "}
                <strong>{courses.reduce((sum, c) => sum + (Number(c.credits) || 0), 0)} TC</strong>.
                {importedMatrixRows.length > 0 && (
                  <span className="ml-2 inline-flex items-center rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                    Giữ nguyên {importedMatrixRows.length} liên kết CLO-PLO chi tiết từ Excel
                  </span>
                )}
              </span>
              <span className="text-[11px] italic">
                * Click liên tiếp vào ô PLO: 1 (I) $\rightarrow$ 2 (R) $\rightarrow$ 3 (M) $\rightarrow$ Bỏ chọn.
              </span>
            </div>
          </div>

          {/* MỤC 4: CHUẨN ĐẦU RA HỌC PHẦN (CLO) - NHẬP EXCEL / DÁN TỪ WORD / CHỈNH SỬA CHI TIẾT */}
          <div className="rounded-xl border border-emerald-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-2">
                  <BookOpen size={16} className="text-emerald-600" />
                  4. Chuẩn đầu ra Học phần (CLO) ({cloItems.length} CLO chi tiết)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nhập file Excel CLO (cột <code>MaHocPhan</code>, <code>MaCLO</code>, <code>MoTaCLO</code>) để gắn mô tả chi tiết cho từng CLO và tự động đồng bộ lên bảng Học phần.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer transition">
                  <FileSpreadsheet size={13} className="text-emerald-700" />
                  Nhập Excel CLO
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) handleImportCloExcel(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setCloInputTab(cloInputTab === "paste" ? "list" : "paste")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition"
                >
                  <FileText size={13} />
                  {cloInputTab === "paste" ? "Quay lại danh sách" : "Dán nhanh từ Word"}
                </button>

                <button
                  type="button"
                  onClick={addCloItem}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                >
                  <Plus size={13} />
                  Thêm CLO
                </button>

                {cloItems.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllClos}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 transition"
                    title="Xóa toàn bộ danh sách CLO chi tiết"
                  >
                    <Trash2 size={13} />
                    Xóa hết
                  </button>
                )}
              </div>
            </div>

            {cloInputTab === "paste" && (
              <div className="rounded-lg bg-emerald-50/60 p-4 border border-emerald-100 space-y-3">
                <p className="text-xs text-slate-700">
                  Dán danh sách CLO từ Word/Excel (Mỗi dòng 1 CLO, ví dụ: <code>INT101 | CLO1 | Hiểu kiến thức nền tảng...</code> hoặc <code>INT101 [Tab] CLO1 [Tab] Mô tả CLO</code>):
                </p>
                <textarea
                  rows={4}
                  value={cloPasteText}
                  onChange={(e) => setCloPasteText(e.target.value)}
                  placeholder={`INT101 | CLO1 | Trình bày được kiến thức nền tảng về hệ thống máy tính\nINT101 | CLO2 | Phân tích và giải quyết bài toán cơ bản`}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-xs font-mono focus:border-emerald-500 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCloInputTab("list")}
                    className="rounded-lg border bg-white px-3 py-1 text-xs text-slate-600"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handlePasteClos}
                    className="rounded-lg bg-emerald-600 px-4 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Áp dụng danh sách CLO vừa dán
                  </button>
                </div>
              </div>
            )}

            {cloInputTab === "list" && (
              <div className="overflow-x-auto rounded-lg border border-slate-200 max-h-[260px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600 sticky top-0 border-b">
                    <tr>
                      <th className="px-3 py-2 w-12 text-center">#</th>
                      <th className="px-3 py-2 w-32">Mã Học phần *</th>
                      <th className="px-3 py-2 w-28">Mã CLO *</th>
                      <th className="px-3 py-2 min-w-[320px]">Mô tả Chuẩn đầu ra Học phần (CLO) *</th>
                      <th className="px-3 py-2 w-16 text-center">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {cloItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                          <p className="font-semibold text-xs text-slate-600">
                            Chưa nhập mô tả CLO chi tiết (hệ thống sẽ tự sinh mô tả mặc định theo cột Mã CLO ở Mục 3).
                          </p>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Bấm <strong>[Nhập Excel CLO]</strong>, <strong>[Dán nhanh từ Word]</strong> hoặc <strong>[+ Thêm CLO]</strong> nếu muốn nhập mô tả CLO chi tiết.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      cloItems.map((item, idx) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="px-3 py-1.5 text-center text-slate-400">{idx + 1}</td>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              value={item.courseCode}
                              placeholder="VD: INT101"
                              onChange={(e) => updateCloItem(item.id, "courseCode", e.target.value.toUpperCase())}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold uppercase focus:border-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              value={item.code}
                              placeholder="CLO1"
                              onChange={(e) => updateCloItem(item.id, "code", e.target.value.toUpperCase())}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-bold text-emerald-700 uppercase focus:border-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              value={item.desc}
                              placeholder="Nhập mô tả chuẩn đầu ra CLO..."
                              onChange={(e) => updateCloItem(item.id, "desc", e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                            />
                          </td>
                          <td className="px-3 py-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => removeCloItem(item.id)}
                              className="text-slate-400 hover:text-red-600 transition p-1"
                              title="Xóa CLO này"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t bg-white p-4 md:px-6 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-700 to-indigo-700 px-6 py-2.5 text-xs font-bold text-white shadow-md hover:from-blue-800 hover:to-indigo-800 disabled:opacity-50 transition"
          >
            <Save size={16} />
            {saving ? "Đang lưu CTĐT vào cơ sở dữ liệu..." : "Hoàn tất & Lưu CTĐT mới"}
          </button>
        </div>
      </div>
    </div>
  );
}
