import { canUseRole } from "../../../lib/access";
import { presentSavedReport, readAnalytics } from "../../../lib/finish";
import { currentAccount } from "../../../lib/session";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) {
    return new Response("Sign in as an administrator.", { status: 401 });
  }
  const { id } = await params;
  const report = await readAnalytics(Number(id));
  if (!report) return new Response("That report is not in the database.", { status: 404 });
  const view = presentSavedReport(report);
  const slug = view.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48);
  return new Response(String(report.result_summary || ""), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="xpression-${slug || "report"}.txt"`,
    },
  });
}
