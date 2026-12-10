import { notFound } from "next/navigation";
import { PortfolioView } from "../../components/PortfolioView";
import { RoleProfile } from "../../components/RoleProfile";
import { creatorPortfolio } from "../../lib/records";
import { currentAccount } from "../../lib/session";
import { readDatabase } from "../../lib/store";
import { readAccountByEmail, readAccountById, readCreatorProfile } from "../../lib/writes";

export const dynamic = "force-dynamic";

const roleLabels: Record<string, string> = {
  moderator: "Community Moderator",
  administrator: "Administrator",
  Creator: "Creator",
  Mentor: "Creative Mentor",
  "Talent Scout": "Talent Scout",
  Moderator: "Community Moderator",
  Administrator: "Administrator",
};

function profileTab(value: string | undefined) {
  return value === "about" || value === "followers" || value === "following" ? value : "work";
}

export default async function PublicProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; media?: string; shelf?: string; report?: string; follow?: string; done?: string; word?: string }>;
}) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) notFound();
  const query = await searchParams;
  const tab = profileTab(query.tab);
  const viewer = await currentAccount();
  const staff = query.done === "sent"
    ? "The warning was sent. They can read it in Notifications."
    : query.done === "lifted"
      ? "The warning was removed."
      : query.done === "empty"
        ? "Write the warning before sending it."
        : query.done === "saved" && query.word
          ? `This account was ${query.word}.`
          : query.done === "self"
            ? "You cannot take that action on your own account."
            : query.done === "role"
              ? "Only an administrator can suspend or ban an account."
              : query.done === "missing"
                ? "That account is not in the database."
                : "";

  if (/^\d+$/.test(id)) {
    const portfolio = await creatorPortfolio(id, true);
    if (!portfolio) {
      const account = await readAccountById(Number(id));
      if (!account || account.status === "banned" || account.status === "deactivated") notFound();
      const mine = Boolean(
        viewer &&
          (viewer.email.toLowerCase() === String(account.email).toLowerCase() ||
            viewer.application?.xpressionEmail?.toLowerCase() === String(account.email).toLowerCase()),
      );
      const role = roleLabels[String(account.role)] || String(account.role);
      return (
        <RoleProfile
          accountId={Number(account.account_id)}
          name={String(account.name)}
          initial={String(account.name).slice(0, 1).toUpperCase()}
          role={String(account.role)}
          roleLabel={role}
          discipline={account.discipline || ""}
          bio={account.bio || ""}
          interests={account.interests || ""}
          mine={mine}
          report={query.report || ""}
          follow={query.follow || ""}
          staff={staff}
        />
      );
    }
    const profile = await readCreatorProfile(Number(id));
    const mine = Boolean(
      viewer &&
        (viewer.application?.xpressionEmail?.toLowerCase() === portfolio.person.email.toLowerCase() ||
          viewer.email.toLowerCase() === portfolio.person.email.toLowerCase()),
    );
    const shown = profile?.name || portfolio.person.name;
    return (
      <PortfolioView
        name={shown}
        initial={shown.slice(0, 1).toUpperCase()}
        discipline={profile?.discipline || portfolio.person.discipline || ""}
        bio={profile?.bio || ""}
        website={profile?.website_url || ""}
        music={profile?.music_url || ""}
        practices={profile?.practices || ""}
        interests={profile?.interests || ""}
        photoUrl={profile?.avatar_url || ""}
        openToCommissions={profile ? Boolean(profile.open_to_commissions) : Boolean(portfolio.person.open_to_commissions)}
        status={portfolio.person.status}
        works={portfolio.works}
        creatorId={id}
        mine={mine}
        tab={tab}
        media={query.media || ""}
        shelf={query.shelf || ""}
        report={query.report || ""}
        follow={query.follow || ""}
        staff={staff}
      />
    );
  }

  const person = readDatabase().accounts.find((account) => account.id === id);
  if (!person || person.status === "banned" || person.status === "deactivated") notFound();

  const record = await readAccountByEmail(person.email);
  const name = record?.name || person.displayName?.trim() || person.email;
  const role = roleLabels[record?.role || person.role] || person.role;
  const mine = Boolean(
    viewer &&
      (viewer.email.toLowerCase() === person.email.toLowerCase() ||
        viewer.application?.xpressionEmail?.toLowerCase() === person.email.toLowerCase()),
  );

  if (record?.role === "Creator") {
    const portfolio = await creatorPortfolio(String(record.account_id));
    if (portfolio) {
      return (
        <PortfolioView
          name={name}
          initial={name.slice(0, 1).toUpperCase()}
          discipline={record.discipline || portfolio.person.discipline || role}
          bio={record.bio || person.background || ""}
          website={record.website_url || ""}
          music={record.music_url || ""}
          practices={record.practices || ""}
          interests={record.interests || ""}
          photoUrl={record.avatar_url || ""}
          openToCommissions={Boolean(record.open_to_commissions)}
          status={role}
          works={portfolio.works}
          creatorId={String(record.account_id)}
          mine={mine}
          tab={tab}
          media={query.media || ""}
          shelf={query.shelf || ""}
          report={query.report || ""}
          follow={query.follow || ""}
          staff={staff}
        />
      );
    }
  }

  if (record) {
    return (
      <RoleProfile
        accountId={Number(record.account_id)}
        name={name}
        initial={name.slice(0, 1).toUpperCase()}
        role={String(record.role)}
        roleLabel={role}
        discipline={record.discipline || ""}
        bio={record.bio || person.background || ""}
        interests={record.interests || ""}
        website={record.website_url || ""}
        photoUrl={record.avatar_url || ""}
        mine={mine}
        tab={tab}
        report={query.report || ""}
        follow={query.follow || ""}
        staff={staff}
      />
    );
  }

  return (
    <main className="page">
      <section className="portfolio-head">
        <div className="portfolio-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</div>
        <div className="portfolio-id">
          <h1>{name}</h1>
          <p className="portfolio-fullname">{role}</p>
          <p className="portfolio-bio">{person.background?.trim() || "Background has not been added for this account."}</p>
        </div>
      </section>
    </main>
  );
}
