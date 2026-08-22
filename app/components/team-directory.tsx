import Link from "next/link";

import type { TeamMemberRecord } from "../../lib/team/server/team-service";
import { displayContact, displayRole } from "../../lib/team/server/presenters";
import { PageHeader } from "./page-header";
import { PersonName } from "./presence-mark";
import { StatusPill } from "./team-status";

export function TeamDirectory({
  members,
  search,
}: {
  members: TeamMemberRecord[];
  search: string;
}) {
  return (
    <section>
      <PageHeader
        actions={
          <form action="/team/profile" className="flex gap-2" method="get">
            <label className="sr-only" htmlFor="team-search">
              Search team members
            </label>
            <input
              className="ui-field w-full px-3 py-2 text-sm sm:w-64"
              defaultValue={search}
              id="team-search"
              name="q"
              placeholder="Search name or ID"
              type="search"
            />
            <button className="ui-btn px-3 py-2" type="submit">
              Search
            </button>
          </form>
        }
        kicker="Team"
        subtitle="All employees. Open a row to view that person’s profile."
        title="Profile"
      />

      {members.length === 0 ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">
              {search ? "No matching people" : "No team members yet"}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              {search
                ? "No team members match this search."
                : "Add the first person from User Management."}
            </p>
            {search ? null : (
              <Link
                className="ui-btn ui-btn-primary mt-5 px-4 py-2.5"
                href="/team/user-management"
              >
                Open User Management
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="ui-panel overflow-x-auto">
          <table className="ui-table">
            <thead className="text-xs tracking-[0.12em] text-muted uppercase">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Designation</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Email</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr className="border-t border-border" key={member.id}>
                  <td className="px-4 py-3 font-medium">
                    <Link
                      className="hover:underline"
                      href={`/team/profile/${member.employeeId}`}
                    >
                      <PersonName name={member.name} userId={member.id} />
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-accent">
                    {member.employeeId}
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {member.designation}
                  </td>
                  <td className="px-4 py-3">{displayRole(member.role)}</td>
                  <td className="px-4 py-3">
                    <StatusPill status={member.accountStatus} />
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {displayContact(member.email)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
