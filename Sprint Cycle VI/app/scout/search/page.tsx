import Link from "next/link";
import { RoleSignIn } from "../../components/RoleSignIn";
import { SuggestInput } from "../../components/SuggestInput";
import { splitHints, uniqueSuggestions } from "../../components/suggestions";
import { accountLabel, canUseRole } from "../../lib/access";
import { toggleSavedCreator } from "../../lib/actions";
import { activePostCategories, listSavedCreators } from "../../lib/finish";
import { listCreatorDirectory, siteSuggestions } from "../../lib/records";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

const mediaChoices = ["", "Writing", "Visual art", "Music"];

export default async function ScoutSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; media?: string; category?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "scout")) {
    return (
      <RoleSignIn
        role="scout"
        title="Search creators"
        next="/scout/search"
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const params = await searchParams;
  const q = params.q?.trim() || "";
  const media = mediaChoices.includes(params.media || "") ? params.media || "" : "";
  const category = params.category?.trim() || "";
  const directory = await listCreatorDirectory(q, media, category);
  const catalog = await siteSuggestions();
  const creators = catalog.people.filter((person) => person.role === "Creator");
  const skills = splitHints(creators.flatMap((person) => [person.discipline, person.interests, person.practices]));
  const nameSuggestions = uniqueSuggestions([
    ...creators.map((person) => ({
      value: person.name,
      label: person.name,
      hint: person.discipline,
      match: `${person.bio} ${person.interests} ${person.practices}`,
    })),
    ...skills.map((skill) => ({ value: skill, label: skill })),
  ]);
  const categories = await activePostCategories();
  const categoryNames = new Set(categories.map((name) => name.toLowerCase()));
  const skillSuggestions = uniqueSuggestions([
    ...categories.map((name) => ({ value: name, label: name, hint: "Category" })),
    ...skills.filter((skill) => !categoryNames.has(skill.toLowerCase())).map((skill) => ({ value: skill, label: skill })),
    ...catalog.works.map((work) => ({
      value: work.title,
      label: work.title,
      hint: work.creator,
      match: work.description,
    })),
  ]);
  const scout = await accountForSession(account, "Talent Scout");
  const saved = new Set(scout ? (await listSavedCreators(scout.account_id)).map((person) => person.id) : []);
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (media) query.set("media", media);
  if (category) query.set("category", category);
  const back = query.toString() ? `/scout/search?${query}` : "/scout/search";

  return (
    <main className="page">
      <p className="eyebrow">Talent Scout</p>
      <h1>Search creators</h1>
      <p className="lede">Search by name, discipline, interests, or portfolio. Filter by media type or a skill, genre, or category, then open the portfolio or save the creator.</p>
      <form className="discover" action="/scout/search" method="get">
        <label className="search creator-search">
          <span className="sr-only">Search creators</span>
          <SuggestInput name="q" defaultValue={q} suggestions={nameSuggestions} placeholder="Name, discipline, interests, or bio" ariaLabel="Search creators" />
        </label>
        <label>
          Media
          <select name="media" defaultValue={media}>
            <option value="">Any media</option>
            <option>Writing</option>
            <option>Visual art</option>
            <option>Music</option>
          </select>
        </label>
        <label>
          Skill or category
          <SuggestInput name="category" defaultValue={category} suggestions={skillSuggestions} placeholder="Poetry, painting, experimental" ariaLabel="Skill or category" />
        </label>
        <button className="button" type="submit">Search</button>
      </form>
      {directory.total > directory.creators.length ? (
        <p className="meta-line">Showing {directory.creators.length} of {directory.total}. Search to narrow the list.</p>
      ) : null}
      <div className="task-list">
        {directory.creators.length === 0 ? <p>No creators match that search.</p> : null}
        {directory.creators.map((creator) => (
          <article key={creator.account_id} className="panel">
            <h2><Link href={`/profile/${creator.account_id}`}>{creator.name}</Link></h2>
            <p className="meta-line">
              {creator.discipline || "Discipline not listed"}
              {creator.open ? " · Open to commissions" : ""}
              {` · ${creator.posts} ${creator.posts === 1 ? "post" : "posts"}`}
            </p>
            <p>{creator.bio || "No bio yet."}</p>
            {creator.interests ? <p className="meta-line">Interests: {creator.interests}</p> : null}
            {category ? (
              <section className="filtered-piece">
                <p className="meta-line">Filtered Piece:</p>
                {creator.filteredId ? (
                  <p><Link href={`/creator/desk/${creator.filteredId}`}>{creator.filtered}</Link></p>
                ) : (
                  <p>No piece matches this filter.</p>
                )}
              </section>
            ) : null}
            <div className="task-actions">
              <Link className="button" href={`/profile/${creator.account_id}`}>View portfolio</Link>
              <form action={toggleSavedCreator}>
                <input type="hidden" name="creatorId" value={creator.account_id} />
                <input type="hidden" name="back" value={back} />
                <button className="button button-quiet" type="submit">{saved.has(creator.account_id) ? "Saved" : "Save creator"}</button>
              </form>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
