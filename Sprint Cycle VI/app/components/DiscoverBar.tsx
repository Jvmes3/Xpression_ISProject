import { feedFilterChoices } from "../lib/finish";
import { siteSuggestions } from "../lib/records";
import { SuggestInput } from "./SuggestInput";
import { uniqueSuggestions } from "./suggestions";

export function safeBack(value: string) {
  if (value === "/") return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/feed")) return "";
  if (!/^\/[A-Za-z0-9/_-]*$/.test(value)) return "";
  return value;
}

const media = [
  { label: "All", value: "" },
  { label: "Writing", value: "Writing" },
  { label: "Visual art", value: "Visual art" },
  { label: "Music", value: "Music" },
];

export async function DiscoverBar({
  q = "",
  media: selectedMedia = "",
  filter = "",
  back = "",
  allSelected = false,
  featured = false,
  path = "/feed",
}: {
  q?: string;
  media?: string;
  filter?: string;
  back?: string;
  allSelected?: boolean;
  featured?: boolean;
  path?: string;
}) {
  const origin = safeBack(back);
  const catalog = await siteSuggestions();
  const filters = await feedFilterChoices();
  const suggestions = uniqueSuggestions([
    ...catalog.works.map((work) => ({
      value: work.title,
      label: work.title,
      hint: work.creator,
      match: work.description,
    })),
    ...catalog.works.map((work) => ({ value: work.creator, label: work.creator })),
  ]);

  function listHref(nextMedia: string, nextFilter: string, showAll = false, nextFeatured = false) {
    const params = new URLSearchParams();
    if (nextMedia) params.set("media", nextMedia);
    if (q) params.set("q", q);
    if (nextFilter) params.set("filter", nextFilter);
    if (nextFeatured) params.set("featured", "1");
    if (showAll || nextMedia || nextFilter || q || nextFeatured) {
      if (origin) params.set("back", origin);
      const query = params.toString();
      return query ? `${path}?${query}` : path;
    }
    if (origin) return origin;
    return path;
  }

  return (
    <form className="discover" action={path} method="get">
      {origin ? <input type="hidden" name="back" value={origin} /> : null}
      {selectedMedia ? <input type="hidden" name="media" value={selectedMedia} /> : null}
      {featured ? <input type="hidden" name="featured" value="1" /> : null}
      <nav className="media-links" aria-label="Feeds">
        {media.map((item) => {
          const isAll = item.value === "";
          const selected = isAll ? allSelected : selectedMedia === item.value;
          return (
            <a
              key={item.label}
              href={isAll ? listHref("", filter, !selected) : listHref(selected ? "" : item.value, filter)}
              aria-current={selected ? "page" : undefined}
            >
              {item.label}
            </a>
          );
        })}
        <a href={listHref("", filter, true, !featured)} aria-current={featured ? "page" : undefined}>Featured</a>
      </nav>
      <SuggestInput
        className="discover-search"
        name="q"
        defaultValue={q}
        suggestions={suggestions}
        placeholder="Search posts by name"
        ariaLabel="Search posts by name"
      />
      <button className="button" type="submit">Search</button>
      <details className="filter-menu">
        <summary>Filter{filter ? `: ${filters.find((item) => item.value.toLowerCase() === filter.toLowerCase())?.label || filter}` : ""}</summary>
        <div className="filter-panel">
          {filters.map((item) => {
            const selected = filter === item.value || (item.value === "recent" && !filter);
            const nextFilter = item.value === "recent" || selected ? "" : item.value;
            return (
              <a key={item.value} href={listHref(selectedMedia, nextFilter)} aria-current={selected ? "page" : undefined}>
                {item.label}
              </a>
            );
          })}
        </div>
      </details>
    </form>
  );
}
