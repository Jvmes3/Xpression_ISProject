export type Suggestion = {
  value: string;
  label: string;
  hint?: string;
  match?: string;
};

export function uniqueSuggestions(items: Suggestion[]) {
  const seen = new Set<string>();
  const result: Suggestion[] = [];
  for (const item of items) {
    const label = item.label.trim();
    const value = String(item.value || "").trim();
    if (!label || !value) continue;
    const key = `${value}\0${label}\0${item.hint || ""}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ value, label, hint: item.hint, match: item.match });
  }
  return result;
}

export function textSuggestions(values: Array<string | null | undefined>) {
  const seen = new Set<string>();
  const items: Suggestion[] = [];
  for (const value of values) {
    const label = String(value || "").trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    items.push({ value: label, label });
  }
  return items;
}

export function splitHints(values: Array<string | null | undefined>) {
  return values.flatMap((value) => String(value || "").split(",").map((part) => part.trim()));
}
