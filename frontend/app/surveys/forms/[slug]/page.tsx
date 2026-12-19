import SurveyFormClient, { PublicSurvey } from "./SurveyFormClient";

const BACKEND = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3001").replace(/\/$/, "");

export const dynamic = "force-dynamic";

export default async function TakeSurveyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let initialSurvey: PublicSurvey | null = null;
  let initialError = "";

  try {
    const res = await fetch(`${BACKEND}/surveys/take/${encodeURIComponent(slug)}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({}));
      initialError = detail.message || `Không tìm thấy phiếu khảo sát "${slug}".`;
    } else {
      initialSurvey = (await res.json()) as PublicSurvey;
    }
  } catch {
    initialError = "Không thể kết nối tới máy chủ Backend để tải phiếu khảo sát.";
  }

  return (
    <SurveyFormClient
      slug={slug}
      initialSurvey={initialSurvey}
      initialError={initialError}
    />
  );
}
