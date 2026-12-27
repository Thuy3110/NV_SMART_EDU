const { PrismaClient } = require("@prisma/client");
const fs = require("fs");
const path = require("path");

const prisma = new PrismaClient();

async function main() {
  const forms = await prisma.surveyForm.findMany({
    orderBy: { id: "asc" }
  });

  const questions = await prisma.surveyQuestion.findMany({
    orderBy: { id: "asc" }
  });

  const output = {
    source: "LOCAL",
    database: "nv_smart_edu",
    exportedAt: new Date().toISOString(),
    forms,
    questions
  };

  const file = path.join(
    require("os").tmpdir(),
    "survey-local-export.json"
  );

  fs.writeFileSync(file, JSON.stringify(output, null, 2), "utf8");

  console.log("Export thành công!");
  console.log("Số biểu mẫu:", forms.length);
  console.log("Số câu hỏi:", questions.length);
  console.log("File:", file);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
