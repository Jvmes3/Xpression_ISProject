import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { saveCategoryChange } from "../../lib/actions";
import { listCategories } from "../../lib/finish";
import { currentAccount } from "../../lib/session";

export const dynamic = "force-dynamic";

const lockedMedia = new Set(["Writing", "Visual art", "Music"]);

const notes: Record<string, string> = {
  saved: "The genre list is updated.",
  removed: "That genre was removed.",
  name: "Use a genre name of 40 characters or fewer.",
  kind: "Choose two genres.",
  pair: "Choose two different genres.",
  same: "That name is already used by another genre.",
  locked: "Writing, Visual art, and Music are the kinds of work on a post. Add a genre instead.",
  missing: "That genre is not in the list.",
};

export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) {
    return <RoleSignIn role="administrator" title="Categories" next="/administrator/categories" signedInAs={account ? accountLabel(account) : undefined} />;
  }
  const params = await searchParams;
  const genres = (await listCategories()).filter((item) => item.kind !== "media" || !lockedMedia.has(String(item.name)));
  return (
    <main className="page">
      <p className="eyebrow">Administrator</p>
      <h1>Creative categories</h1>
      <p className="lede">Add a genre. It shows up in the filter next to the search bar and when someone creates a post. Rename one, turn it off, remove it, or merge two genres into one name. Writing, visual art, and music stay the kinds of work.</p>
      {params.category && notes[params.category] ? <p className="note">{notes[params.category]}</p> : null}
      <form className="form panel" action={saveCategoryChange}>
        <input type="hidden" name="intent" value="add" />
        <label>
          New genre
          <input name="name" required maxLength={40} placeholder="For example, film or performance" />
        </label>
        <button className="button" type="submit">Add genre</button>
      </form>
      <div className="task-list">
        {genres.map((item) => (
          <form key={item.category_id} className="panel" action={saveCategoryChange}>
            <input type="hidden" name="categoryId" value={item.category_id} />
            {Number(item.active) ? null : <p className="flag">inactive</p>}
            <label>
              Name
              <input name="name" required maxLength={40} defaultValue={String(item.name)} />
            </label>
            <label className="check-line">
              <input type="checkbox" name="active" value="yes" defaultChecked={Boolean(item.active)} />
              Show when creating a post
            </label>
            <div className="task-actions">
              <button className="button" type="submit">Save genre</button>
              <button className="button button-quiet" type="submit" name="intent" value="remove">Remove</button>
            </div>
          </form>
        ))}
      </div>
      <form className="form panel" action={saveCategoryChange}>
        <input type="hidden" name="intent" value="merge" />
        <h2>Merge</h2>
        <p>Choose two genres and merge them into one name.</p>
        <label>
          First genre
          <select name="firstId" required>
            {genres.map((item) => <option key={`first-${item.category_id}`} value={item.category_id}>{item.name}</option>)}
          </select>
        </label>
        <label>
          Second genre
          <select name="secondId" required>
            {genres.map((item) => <option key={`second-${item.category_id}`} value={item.category_id}>{item.name}</option>)}
          </select>
        </label>
        <label>
          Name
          <input name="name" required maxLength={40} placeholder="The name both genres become" />
        </label>
        <button className="button" type="submit">Merge genres</button>
      </form>
    </main>
  );
}
