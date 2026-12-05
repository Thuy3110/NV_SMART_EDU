import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function findOrCreatePlo(majorId: number, code: string, description: string) {
  const existing = await prisma.pLO.findFirst({ where: { majorId, code } });
  return existing
    ? prisma.pLO.update({
        where: { id: existing.id },
        data: { description, targetPercent: 75, directTargetPercent: 75, isGroupHeader: false, parentId: null },
      })
    : prisma.pLO.create({
        data: { majorId, code, description, targetPercent: 75, directTargetPercent: 75, isGroupHeader: false },
      });
}

async function main() {
  // 1. Đảm bảo năm học 2026 tồn tại
  const academicYear = await prisma.academicYear.upsert({
    where: { year: 2026 },
    update: {},
    create: { year: 2026 },
  });

  // 2. Tìm ngành chính thức Công nghệ thông tin (CNTT)
  const cntt = await prisma.major.findUnique({
    where: { code: 'CNTT' },
    include: {
      students: true,
      plos: { orderBy: { code: 'asc' } },
    },
  });

  if (!cntt) {
    console.error('Không tìm thấy ngành CNTT trong cơ sở dữ liệu!');
    return;
  }

  // Liên kết năm học cho ngành CNTT
  await prisma.majorYear.upsert({
    where: { majorId_academicYearId: { majorId: cntt.id, academicYearId: academicYear.id } },
    update: {},
    create: { majorId: cntt.id, academicYearId: academicYear.id },
  });

  // 3. Cập nhật bộ Chuẩn đầu ra ngành CNTT theo CTĐT 2026 (PLO1-PLO9)
  const plos = await Promise.all([
    findOrCreatePlo(cntt.id, 'PLO1', 'Vận dụng kiến thức nền tảng về khoa học xã hội, kinh tế và pháp luật để học tập, nghiên cứu và giải quyết các vấn đề trong lĩnh vực chuyên môn. PI1.1: Vận dụng kiến thức cơ bản về lý luận chính trị để phân tích và xử lý các vấn đề liên quan đến chuyên ngành. PI1.2: Áp dụng kiến thức kinh tế và pháp luật nhằm hỗ trợ học tập, nghiên cứu và thực hiện công việc chuyên môn.'),
    findOrCreatePlo(cntt.id, 'PLO2', 'Giao tiếp và hợp tác hiệu quả trong môi trường làm việc. PI2.1: Phối hợp hiệu quả trong các hoạt động nhóm bằng cách hợp tác, chia sẻ trách nhiệm lãnh đạo và xây dựng môi trường làm việc hòa nhập, hợp tác. PI2.2: Thể hiện kỹ năng giao tiếp và thuyết trình hiệu quả với nhiều đối tượng khác nhau trong môi trường học tập và làm việc.'),
    findOrCreatePlo(cntt.id, 'PLO3', 'Phát triển tư duy phản biện, khả năng sáng tạo và tinh thần khởi nghiệp để thích ứng với bối cảnh "Kỷ nguyên số và Trí tuệ nhân tạo" cũng như sự biến đổi của môi trường kinh doanh và xã hội. PI3.1: Phân tích và phản biện các quan điểm của người khác một cách logic, thuyết phục và dựa trên cơ sở khoa học. PI3.2: Đề xuất các giải pháp mới, sáng tạo để giải quyết vấn đề trong lĩnh vực chuyên môn, dựa trên phân tích và cơ sở khoa học. PI3.3: Hình thành ý tưởng và xây dựng kế hoạch triển khai cho các dự án khởi nghiệp, đảm bảo tính khả thi và sáng tạo.'),
    findOrCreatePlo(cntt.id, 'PLO4', 'Thực hiện trách nhiệm nghề nghiệp, chủ động tiếp thu và áp dụng kiến thức mới để đáp ứng yêu cầu công việc và sự thay đổi của môi trường. PI4.1: Thực hiện trách nhiệm nghề nghiệp trong xử lý công việc, đảm bảo cân nhắc lợi ích cộng đồng, xã hội và bảo vệ môi trường. PI4.2: Chủ động tiếp thu và áp dụng kiến thức mới trong học tập và công việc sau khi tốt nghiệp để đáp ứng yêu cầu nghề nghiệp và sự thay đổi của môi trường.'),
    findOrCreatePlo(cntt.id, 'PLO5', 'Đạt chuẩn về ngoại ngữ, công nghệ thông tin cơ bản, giáo dục quốc phòng - an ninh và giáo dục thể chất theo quy định hiện hành. PI5.1: Đạt chuẩn năng lực ngoại ngữ bậc 3/6 theo Khung năng lực Ngoại ngữ Việt Nam hoặc tương đương. PI5.2: Đạt chuẩn kỹ năng công nghệ thông tin cơ bản theo quy định hiện hành. PI5.3: Đạt chuẩn giáo dục quốc phòng và an ninh theo quy định hiện hành. PI5.4: Đạt chuẩn về giáo dục thể chất theo quy định hiện hành.'),
    findOrCreatePlo(cntt.id, 'PLO6', 'Hiểu biết và vận dụng kiến thức về hệ thống phần mềm, phần cứng, mạng máy tính và truyền thông, cũng như vai trò và ứng dụng của CNTT trong kỷ nguyên số. PI6.1: Hiểu biết cơ bản về chức năng của phần mềm và phần cứng. PI6.2: Vận dụng kiến thức về mạng máy tính và truyền thông trong kỷ nguyên số. PI6.3: Áp dụng công nghệ thông tin để giải quyết các vấn đề trong thực tiễn.'),
    findOrCreatePlo(cntt.id, 'PLO7', 'Thành thạo kỹ năng lập trình máy tính, thu thập, phân tích và tổng hợp yêu cầu từ người sử dụng để thiết kế và quản lý các dự án phần mềm. PI7.1: Sử dụng thành thạo ít nhất một ngôn ngữ lập trình để phát triển phần mềm. PI7.2: Thu thập và phân tích yêu cầu từ người sử dụng để thiết kế hệ thống phần mềm. PI7.3: Quản lý dự án phần mềm từ giai đoạn khởi đầu đến khi hoàn thành.'),
    findOrCreatePlo(cntt.id, 'PLO8', 'Đánh giá và đảm bảo chất lượng phần mềm, kiểm thử, bảo trì và xây dựng tài liệu kỹ thuật, hướng dẫn sử dụng hệ thống hiệu quả. PI8.1: Thực hiện kiểm thử phần mềm để đảm bảo chất lượng. PI8.2: Bảo trì, cập nhật và nâng cấp phần mềm theo yêu cầu người dùng. PI8.3: Xây dựng tài liệu kỹ thuật và hướng dẫn sử dụng hệ thống phần mềm một cách rõ ràng và chi tiết.'),
    findOrCreatePlo(cntt.id, 'PLO9', 'Áp dụng kiến thức cơ sở, chuyên ngành và quản lý dự án để giải quyết các vấn đề kỹ thuật trong xây dựng và phát triển phần mềm máy tính. PI9.1: Vận dụng các kiến thức về khoa học kỹ thuật, chú trọng về Toán chuyên ngành công nghệ thông tin trong việc phát triển phần mềm. PI9.2: Ứng dụng các phương pháp và công cụ trong việc phát triển phần mềm. PI9.3: Đánh giá và phân tích, giải quyết các vấn đề kỹ thuật trong quá trình phát triển phần mềm.'),
  ]);

  // CTĐT 2026 chỉ sử dụng PLO1-PLO9. Chỉ xóa PLO10 nếu chưa được ma trận tham chiếu.
  await prisma.pLO.deleteMany({
    where: {
      majorId: cntt.id,
      code: 'PLO10',
      matrices: { none: {} },
    },
  });

  const plo2026 = await prisma.pLO.findMany({
    where: { majorId: cntt.id, code: { startsWith: 'PLO' } },
    orderBy: { code: 'asc' },
  });

  // 4. Cập nhật chỉ số đánh giá tổng hợp cho ngành CNTT
  const assessment = await prisma.assessment.findFirst({ where: { majorId: cntt.id } });
  if (assessment) {
    await prisma.assessment.update({ where: { id: assessment.id }, data: { ploRate: 80.0, cloRate: 3.5 } });
  } else {
    await prisma.assessment.create({ data: { majorId: cntt.id, ploRate: 80.0, cloRate: 3.5 } });
  }

  // 5. Nạp dữ liệu điểm StudentCloScore thực tế cho sinh viên ngành CNTT
  if (cntt.students.length > 0) {
    const matrixLinks = await prisma.matrix.findMany({
      where: { plo: { majorId: cntt.id }, courseId: { not: null } },
      select: { courseId: true, cloId: true, ploId: true },
      distinct: ['courseId', 'cloId'],
    });

    const ploOffsetMap = new Map<number, number>();
    plo2026.forEach((plo, idx) => {
      const offsets = [0.3, 0.0, 0.7, -0.3, 0.5, 0.0, -0.8, 0.3, 1.0];
      ploOffsetMap.set(plo.id, offsets[idx % offsets.length]);
    });

    const cnttScoreRecords: Array<{ studentId: number; courseId: number; cloId: number; score: number }> = [];
    for (const [studentIdx, student] of cntt.students.entries()) {
      const studentBias = studentIdx < 8 ? 0.8 : studentIdx > 22 ? -0.8 : 0.0;
      for (const [linkIdx, link] of matrixLinks.entries()) {
        if (!link.courseId) continue;
        const ploOffset = ploOffsetMap.get(link.ploId) || 0;
        const cyclicBase = [8.2, 7.5, 8.8, 7.8, 6.8, 8.5, 9.2, 7.0, 8.0][(studentIdx + linkIdx) % 9];
        const finalScore = Math.min(10, Math.max(4.5, Number((cyclicBase + studentBias + ploOffset).toFixed(1))));

        cnttScoreRecords.push({
          studentId: student.id,
          courseId: link.courseId,
          cloId: link.cloId,
          score: finalScore,
        });
      }
    }

    await prisma.studentCloScore.deleteMany({ where: { student: { majorId: cntt.id } } });
    const batchSize = 1000;
    for (let i = 0; i < cnttScoreRecords.length; i += batchSize) {
      const chunk = cnttScoreRecords.slice(i, i + batchSize);
      await prisma.studentCloScore.createMany({ data: chunk, skipDuplicates: true });
    }
    console.log(`Đã nạp ${cnttScoreRecords.length} điểm StudentCloScore cho sinh viên ngành CNTT.`);
  }

  // 6. Cấu hình phân tích chuẩn đầu ra & khảo sát
  await prisma.analysisSetting.upsert({
    where: { id: 1 },
    update: { ploThreshold: 75, cloThreshold: 3, enableContribution: true, enableSelfAssessment: true },
    create: { id: 1, ploThreshold: 75, cloThreshold: 3, enableContribution: true, enableSelfAssessment: true },
  });

  await prisma.surveyDashboardSetting.upsert({
    where: { id: 1 },
    update: { cdrConversion: true },
    create: { id: 1, cdrConversion: true },
  });

  // 7. Tạo phiếu khảo sát cho sinh viên ngành CNTT
  const survey = await prisma.surveyForm.upsert({
    where: { code: 'KS-SV-CNTT' },
    update: {
      title: 'Khảo sát trải nghiệm học tập và chuẩn đầu ra ngành CNTT',
      enabled: true,
      year: '2026-2027',
      classes: 'CNTT',
    },
    create: {
      year: '2026-2027',
      code: 'KS-SV-CNTT',
      title: 'Khảo sát trải nghiệm học tập và chuẩn đầu ra ngành CNTT',
      description: 'Phiếu khảo sát đo lường mức độ đạt chuẩn đầu ra và trải nghiệm học tập của sinh viên ngành Công nghệ thông tin.',
      isCdr: true,
      link: '/surveys/forms/cntt',
      level: 'LV1',
      enabled: true,
      legacyLink: '',
      menu: 'main',
      classes: 'CNTT',
    },
  });

  await prisma.surveyQuestion.deleteMany({ where: { surveyFormId: survey.id } });
  await prisma.surveyQuestion.createMany({
    data: [
      { surveyFormId: survey.id, questionText: 'Mức độ đáp ứng chuẩn đầu ra của các học phần chuyên ngành?', type: 'single', options: JSON.stringify(['1', '2', '3', '4', '5']), groupNo: 1, groupTitle: 'Chất lượng đào tạo', sortOrder: 1 },
      { surveyFormId: survey.id, questionText: 'Mức độ hài lòng với phương pháp giảng dạy và thực hành?', type: 'single', options: JSON.stringify(['1', '2', '3', '4', '5']), groupNo: 1, groupTitle: 'Chất lượng đào tạo', sortOrder: 2 },
      { surveyFormId: survey.id, questionText: 'Ý kiến đóng góp để nâng cao chất lượng chương trình đào tạo', type: 'text', options: JSON.stringify([]), required: false, groupNo: 2, groupTitle: 'Góp ý', sortOrder: 3 },
    ],
  });

  console.log('Hoàn thành cập nhật cơ sở dữ liệu cho ngành CNTT:', {
    major: cntt.code,
    plos: plos.length,
    students: cntt.students.length,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
