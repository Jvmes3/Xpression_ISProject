import Link from "next/link";

export function PersonLink({
  id,
  name,
  photo = "",
  className = "",
}: {
  id: number | string;
  name: string;
  photo?: string;
  className?: string;
}) {
  const classes = className ? `person-link ${className}` : "person-link";
  const mark = (
    <>
      <span className="person-pic" aria-hidden="true">
        {photo ? <img src={photo} alt="" /> : name.trim().slice(0, 1).toUpperCase() || "?"}
      </span>
      <span>{name}</span>
    </>
  );
  if (!(Number(id) > 0)) return <span className={classes}>{mark}</span>;
  return <Link className={classes} href={`/profile/${id}`}>{mark}</Link>;
}

export function NameLink({
  id,
  name,
}: {
  id: number | string | null | undefined;
  name: string;
}) {
  const text = name.trim();
  if (!text) return null;
  if (!(Number(id) > 0)) return <span>{text}</span>;
  return <Link className="name-link" href={`/profile/${id}`}>{text}</Link>;
}
