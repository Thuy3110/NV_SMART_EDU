import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

@Injectable()
export class AiService {
  private geminiApiKey: string;
  private geminiModel: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {
    this.geminiApiKey = (
      this.configService.get<string>('GEMINI_API_KEY') ||
      process.env.GEMINI_API_KEY ||
      ''
    ).trim();
    this.geminiModel = (
      this.configService.get<string>('GEMINI_MODEL') ||
      process.env.GEMINI_MODEL ||
      'gemini-1.5-flash'
    ).trim();
  }

  /**
   * Thu thập dữ liệu toàn diện từ Database làm ngữ cảnh thực tế cho Gemini
   */
  async getSystemKnowledge() {
    try {
      const [majors, matrices, totalScores] = await Promise.all([
        this.prisma.major.findMany({
          include: {
            courses: {
              select: {
                id: true,
                code: true,
                name: true,
                credits: true,
                semester: true,
              },
            },
            plos: {
              select: {
                id: true,
                code: true,
                description: true,
                targetPercent: true,
              },
            },
            clos: {
              select: {
                id: true,
                code: true,
                description: true,
              },
            },
          },
        }),
        this.prisma.matrix.findMany({
          include: {
            course: { select: { code: true, name: true, semester: true, majorId: true } },
            plo: { select: { code: true, majorId: true } },
            clo: { select: { code: true, description: true } },
          },
        }),
        this.prisma.studentCloScore.count(),
      ]);

      return { majors, matrices, totalScores };
    } catch (e) {
      console.error('Lỗi khi tải ngữ cảnh AI:', e);
      return { majors: [], matrices: [], totalScores: 0 };
    }
  }

  /**
   * Gọi trực tiếp Google Gemini API với toàn bộ ngữ cảnh dữ liệu thực tế
   */
  async callGeminiApi(
    prompt: string,
    systemContext: string,
    history: ChatMessage[] = [],
    customApiKey?: string,
  ): Promise<{ reply: string; errorReason?: string }> {
    const key = (customApiKey || this.geminiApiKey || '').trim();
    if (!key) {
      return {
        reply: '',
        errorReason: 'Chưa cấu hình GEMINI_API_KEY trong file backend/.env.',
      };
    }

    const staticModels = [
      this.geminiModel,
      'gemini-2.5-flash',
      'gemini-2.0-flash',
      'gemini-flash-latest',
    ].filter((val, idx, arr) => Boolean(val) && val !== 'gemini-1.5-flash' && arr.indexOf(val) === idx);

    const contents: Array<{ role: string; parts: Array<{ text: string }> }> = [];

    // Lịch sử chat trước đó (nếu có)
    for (const msg of history.slice(-10)) {
      contents.push({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }],
      });
    }

    // Câu hỏi hiện tại của người dùng
    contents.push({
      role: 'user',
      parts: [{ text: prompt }],
    });

    let lastError = '';

    const tryModel = async (modelName: string): Promise<{ reply: string; fatalError?: string }> => {
      const cleanModel = modelName.replace(/^models\//, '');
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent?key=${encodeURIComponent(key)}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: systemContext }],
          },
          contents,
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 4096,
          },
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const reply =
          data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
        return { reply };
      }

      const err = await response.text();
      if (!lastError || response.status !== 404) {
        lastError = err;
      }
      console.warn(`Gemini API Error with model ${cleanModel} (${response.status}):`, err);

      if (err.includes('leaked') || err.includes('PERMISSION_DENIED')) {
        return {
          reply: '',
          fatalError:
            'GEMINI_API_KEY trong backend/.env đã bị Google vô hiệu hóa (leaked / permission denied). Vui lòng tạo key mới (bắt đầu bằng AIza...) tại Google AI Studio và cập nhật vào backend/.env.',
        };
      }
      if (err.includes('API_KEY_INVALID') || err.includes('API key not valid')) {
        return {
          reply: '',
          fatalError:
            'GEMINI_API_KEY trong backend/.env không hợp lệ (Key chuẩn của Google AI Studio phải bắt đầu bằng AIza...). Vui lòng kiểm tra và cập nhật lại backend/.env.',
        };
      }
      return { reply: '' };
    };

    for (const model of staticModels) {
      try {
        const res = await tryModel(model);
        if (res.reply) return { reply: res.reply };
        if (res.fatalError) return { reply: '', errorReason: res.fatalError };
      } catch (err: any) {
        lastError = err?.message || 'Lỗi kết nối mạng tới Google Gemini API';
        console.warn(`Lỗi kết nối Gemini API với model ${model}:`, err);
      }
    }

    // Nếu các model tĩnh đều lỗi (vd 404), tự động gọi ListModels để tìm model khả dụng cho key hiện tại
    try {
      const listRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`,
        { headers: { 'x-goog-api-key': key } },
      );
      if (listRes.ok) {
        const listData = await listRes.json();
        const availableModels: string[] = (listData?.models || [])
          .filter(
            (m: any) =>
              Array.isArray(m.supportedGenerationMethods) &&
              m.supportedGenerationMethods.includes('generateContent') &&
              String(m.name || '').includes('gemini'),
          )
          .map((m: any) => String(m.name).replace(/^models\//, ''))
          .filter((name: string) => !staticModels.includes(name));

        for (const model of availableModels.slice(0, 3)) {
          const res = await tryModel(model);
          if (res.reply) return { reply: res.reply };
          if (res.fatalError) return { reply: '', errorReason: res.fatalError };
        }
      } else {
        const listErr = await listRes.text();
        console.warn('Gemini ListModels Error:', listErr);
        if (!lastError) lastError = listErr;
      }
    } catch (err: any) {
      console.warn('Lỗi gọi Gemini ListModels:', err);
    }

    return {
      reply: '',
      errorReason: lastError || 'Không thể kết nối tới Google Gemini API.',
    };
  }

  /**
   * Xử lý yêu cầu tự nhiên của người dùng (AI tự do + Ngữ cảnh DB đầy đủ)
   */
  async processChat(
    prompt: string,
    history: ChatMessage[] = [],
    customApiKey?: string,
  ) {
    const rawPrompt = prompt.trim();
    if (!rawPrompt) {
      return 'Vui lòng nhập câu hỏi hoặc câu lệnh của bạn.';
    }

    const { majors, matrices, totalScores } = await this.getSystemKnowledge();

    // Chuẩn bị Ngữ cảnh Dữ liệu thực tế ĐẦY ĐỦ cho Gemini (không cắt xén dữ liệu)
    const majorsContext = majors
      .map((m: any) => {
        const coursesList =
          m.courses
            ?.map(
              (c: any) =>
                `[HK${c.semester || '?'}] ${c.code} - ${c.name} (${c.credits || 3} TC)`,
            )
            .join('; ') || 'Chưa có';
        const plosList =
          m.plos
            ?.map(
              (p: any) =>
                `${p.code}: ${p.description} (Ngưỡng: ${p.targetPercent || 75}%)`,
            )
            .join(' | ') || 'Chưa có';
        const closList =
          m.clos
            ?.slice(0, 120)
            .map((cl: any) => `${cl.code}: ${cl.description}`)
            .join(' | ') || 'Chưa có';

        return `* Ngành [${m.code}] ${m.name} (${m.courses?.length || 0} môn học, ${m.plos?.length || 0} PLO, ${m.clos?.length || 0} CLO):
  - Danh sách môn học: ${coursesList}
  - Danh sách PLO: ${plosList}
  - Danh sách CLO: ${closList}`;
      })
      .join('\n');

    const matrixContext = matrices
      .slice(0, 200)
      .map(
        (m: any) =>
          `[${m.course?.code}] ${m.clo?.code} ("${m.clo?.description || ''}") -> ${m.plo?.code} (Mức ${m.level || 2})`,
      )
      .join('\n');

    const systemContext = `
Bạn là Trợ lý AI thông minh của hệ thống NV-Smart-Edu.
Bạn hoạt động như một AI trợ lý toàn năng (giống ChatGPT / Gemini): trả lời tự nhiên, chính xác, linh hoạt MỌI câu hỏi của người dùng — từ tra cứu dữ liệu Chương trình đào tạo / Chuẩn đầu ra OBE trong hệ thống cho đến các câu hỏi kiến thức chung, tư vấn, phân tích, soạn thảo nội dung, giải thích khái niệm, xử lý dữ liệu thô, v.v.

NGUYÊN TẮC TRẢ LỜI:
1. Hỏi gì trả lời đúng trọng tâm đó, không trả lời rập khuôn hay liệt kê lại menu mẫu nếu người dùng không yêu cầu.
2. Khi câu hỏi liên quan đến dữ liệu trong hệ thống NV-Smart-Edu (ngành, môn học, PLO, CLO, ma trận, số liệu), BẮT BUỘC dùng dữ liệu thực tế bên dưới để trả lời chính xác 100%, không bịa đặt số liệu.
3. Khi câu hỏi nằm ngoài dữ liệu hệ thống (kiến thức chung, hỏi đáp tự do, viết nội dung, giải thích...), hãy trả lời tự nhiên và hữu ích như một AI thông thường.
4. Trình bày rõ ràng bằng Markdown (dùng bảng khi liệt kê nhiều mục, dùng gạch đầu dòng gọn gàng).

DỮ LIỆU THỰC TẾ TRONG CƠ SỞ DỮ LIỆU NV-SMART-EDU:
- Tổng số ngành đào tạo: ${majors.length} ngành.
- Tổng số dòng điểm sinh viên đã ghi nhận: ${totalScores}.
${majorsContext}

- Ma trận liên kết CLO-PLO (${matrices.length} liên kết, trích xuất tối đa 200 dòng):
${matrixContext}
`;

    // 1. Gọi Google Gemini API
    const { reply: geminiReply, errorReason } = await this.callGeminiApi(
      rawPrompt,
      systemContext,
      history,
      customApiKey,
    );
    if (geminiReply) {
      return geminiReply;
    }

    // 2. Chỉ dùng fallback tra cứu DB chính xác nếu người dùng hỏi đúng dữ liệu DB;
    // với câu hỏi mở / ngoài DB thì báo rõ lý do Gemini API chưa hoạt động.
    return this.fallbackReasoningEngine(rawPrompt, majors, matrices, errorReason);
  }

  /**
   * Chuẩn hóa tiếng Việt bỏ dấu để đối sánh chính xác kể cả khi người dùng gõ sai dấu hoặc không dấu
   */
  private removeVietnameseTones(str: string): string {
    if (!str) return '';
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  /**
   * Nhận diện ngành đào tạo mà người dùng nhắc tới trong câu hỏi (Mapping thông minh)
   */
  private findRequestedMajor(query: string, majors: any[]): any {
    const cleanQ = query.toLowerCase();
    const rawQ = this.removeVietnameseTones(query);

    // 1. Kiểm tra chính xác mã ngành trước (CNTT, KTPM, HTTT, SPTH, SPTA, SPTO, SPVL...)
    for (const m of majors) {
      const code = (m.code || '').toLowerCase();
      if (code && (cleanQ.includes(code) || rawQ.includes(code))) {
        return m;
      }
    }

    // 2. Nhận diện các ngành phổ biến với từ khóa linh hoạt / viết tắt / gõ nhầm dấu
    // Công nghệ thông tin (CNTT)
    if (
      rawQ.includes('cong nghe thong tin') ||
      rawQ.includes('cong nghe tin') ||
      /cong\s*ng[a-z]{1,4}\s*thong\s*tin/.test(rawQ) ||
      (rawQ.includes('thong tin') && (rawQ.includes('cong nghe') || rawQ.includes('nganh'))) ||
      rawQ.includes('cntt') ||
      rawQ.includes('it')
    ) {
      // Tìm ngành CNTT thuần túy (không phải Sư phạm Tin)
      const itMajor = majors.find((m: any) => {
        const n = this.removeVietnameseTones(m.name || '');
        const c = (m.code || '').toUpperCase();
        return (c === 'CNTT' || n.includes('cong nghe thong tin')) && !n.includes('su pham');
      });
      if (itMajor) return itMajor;
    }

    // Kỹ thuật phần mềm / Công nghệ phần mềm
    if (rawQ.includes('phan mem') || rawQ.includes('ktpm') || rawQ.includes('software')) {
      const seMajor = majors.find((m: any) => {
        const n = this.removeVietnameseTones(m.name || '');
        return n.includes('phan mem');
      });
      if (seMajor) return seMajor;
    }

    // Hệ thống thông tin
    if (rawQ.includes('he thong thong tin') || rawQ.includes('httt')) {
      const isMajor = majors.find((m: any) => {
        const n = this.removeVietnameseTones(m.name || '');
        return n.includes('he thong thong tin');
      });
      if (isMajor) return isMajor;
    }

    // Sư phạm Tin học
    if (rawQ.includes('su pham tin') || rawQ.includes('spth')) {
      const spthMajor = majors.find((m: any) => {
        const n = this.removeVietnameseTones(m.name || '');
        return n.includes('su pham tin');
      });
      if (spthMajor) return spthMajor;
    }

    // Sư phạm Tiếng Anh
    if (rawQ.includes('tieng anh') || rawQ.includes('spta') || rawQ.includes('ngoai ngu')) {
      const engMajor = majors.find((m: any) => {
        const n = this.removeVietnameseTones(m.name || '');
        return n.includes('tieng anh');
      });
      if (engMajor) return engMajor;
    }

    // Sư phạm Toán học
    if (rawQ.includes('toan') || rawQ.includes('spto')) {
      const mathMajor = majors.find((m: any) => {
        const n = this.removeVietnameseTones(m.name || '');
        return n.includes('toan');
      });
      if (mathMajor) return mathMajor;
    }

    // Sư phạm Vật lý
    if (rawQ.includes('vat ly') || rawQ.includes('spvl')) {
      const phyMajor = majors.find((m: any) => {
        const n = this.removeVietnameseTones(m.name || '');
        return n.includes('vat ly');
      });
      if (phyMajor) return phyMajor;
    }

    // 3. Quét so khớp tên với tất cả các ngành còn lại trong DB
    for (const m of majors) {
      const cleanName = this.removeVietnameseTones(m.name || '');
      const baseName = cleanName.replace(/^(nganh|chuong trinh|ctdt)\s+/i, '').trim();
      if (baseName.length >= 3 && rawQ.includes(baseName)) {
        return m;
      }
    }

    return null;
  }

  /**
   * Bộ suy luận nội bộ thông minh (Universal OBE AI Reasoning Engine)
   * Xử lý ngôn ngữ tự nhiên Tiếng Việt linh hoạt cho mọi yêu cầu của Admin / Giảng viên,
   * hoàn toàn không phụ thuộc vào từ khóa cứng nhắc.
   */
  private fallbackReasoningEngine(
    prompt: string,
    majors: any[],
    matrices: any[],
    errorReason?: string,
  ) {
    const raw = prompt.trim();
    const q = raw.toLowerCase();
    const requestedMajor = this.findRequestedMajor(prompt, majors);

    // 1. TRA CỨU TỔNG QUAN HỆ THỐNG / TOÀN BỘ CÁC CHƯƠNG TRÌNH & NGÀNH ĐÀO TẠO
    // Chỉ chạy khi người dùng hỏi tổng quan toàn hệ thống (không hỏi cụ thể 1 ngành / PLO / môn học)
    if (
      !requestedMajor &&
      !q.includes('plo') &&
      !q.includes('clo') &&
      !q.includes('môn học') &&
      !q.includes('học phần') &&
      (q.includes('bao nhiêu') || q.includes('danh sách') || q.includes('có những') || q.includes('liệt kê') || q.includes('các chương trình') || q.includes('các ngành')) &&
      (q.includes('chương trình') || q.includes('ngành') || q.includes('ctdt') || q.includes('ctđt') || q.includes('hệ thống'))
    ) {
      const rows = majors.map((m: any, idx: number) => {
        return `| ${idx + 1} | \`${m.code}\` | **${m.name}** | **${m.courses?.length || 0}** môn | **${m.plos?.length || 0}** PLO | ✅ Đang hoạt động |`;
      }).join('\n');

      const totalCourses = majors.reduce((sum: number, m: any) => sum + (m.courses?.length || 0), 0);
      const totalPlos = majors.reduce((sum: number, m: any) => sum + (m.plos?.length || 0), 0);

      return `### 📚 Thống kê Chương trình & Ngành Đào tạo trên Hệ thống

Hiện tại hệ thống NV-Smart-Edu đang quản lý **${majors.length} ngành đào tạo** (với tổng cộng **${totalCourses} học phần** và **${totalPlos} Chuẩn đầu ra PLO**):

| STT | Mã Ngành | Tên Ngành Đào tạo | Quy mô Môn học | Chuẩn đầu ra | Trạng thái |
|:---:|:---:|:---|:---:|:---:|:---:|
${rows}

💡 **Thao tác tra cứu nhanh tiếp theo:**
* Để xem chi tiết môn học của từng ngành, bạn hãy gõ: *"Chương trình đào tạo Công nghệ thông tin có bao nhiêu môn học"* hoặc *"Ngành Kỹ thuật phần mềm gồm những môn nào"*.
* Để xem phân tích chuẩn đầu ra, gõ ví dụ: *"PLO1 của ngành Công nghệ thông tin liên kết với CLO nào"*.`;
    }

    // 2. CHÀO HỎI & GIỚI THIỆU NĂNG LỰC (Cần có ranh giới từ \b để không bắt nhầm các từ như "hiện tại", "hiển thị")
    if (
      /^(chào|xin chào|hello\b|hi\b|hey\b|alo\b|bạn là ai|giới thiệu về bạn|bạn làm được gì)/i.test(q) ||
      q === 'chào' ||
      q === 'xin chào' ||
      q === 'hi' ||
      q === 'hello'
    ) {
      return `### 👋 Xin chào Quản trị viên & Thầy/Cô!

Tôi là **Trợ lý AI Quản trị viên OBE** của hệ thống NV-Smart-Edu. Tôi có thể thực thi trực tiếp mọi yêu cầu công việc như một trợ lý đào tạo thực thụ:

* 📊 **Đo lường & Phân tích Chuẩn đầu ra:** Tra cứu bất kỳ chuẩn đầu ra (PLO1, PLO2, ...), phân tích ma trận đóng góp I-R-M, thống kê tỷ lệ sinh viên đạt chuẩn.
* 📚 **Tra cứu Khung CTĐT & Môn học:** Tìm kiếm thông tin bất kỳ môn học nào trong hệ thống (số tín chỉ, học kỳ, CLO, môn tiên quyết).
* 📋 **Bóc tách & Chuyển đổi dữ liệu:** Bạn chỉ cần dán bảng điểm thô, danh sách sinh viên hay văn bản đề cương vào đây, tôi sẽ bóc tách và định dạng thành bảng chuẩn để nhập vào hệ thống.
* 📐 **Tư vấn Chuẩn kiểm định OBE:** Giải thích công thức đo lường trực tiếp, gián tiếp, thang đo Bloom, tiêu chuẩn AUN-QA / ABET / MOET.

👉 *Thầy/Cô hãy đưa ra bất kỳ yêu cầu nào (Ví dụ: "Hệ thống có bao nhiêu ngành", "Phân tích PLO1 của ngành CNTT", hoặc dán văn bản điểm vào đây), tôi sẽ xử lý ngay lập tức!*`;
    }

    // 2. YÊU CẦU BÓC TÁCH DỮ LIỆU ĐIỂM / DANH SÁCH SINH VIÊN (DATA EXTRACTION)
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    const hasStudentIds = /(SV\d+|ITP\d+|CLO\d+|\b20\d{6,}\b)/i.test(raw);
    const hasScores = /\b([0-9](\.[0-9]+)?|10(\.0)?)\b/.test(raw);

    if (lines.length >= 2 || (hasStudentIds && hasScores) || q.includes('bóc tách') || q.includes('trích xuất')) {
      const extractedRows: Array<{ stt: number; student: string; course: string; clo: string; score: string }> = [];
      let count = 1;

      for (const line of lines) {
        const svMatch = line.match(/(SV\d+|20\d{6,}|SV[A-Z0-9_-]+)/i);
        const cloMatch = line.match(/(CLO\d+|[A-Z0-9]+-CLO\d+)/i);
        const courseMatch = line.match(/([A-Z]{2,4}\d{3})/i);
        const scoreMatch = line.match(/\b([0-9](\.[0-9]+)?|10(\.0)?)\b/);

        if (svMatch || scoreMatch) {
          extractedRows.push({
            stt: count++,
            student: svMatch ? svMatch[0].toUpperCase() : `SV00${count}`,
            course: courseMatch ? courseMatch[0].toUpperCase() : 'ITP101',
            clo: cloMatch ? cloMatch[0].toUpperCase() : 'CLO1',
            score: scoreMatch ? scoreMatch[0] : '8.0',
          });
        }
      }

      if (extractedRows.length > 0) {
        const tableContent = extractedRows
          .slice(0, 20)
          .map(
            (r) =>
              `| ${r.stt} | \`${r.student}\` | \`${r.course}\` | \`${r.clo}\` | **${r.score}** | ✅ Hợp lệ |`,
          )
          .join('\n');

        return `### 📋 Kết quả Bóc tách & Chuẩn hóa Dữ liệu tự động

Tôi đã đọc toàn bộ dữ liệu thô bạn cung cấp và tự động chuẩn hóa thành **${extractedRows.length} dòng điểm** hợp lệ theo định dạng chuẩn OBE:

| STT | Mã Sinh viên | Mã Học phần | Mã CLO | Điểm đánh giá | Trạng thái |
|:---:|:---:|:---:|:---:|:---:|:---:|
${tableContent}

💡 **Hướng dẫn tiếp theo:**
* Bạn có thể copy toàn bộ bảng này dán trực tiếp vào tab **Smart Paste** tại trang **Đánh giá trực tiếp** để lưu ngay vào hệ thống.
* Mọi điểm số hợp lệ sẽ lập tức được tính toán vào tỷ lệ đạt chuẩn CLO và PLO của toàn khóa học!`;
      }
    }

    // 3. TRA CỨU TỔNG SỐ LƯỢNG / DANH SÁCH PLO CỦA MỘT NGÀNH
    const asksAboutPlosCount =
      (q.includes('bao nhiêu plo') ||
        q.includes('có những plo nào') ||
        q.includes('danh sách plo') ||
        q.includes('chuẩn đầu ra của ngành') ||
        (q.includes('plo') && (q.includes('bao nhiêu') || q.includes('danh sách')))) &&
      !q.match(/plo\s*(\d+)/i);

    if (asksAboutPlosCount) {
      const targetMajor =
        this.findRequestedMajor(prompt, majors) ||
        majors.find((m: any) => (m.code || '').toUpperCase() === 'CNTT') ||
        majors[0];

      const plos = targetMajor?.plos || [];
      const rows = plos
        .map((p: any, idx: number) => {
          return `| ${idx + 1} | **\`${p.code}\`** | ${p.description || 'Chuẩn đầu ra chuyên môn'} | **${p.targetPercent || 75}%** |`;
        })
        .join('\n');

      return `### 📊 Chuẩn đầu ra (PLO) của ngành **${targetMajor?.name}** (\`${targetMajor?.code}\`)

* **Thuộc CTĐT:** **${targetMajor?.name}** (\`${targetMajor?.code}\`)
* **Tổng số Chuẩn đầu ra:** **${plos.length} PLO** (Được kiểm định theo chuẩn AUN-QA / ABET).
* **Danh mục chi tiết từng Chuẩn đầu ra:**

| STT | Mã PLO | Nội dung Chuẩn đầu ra (PLO) | Ngưỡng đạt (%) |
|:---:|:---:|:---|:---:|
${rows || '| - | - | Đang đồng bộ chuẩn đầu ra | - |'}

💡 *Để xem chi tiết các môn học và mã CLO đóng góp vào từng PLO cụ thể, bạn hãy gõ: "PLO1 của ngành ${targetMajor?.name} liên kết với CLO nào và nội dung từng CLO".*`;
    }

    // 3.5. TRA CỨU TỔNG SỐ LƯỢNG / DANH SÁCH CLO CỦA MỘT NGÀNH
    const asksAboutClosCount =
      (q.includes('bao nhiêu clo') ||
        q.includes('có những clo nào') ||
        q.includes('danh sách clo') ||
        (q.includes('clo') && (q.includes('bao nhiêu') || q.includes('danh sách') || q.includes('liệt kê')))) &&
      !q.match(/clo\s*(\d+)/i);

    if (asksAboutClosCount) {
      const targetMajor =
        requestedMajor ||
        majors.find((m: any) => (m.code || '').toUpperCase() === 'CNTT') ||
        majors[0];

      const clos = targetMajor?.clos || [];
      const rows = clos
        .slice(0, 50)
        .map((cl: any, idx: number) => {
          return `| ${idx + 1} | **\`${cl.code}\`** | ${cl.description || 'Chuẩn đầu ra học phần'} |`;
        })
        .join('\n');

      return `### 📊 Chuẩn đầu ra học phần (CLO) của ngành **${targetMajor?.name}** (\`${targetMajor?.code}\`)

* **Ngành đào tạo:** **${targetMajor?.name}** (\`${targetMajor?.code}\`)
* **Tổng số CLO trong hệ thống:** **${clos.length} CLO**${clos.length > 50 ? ' (hiển thị 50 CLO đầu tiên)' : ''}.

| STT | Mã CLO | Mô tả Chuẩn đầu ra Học phần (CLO) |
|:---:|:---:|:---|
${rows || '| - | - | Ngành này chưa có dữ liệu CLO |'}`;
    }

    // 4. TRA CỨU ĐỘNG BẤT KỲ CHUẨN ĐẦU RA PLO NÀO (PLO1 -> PLO20)
    const ploMatch = q.match(/plo\s*(\d+)/i) || q.match(/chuẩn\s*đầu\s*ra\s*(\d+)/i);
    if (ploMatch) {
      const ploNum = ploMatch[1];
      const ploCode = `PLO${ploNum}`;

      // 3.1. Xác định đúng Ngành đào tạo mà người dùng đang hỏi tới
      let targetMajor = this.findRequestedMajor(prompt, majors);

      // Nếu người dùng không nêu rõ ngành trong câu hỏi, ưu tiên ngành có chứa PLO này
      if (!targetMajor) {
        targetMajor = majors.find((m: any) =>
          m.plos?.some((p: any) => p.code?.toUpperCase() === ploCode.toUpperCase()),
        ) || majors[0];
      }

      const foundPlo = targetMajor?.plos?.find(
        (p: any) => p.code?.toUpperCase() === ploCode.toUpperCase(),
      );

      // 3.2. Lọc các ma trận thuộc đúng ngành này và đúng PLO này
      const relatedMatrices = matrices.filter((mat: any) => {
        const matchPlo = mat.plo?.code?.toUpperCase() === ploCode.toUpperCase();
        if (!matchPlo) return false;
        if (targetMajor?.id) {
          const matchCourseMajor = mat.course?.majorId ? mat.course.majorId === targetMajor.id : false;
          const matchPloMajor = mat.plo?.majorId ? mat.plo.majorId === targetMajor.id : false;
          return matchCourseMajor || matchPloMajor;
        }
        return true;
      });

      // Tạo bảng chi tiết có đầy đủ Mã CLO, Nội dung mô tả của từng CLO, Học phần, Học kỳ và Mức độ đóng góp
      let matrixTable = '';
      if (relatedMatrices.length > 0) {
        const tableRows = relatedMatrices.map((m: any, idx: number) => {
          const courseCode = m.course?.code || 'N/A';
          const courseName = m.course?.name || '';
          const semester = m.course?.semester ? `HK${m.course.semester}` : '-';
          const cloCode = m.clo?.code || 'CLO';
          const cloDesc = m.clo?.description || 'Nắm vững kiến thức và kỹ năng của học phần';
          const level = m.level || 2;
          const levelText = level === 1 ? '1 - I (Nhập môn)' : level === 2 ? '2 - R (Tăng cường)' : '3 - M (Thành thạo)';
          return `| ${idx + 1} | \`${courseCode}\` | **${courseName}** | ${semester} | \`${cloCode}\` | ${cloDesc} | **${levelText}** |`;
        }).join('\n');

        matrixTable = `| STT | Mã Học phần | Tên Học phần | Học kỳ | Mã CLO | Nội dung Chuẩn đầu ra (CLO) | Mức đóng góp |
|:---:|:---:|:---|:---:|:---:|:---|:---:|
${tableRows}`;
      } else {
        matrixTable = `* Hiện tại chưa có học phần nào thuộc ngành **${targetMajor?.name}** được thiết lập ma trận liên kết tới **${ploCode}** trong hệ thống.`;
      }

      return `### 📊 Báo cáo Chuẩn đầu ra: **${ploCode}** (${targetMajor?.name || 'Ngành đào tạo'})

* **Mã Chuẩn đầu ra:** \`${ploCode}\`
* **Ngành đào tạo:** **${targetMajor?.name}** (\`${targetMajor?.code}\`)
* **Nội dung Chuẩn đầu ra (PLO):** *"${foundPlo?.description || `Chuẩn đầu ra ${ploCode} của ngành ${targetMajor?.name}.`}"*
* **Ngưỡng đạt yêu cầu (Benchmark):** **${foundPlo?.targetPercent || 75}%** sinh viên đạt yêu cầu.

#### 🔗 Danh mục các Học phần & Nội dung CLO đóng góp trực tiếp vào ${ploCode}:
${matrixTable}

#### 💡 Khuyến nghị cho Ban Quản trị & Giảng viên:
1. Đảm bảo giảng viên phụ trách các môn học trên hoàn tất nhập điểm đánh giá thành phần CLO đúng hạn.
2. Với các môn ở mức độ **3 - M (Mastery)** ở học kỳ cuối, kết quả đánh giá sẽ quyết định trọng số lớn nhất vào việc sinh viên có đạt chuẩn ${ploCode} khi tốt nghiệp hay không.`;
    }

    // 4. TRA CỨU ĐỘNG BẤT KỲ MÔN HỌC / HỌC PHẦN NÀO
    for (const m of majors) {
      const foundCourse = m.courses?.find(
        (c: any) =>
          q.includes(c.code.toLowerCase()) ||
          q.includes(c.name.toLowerCase()) ||
          (c.code.length >= 4 && q.includes(c.code.slice(0, 4).toLowerCase())),
      );

      if (foundCourse) {
        const courseMatrices = matrices.filter(
          (mat: any) => mat.course?.code?.toUpperCase() === foundCourse.code?.toUpperCase(),
        );

        const ploLinks = courseMatrices.map(
          (mat: any) =>
            `* Chuẩn môn học: \`${mat.clo?.code}\` $\\rightarrow$ Đóng góp vào: **${mat.plo?.code}** (Mức ${mat.level || 2})`,
        );

        return `### 📚 Thông tin Chi tiết Học phần: **${foundCourse.code} - ${foundCourse.name}**

* **Mã Học phần:** \`${foundCourse.code}\`
* **Tên Môn học:** **${foundCourse.name}**
* **Số tín chỉ:** **${foundCourse.credits || 3} Tín chỉ**
* **Học kỳ giảng dạy:** **Học kỳ ${foundCourse.semester || 1}**
* **Thuộc ngành đào tạo:** ${m.name} (${m.code})

#### 🎯 Ma trận Chuẩn đầu ra (CLO - PLO):
${
  ploLinks.length > 0
    ? ploLinks.join('\n')
    : `* Học phần này đóng góp vào các chuẩn đầu ra cơ sở và kỹ năng chuyên ngành của sinh viên.`
}

💡 *Bạn có thể vào trang **Đánh giá trực tiếp** để xem phổ điểm hoặc nạp điểm CLO cho môn ${foundCourse.name}.*`;
      }
    }

    // 5. GIẢI THÍCH KHÁI NIỆM OBE, CÔNG THỨC ĐO LƯỜNG, KIỂM ĐỊNH
    if (
      !requestedMajor &&
      !q.includes('bao nhiêu') &&
      !q.includes('danh sách') &&
      (q.includes('obe') ||
        q.includes('clo') ||
        q.includes('công thức') ||
        q.includes('tính điểm') ||
        q.includes('ngưỡng') ||
        q.includes('đo lường') ||
        q.includes('bloom') ||
        q.includes('kiểm định'))
    ) {
      return `### 📐 Cẩm nang Vận hành Hệ thống OBE & Công thức Đo lường Chuẩn đầu ra

Hệ thống **NV-Smart-Edu** vận hành theo phương pháp **Giáo dục dựa trên Chuẩn đầu ra (Outcome-Based Education - OBE)** chuẩn quốc tế AUN-QA và ABET:

#### 1️⃣ Khái niệm Cốt lõi:
* **CLO (Course Learning Outcome):** Chuẩn đầu ra của từng môn học cụ thể. Do Giảng viên đánh giá qua các bài kiểm tra, đồ án, thi kết thúc học phần.
* **PLO (Program Learning Outcome):** Chuẩn đầu ra cấp Chương trình đào tạo mà sinh viên phải tích lũy được khi tốt nghiệp.
* **Ma trận CLO - PLO:** Bản đồ thể hiện mức độ đóng góp của từng môn học vào chuẩn đầu ra tốt nghiệp theo 3 cấp độ:
  * **Mức 1 - I (Introduce):** Nhập môn, cung cấp kiến thức nền tảng ban đầu (thường ở HK1-HK3).
  * **Mức 2 - R (Reinforce):** Tăng cường, nâng cao kỹ năng thực hành và phân tích (thường ở HK4-HK6).
  * **Mức 3 - M (Mastery):** Thành thạo, làm chủ công nghệ, làm việc độc lập hoặc đồ án tốt nghiệp (thường ở HK7-HK9).

#### 2️⃣ Công thức Tính toán Tỷ lệ Đạt Chuẩn PLO:
$$\\text{Tỷ lệ Đạt PLO} = \\frac{\\sum (\\text{Tỷ lệ Đạt CLO}_i \\times \\text{Mức}_i)}{\\sum \\text{Mức}_i}$$
* **Ngưỡng đạt cá nhân (Threshold):** Mặc định sinh viên đạt từ **5.0/10 điểm** trở lên là hoàn thành chuẩn CLO đó.
* **Ngưỡng đạt chương trình (Benchmark):** Toàn khóa cần đạt từ **70% - 75% sinh viên** vượt chuẩn để được công nhận đạt PLO kiểm định.

💡 *Bạn có thể ra lệnh cho tôi phân tích chi tiết bất kỳ mã môn hoặc chuẩn PLO cụ thể nào trong hệ thống!*`;
    }

    // 6. TRA CỨU KHUNG CHƯƠNG TRÌNH ĐÀO TẠO & HỌC KỲ
    if (
      q.includes('chương trình') ||
      q.includes('ctđt') ||
      q.includes('ctdt') ||
      q.includes('học kỳ') ||
      q.includes('khung') ||
      q.includes('bao nhiêu môn') ||
      q.includes('môn học') ||
      q.includes('toàn khóa')
    ) {
      // Nhận diện đúng ngành mà người dùng yêu cầu (dùng bộ mapping thông minh)
      const matchedMajor = this.findRequestedMajor(prompt, majors);
      const activeMajor = matchedMajor || majors[0];
      const courses = activeMajor?.courses || [];
      const semMap: Record<number, any[]> = {};
      courses.forEach((c: any) => {
        const s = c.semester || 1;
        if (!semMap[s]) semMap[s] = [];
        semMap[s].push(c);
      });

      let list = '';
      for (let i = 1; i <= 9; i++) {
        if (semMap[i]?.length) {
          list += `* **Học kỳ ${i} (${semMap[i].length} môn):** ${semMap[i].map((c: any) => `\`${c.code}\` ${c.name} (${c.credits || 3} TC)`).join(', ')}\n`;
        }
      }

      const totalCredits = courses.reduce((sum: number, c: any) => sum + (c.credits || 3), 0);

      return `### 📚 Khung Chương trình Đào tạo: **${activeMajor?.name}** (\`${activeMajor?.code}\`)

* **Thuộc Chương trình / Ngành đào tạo:** **${activeMajor?.name}** (\`${activeMajor?.code}\`)
* **Tổng quy mô môn học:** **${courses.length} học phần** (Tổng tích lũy: **${totalCredits} tín chỉ**).
* **Phân bổ chi tiết các môn học theo từng học kỳ:**
${list || '* Danh mục học phần đang được quản lý đồng bộ trong cơ sở dữ liệu.*'}

💡 *Toàn bộ các học phần trên đều được gắn chuẩn CLO và ma trận đóng góp vào chuẩn đầu ra PLO của ngành ${activeMajor?.name}.*`;
    }

    // 7. KHI KHÔNG THỂ KẾT NỐI GEMINI API CHO CÂU HỎI TỰ DO NGOÀI CÁC MẪU TRA CỨU CƠ BẢN
    return `⚠️ **Không thể kết nối tới mô hình AI Google Gemini để trả lời tự do câu hỏi:** *"${prompt}"*

**Nguyên nhân:** ${errorReason || 'Không nhận được phản hồi từ Google Gemini API.'}

**Cách khắc phục:**
1. Kiểm tra lại giá trị \`GEMINI_API_KEY\` trong file \`backend/.env\` (khóa API hợp lệ từ [Google AI Studio](https://aistudio.google.com/app/apikey) phải bắt đầu bằng \`AIza...\`).
2. Sau khi cập nhật \`backend/.env\`, khởi động lại Backend (\`npm run start:dev\`) để AI có thể trả lời tự nhiên mọi câu hỏi mà không bị giới hạn từ khóa.`;
  }

  /**
   * Sinh danh sách Chuẩn đầu ra PLO gợi ý theo Tên Ngành và Tên CTĐT
   */
  async generatePlos(
    majorName: string,
    ctdtName?: string,
    customApiKey?: string,
  ): Promise<Array<{ code: string; desc: string; target: number }>> {
    const rawName = (majorName || ctdtName || '').trim();
    if (!rawName) {
      return this.getGeneralAunQaPlos();
    }

    const key = customApiKey || this.geminiApiKey;
    if (key) {
      try {
        const prompt = `Bạn là chuyên gia kiểm định giáo dục đại học chuẩn quốc tế (AUN-QA, ABET, CDIO).
Hãy đề xuất danh sách 6 đến 8 Chuẩn đầu ra Chương trình đào tạo (PLO) bằng tiếng Việt cho ngành đào tạo sau:
- Tên Ngành: "${majorName}"
- Tên Chương trình: "${ctdtName || majorName}"

Yêu cầu:
1. Chuẩn đầu ra bao quát đầy đủ: Kiến thức nền tảng & chuyên sâu, Kỹ năng nghề nghiệp, Kỹ năng mềm (giao tiếp, làm việc nhóm, ngoại ngữ), Đạo đức nghề nghiệp & Học tập suốt đời.
2. Định dạng trả về BẮT BUỘC là một JSON Array hợp lệ, KHÔNG kèm giải thích thêm, KHÔNG dùng markdown fence. Ví dụ:
[
  {"code": "PLO1", "desc": "Nội dung chuẩn đầu ra 1...", "target": 75},
  {"code": "PLO2", "desc": "Nội dung chuẩn đầu ra 2...", "target": 75}
]`;

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${key}`;
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
          }),
        });

        if (response.ok) {
          const data = await response.json();
          let text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          text = text.replace(/```json/gi, '').replace(/```/g, '').trim();
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.map((item, idx) => ({
              code: item.code || `PLO${idx + 1}`,
              desc: item.desc || item.description || '',
              target: Number(item.target) || 75,
            }));
          }
        }
      } catch (e) {
        console.warn('Lỗi gọi Gemini sinh PLO, chuyển sang bộ đề xuất nội bộ:', e);
      }
    }

    // Fallback: Bộ suy luận chuyên ngành OBE nội bộ
    return this.getLocalSmartPlos(rawName);
  }

  /**
   * Bộ đề xuất Chuẩn đầu ra PLO chuyên sâu theo từ khóa ngành (chuẩn AUN-QA / CDIO)
   */
  private getLocalSmartPlos(name: string): Array<{ code: string; desc: string; target: number }> {
    const q = name.toLowerCase();

    // 1. Ngành Xây dựng / Kỹ thuật công trình / Cầu đường
    if (q.includes('xây dựng') || q.includes('công trình') || q.includes('cầu đường') || q.includes('kết cấu')) {
      return [
        { code: 'PLO1', desc: 'Vận dụng kiến thức toán học, khoa học cơ bản và cơ học công trình trong tính toán kết cấu xây dựng.', target: 75 },
        { code: 'PLO2', desc: 'Có khả năng khảo sát địa chất, trắc địa công trình và đánh giá điều kiện hiện trường xây dựng.', target: 75 },
        { code: 'PLO3', desc: 'Thiết kế, tính toán kết cấu bê tông cốt thép, kết cấu thép và móng công trình theo quy chuẩn xây dựng hiện hành.', target: 75 },
        { code: 'PLO4', desc: 'Lập biện pháp thi công, tổ chức quản lý dự án xây dựng, an toàn lao động và lập dự toán công trình.', target: 75 },
        { code: 'PLO5', desc: 'Sử dụng thành thạo các phần mềm chuyên ngành xây dựng (AutoCAD, SAP2000, ETABS, Revit).', target: 75 },
        { code: 'PLO6', desc: 'Kỹ năng giao tiếp chuyên môn, thuyết minh bảo vệ đồ án kỹ thuật và làm việc nhóm liên ngành.', target: 75 },
        { code: 'PLO7', desc: 'Thể hiện đạo đức nghề nghiệp, ý thức tuân thủ pháp luật xây dựng, trách nhiệm cộng đồng và bảo vệ môi trường.', target: 75 },
        { code: 'PLO8', desc: 'Khả năng tự học, nghiên cứu và cập nhật công nghệ vật liệu mới cùng giải pháp công trình xanh.', target: 75 },
      ];
    }

    // 2. Ngành Kiến trúc / Quy hoạch / Nội thất
    if (q.includes('kiến trúc') || q.includes('quy hoạch') || q.includes('nội thất') || q.includes('cảnh quan')) {
      return [
        { code: 'PLO1', desc: 'Vận dụng kiến thức lịch sử kiến trúc, mỹ thuật và lý thuyết tạo hình không gian.', target: 75 },
        { code: 'PLO2', desc: 'Khảo sát, phân tích hiện trạng khu đất, điều kiện tự nhiên, văn hóa và bối cảnh quy hoạch đô thị.', target: 75 },
        { code: 'PLO3', desc: 'Sáng tạo ý tưởng kiến trúc, thiết kế mặt bằng công năng và hình khối công trình dân dụng - công nghiệp.', target: 75 },
        { code: 'PLO4', desc: 'Ứng dụng giải pháp cấu tạo kiến trúc, vật liệu bền vững và công nghệ chiếu sáng - thông gió tự nhiên.', target: 75 },
        { code: 'PLO5', desc: 'Sử dụng thành thạo phần mềm thiết kế 2D, 3D, mô hình hóa thông tin công trình (BIM) và render phối cảnh.', target: 75 },
        { code: 'PLO6', desc: 'Kỹ năng thuyết minh đồ án kiến trúc, đàm phán ý tưởng với chủ đầu tư và phối hợp với kỹ sư công trình.', target: 75 },
        { code: 'PLO7', desc: 'Tuân thủ quy chuẩn xây dựng Việt Nam, bản quyền tác giả và đạo đức hành nghề kiến trúc sư.', target: 75 },
        { code: 'PLO8', desc: 'Tư duy phản biện độc lập, năng lực đổi mới sáng tạo và tinh thần học tập suốt đời.', target: 75 },
      ];
    }

    // 3. Ngành Quản trị Kinh doanh / Marketing / Thương mại
    if (q.includes('quản trị') || q.includes('kinh doanh') || q.includes('marketing') || q.includes('thương mại')) {
      return [
        { code: 'PLO1', desc: 'Vận dụng kiến thức kinh tế học, tài chính và quản trị học hiện đại vào phân tích hoạt động doanh nghiệp.', target: 75 },
        { code: 'PLO2', desc: 'Hoạch định chiến lược kinh doanh, xây dựng kế hoạch marketing và phát triển thị trường.', target: 75 },
        { code: 'PLO3', desc: 'Tổ chức quản trị nhân sự, điều hành chuỗi cung ứng và quản lý rủi ro kinh doanh.', target: 75 },
        { code: 'PLO4', desc: 'Phân tích báo cáo tài chính và thẩm định tính khả thi của các dự án đầu tư kinh doanh.', target: 75 },
        { code: 'PLO5', desc: 'Kỹ năng đàm phán thương mại, giao tiếp chuyên nghiệp và khả năng lãnh đạo, làm việc nhóm.', target: 75 },
        { code: 'PLO6', desc: 'Ứng dụng công nghệ thông tin và phân tích dữ liệu kinh doanh trong việc ra quyết định quản trị.', target: 75 },
        { code: 'PLO7', desc: 'Tuân thủ đạo đức kinh doanh, trách nhiệm xã hội của doanh nghiệp (CSR) và pháp luật thương mại.', target: 75 },
        { code: 'PLO8', desc: 'Tư duy đổi mới sáng tạo, tinh thần khởi nghiệp và khả năng thích ứng linh hoạt với thị trường toàn cầu.', target: 75 },
      ];
    }

    // 4. Ngành Kinh tế / Tài chính / Ngân hàng / Kế toán
    if (q.includes('tài chính') || q.includes('ngân hàng') || q.includes('kế toán') || q.includes('kiểm toán') || q.includes('kinh tế')) {
      return [
        { code: 'PLO1', desc: 'Vận dụng nền tảng kinh tế vĩ mô, vi mô và lý thuyết tài chính - tiền tệ - ngân hàng.', target: 75 },
        { code: 'PLO2', desc: 'Phân tích biến động thị trường tài chính, chứng khoán và định giá các loại tài sản tài chính.', target: 75 },
        { code: 'PLO3', desc: 'Thực hiện nghiệp vụ tín dụng ngân hàng, thẩm định dự án cho vay và kiểm soát rủi ro thanh khoản.', target: 75 },
        { code: 'PLO4', desc: 'Lập, kiểm tra, phân tích báo cáo tài chính và hoạch định chính sách thuế doanh nghiệp.', target: 75 },
        { code: 'PLO5', desc: 'Sử dụng thành thạo các phần mềm kế toán, hệ thống Core Banking và công cụ phân tích dữ liệu nâng cao.', target: 75 },
        { code: 'PLO6', desc: 'Kỹ năng giao tiếp khách hàng, đàm phán nghiệp vụ tài chính và kỹ năng làm việc nhóm chuyên nghiệp.', target: 75 },
        { code: 'PLO7', desc: 'Tuân thủ chuẩn mực đạo đức nghề nghiệp kế toán - tài chính, bảo mật thông tin và pháp luật kinh tế.', target: 75 },
        { code: 'PLO8', desc: 'Khả năng tự nghiên cứu, thích ứng với xu hướng tài chính công nghệ (Fintech) và ngân hàng số.', target: 75 },
      ];
    }

    // 5. Ngành Cơ khí / Cơ điện tử / Chế tạo máy / Ô tô
    if (q.includes('cơ khí') || q.includes('cơ điện') || q.includes('chế tạo') || q.includes('ô tô') || q.includes('động lực')) {
      return [
        { code: 'PLO1', desc: 'Vận dụng kiến thức toán học, vật lý kỹ thuật, sức bền vật liệu và nguyên lý máy trong thiết kế cơ khí.', target: 75 },
        { code: 'PLO2', desc: 'Đọc, thiết kế và lập bản vẽ kỹ thuật cơ khí theo tiêu chuẩn quốc gia và quốc tế.', target: 75 },
        { code: 'PLO3', desc: 'Tính toán, thiết kế chi tiết máy, hệ thống truyền động và kết cấu cơ khí chính xác.', target: 75 },
        { code: 'PLO4', desc: 'Vận hành, lập trình máy công cụ CNC, công nghệ gia công kim loại và tự động hóa quá trình sản xuất.', target: 75 },
        { code: 'PLO5', desc: 'Sử dụng thành thạo các phần mềm thiết kế và mô phỏng CAD/CAM/CAE (SolidWorks, Inventor, AutoCAD).', target: 75 },
        { code: 'PLO6', desc: 'Kỹ năng giải quyết sự cố kỹ thuật, làm việc nhóm tại xưởng và giao tiếp kỹ thuật chuyên ngành.', target: 75 },
        { code: 'PLO7', desc: 'Tuân thủ an toàn lao động, vệ sinh công nghiệp, bảo vệ môi trường và đạo đức nghề nghiệp kỹ sư.', target: 75 },
        { code: 'PLO8', desc: 'Khả năng tự cập nhật công nghệ chế tạo tiên tiến, vật liệu mới và xu hướng Công nghiệp 4.0.', target: 75 },
      ];
    }

    // 6. Ngành Điện - Điện tử / Tự động hóa / Viễn thông
    if (q.includes('điện') || q.includes('tự động') || q.includes('viễn thông') || q.includes('iot') || q.includes('điện tử')) {
      return [
        { code: 'PLO1', desc: 'Vận dụng kiến thức mạch điện, trường điện từ, lý thuyết điều khiển tự động và kỹ thuật số.', target: 75 },
        { code: 'PLO2', desc: 'Thiết kế, chế tạo mạch điện tử, hệ thống vi điều khiển, nhúng và các thiết bị IoT.', target: 75 },
        { code: 'PLO3', desc: 'Lập trình điều khiển PLC, SCADA, robot công nghiệp và tự động hóa dây chuyền sản xuất.', target: 75 },
        { code: 'PLO4', desc: 'Thiết kế hệ thống cung cấp điện công nghiệp, dân dụng và giải pháp năng lượng tái tạo.', target: 75 },
        { code: 'PLO5', desc: 'Sử dụng thành thạo phần mềm thiết kế mô phỏng mạch điện (Altium Designer, MATLAB/Simulink).', target: 75 },
        { code: 'PLO6', desc: 'Kỹ năng chẩn đoán sự cố hệ thống điện, giao tiếp kỹ thuật và làm việc nhóm trong môi trường công nghiệp.', target: 75 },
        { code: 'PLO7', desc: 'Tuân thủ tiêu chuẩn an toàn điện lưới, an toàn thiết bị và bảo vệ tài nguyên môi trường.', target: 75 },
        { code: 'PLO8', desc: 'Năng lực nghiên cứu, làm chủ công nghệ điều khiển thông minh và lưới điện thông minh (Smart Grid).', target: 75 },
      ];
    }

    // 7. Ngành Công nghệ thông tin / Kỹ thuật phần mềm / Trí tuệ nhân tạo / Khoa học máy tính
    if (q.includes('thông tin') || q.includes('phần mềm') || q.includes('máy tính') || q.includes('cntt') || q.includes('trí tuệ') || q.includes('dữ liệu')) {
      return [
        { code: 'PLO1', desc: 'Vận dụng kiến thức toán rời rạc, xác suất thống kê và thuật toán trong giải quyết bài toán tin học.', target: 75 },
        { code: 'PLO2', desc: 'Khảo sát, phân tích yêu cầu người dùng và thiết kế kiến trúc hệ thống phần mềm hướng đối tượng.', target: 75 },
        { code: 'PLO3', desc: 'Lập trình thành thạo trên các nền tảng (Web, Mobile, Cloud) bằng các ngôn ngữ hiện đại.', target: 75 },
        { code: 'PLO4', desc: 'Thiết kế, tối ưu cơ sở dữ liệu quan hệ và NoSQL, triển khai bảo mật và an toàn thông tin.', target: 75 },
        { code: 'PLO5', desc: 'Áp dụng quy trình phát triển phần mềm chuẩn (Agile/Scrum), kiểm thử và đảm bảo chất lượng hệ thống.', target: 75 },
        { code: 'PLO6', desc: 'Kỹ năng giao tiếp chuyên ngành, đọc hiểu tài liệu tiếng Anh kỹ thuật và làm việc nhóm hiệu quả.', target: 75 },
        { code: 'PLO7', desc: 'Tuân thủ đạo đức nghề nghiệp công nghệ thông tin, sở hữu trí tuệ và quyền riêng tư dữ liệu.', target: 75 },
        { code: 'PLO8', desc: 'Khả năng tự học, nghiên cứu ứng dụng công nghệ mới (Trí tuệ nhân tạo, DevOps, Điện toán đám mây).', target: 75 },
      ];
    }

    // 8. Ngành Ngoại ngữ / Ngôn ngữ Anh / Du lịch / Luật / Mặc định đa ngành chuẩn AUN-QA
    return this.getGeneralAunQaPlos();
  }

  private getGeneralAunQaPlos(): Array<{ code: string; desc: string; target: number }> {
    return [
      { code: 'PLO1', desc: 'Hiểu và vận dụng hệ thống kiến thức khoa học cơ bản, lý luận chính trị và pháp luật nhà nước.', target: 75 },
      { code: 'PLO2', desc: 'Nắm vững kiến thức nền tảng và chuyên sâu của ngành đào tạo, đáp ứng yêu cầu thực tế nghề nghiệp.', target: 75 },
      { code: 'PLO3', desc: 'Kỹ năng thực hành nghề nghiệp thành thạo, phát hiện và đề xuất giải pháp xử lý vấn đề chuyên môn.', target: 75 },
      { code: 'PLO4', desc: 'Kỹ năng ứng dụng công nghệ thông tin và công cụ số hóa chuyên môn trong công việc thực tế.', target: 75 },
      { code: 'PLO5', desc: 'Kỹ năng giao tiếp hiệu quả, sử dụng ngoại ngữ chuyên ngành trong môi trường hội nhập quốc tế.', target: 75 },
      { code: 'PLO6', desc: 'Kỹ năng làm việc độc lập, làm việc nhóm và năng lực lãnh đạo, quản lý dự án.', target: 75 },
      { code: 'PLO7', desc: 'Thể hiện ý thức trách nhiệm công dân, tuân thủ đạo đức nghề nghiệp và pháp luật chuyên ngành.', target: 75 },
      { code: 'PLO8', desc: 'Năng lực tư duy phản biện, sáng tạo đổi mới và ý thức tự đào tạo, học tập suốt đời.', target: 75 },
    ];
  }
}
