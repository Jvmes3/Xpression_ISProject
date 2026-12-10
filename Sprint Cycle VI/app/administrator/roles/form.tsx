"use client";

import { useState } from "react";
import { SuggestInput } from "../../components/SuggestInput";
import { uniqueSuggestions } from "../../components/suggestions";
import { assignAccountRole } from "../../lib/actions";

const roles = ["Creator", "Mentor", "Talent Scout", "Moderator", "Administrator"];

export type RolePerson = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
};

export function RoleForm({ people }: { people: RolePerson[] }) {
  const [accountId, setAccountId] = useState("");
  const [role, setRole] = useState("");
  const person = people.find((item) => item.id === accountId);
  const suggestions = uniqueSuggestions(people.map((item) => ({
    value: item.id,
    label: item.name,
    hint: item.status === "active" ? item.role : `${item.role} · ${item.status}`,
    match: item.email,
  })));

  return (
    <form className="form panel" action={assignAccountRole}>
      <label>
        Name
        <SuggestInput
          mode="choice"
          name="accountId"
          required
          suggestions={suggestions}
          placeholder="Search a name"
          ariaLabel="Search a name"
          onValue={(value) => {
            const found = people.find((item) => item.id === value);
            setAccountId(value);
            setRole(found?.role || "");
          }}
        />
      </label>
      {person ? (
        <>
          <p className="meta-line">{person.email} · Current role: {person.role}</p>
          <label>
            Role
            <select name="role" required value={role} onChange={(event) => setRole(event.target.value)}>
              {roles.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <button className="button" type="submit">Save role</button>
        </>
      ) : null}
    </form>
  );
}
