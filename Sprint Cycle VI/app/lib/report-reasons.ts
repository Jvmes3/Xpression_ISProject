export const reportReasons = [
  "Spam",
  "Harassment or bullying",
  "Hate",
  "Sexual content",
  "Violence",
  "Misinformation",
  "Intellectual property",
  "Profile picture",
  "Other",
] as const;

export function composeReportReason(category: string, details: string, limit: number) {
  const chosen = reportReasons.find((item) => item === category.trim());
  if (!chosen) return "";
  const extra = details.replace(/\s+/g, " ").trim();
  if (chosen === "Other" && !extra) return "";
  const text = extra ? `${chosen}. ${extra}` : chosen;
  return text.slice(0, limit);
}
