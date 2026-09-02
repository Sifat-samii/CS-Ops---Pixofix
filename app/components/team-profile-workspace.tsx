"use client";

import { Search, Users } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";

import type { TeamMemberRecord } from "../../lib/team/server/team-service";
import { PageHeader } from "./page-header";
import { PresenceAvatar } from "./presence-mark";
import { TeamProfileView } from "./team-profile";
import { UserAvatar } from "./user-avatar";

export function TeamProfileWorkspace({
  initialEmployeeId,
  members,
  ticketsResolvedByUserId,
  topContent,
  viewerId,
}: {
  initialEmployeeId?: string;
  members: TeamMemberRecord[];
  ticketsResolvedByUserId: Record<string, number>;
  topContent?: ReactNode;
  viewerId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const filteredMembers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return members;
    return members.filter((member) =>
      [member.name, member.employeeId, member.email, member.designation]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(needle)),
    );
  }, [members, query]);
  const activeCount = members.filter((member) => member.accountStatus !== "DISABLED").length;
  const disabledCount = members.length - activeCount;
  const selected =
    members.find((member) => member.employeeId === initialEmployeeId) ??
    filteredMembers[0] ??
    members[0];

  function selectMember(employeeId: string): void {
    const next = new URLSearchParams(searchParams.toString());
    next.set("member", employeeId);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <PageHeader
        kicker="Team"
        subtitle="Browse team profiles and manage personal information in one focused workspace."
        title="Profiles"
      />
      {topContent}
      <div className="grid min-h-0 flex-1 items-stretch gap-5 xl:grid-cols-[290px_minmax(0,1fr)]">
        <aside className="ui-panel flex h-full min-h-0 self-stretch flex-col overflow-hidden p-0">
          <div className="border-b border-border bg-white/[0.02] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent/12 text-accent">
                  <Users aria-hidden size={15} />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">Team members</h2>
                  <p className="text-xs text-muted">{activeCount} active{disabledCount ? ` · ${disabledCount} deactivated` : ""}</p>
                </div>
              </div>
            </div>
            <label className="relative mt-4 block">
              <span className="sr-only">Search team members</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" size={15} />
              <input
                className="ui-field w-full py-2 pr-9 pl-9 text-sm"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, ID, email..."
                type="search"
                value={query}
              />
            </label>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {filteredMembers.length ? (
              <ul className="space-y-1">
                {filteredMembers.map((member, index) => {
                  const active = member.id === selected?.id;
                  const deactivated = member.accountStatus === "DISABLED";
                  const startsDeactivated = deactivated && filteredMembers[index - 1]?.accountStatus !== "DISABLED";
                  return (
                    <li key={member.id}>{startsDeactivated ? <div className="mx-2 mt-3 mb-1 border-t border-border pt-3 text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">Deactivated</div> : null}
                      <button
                        aria-current={active ? "true" : undefined}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${active ? "bg-accent/12 text-text-primary shadow-sm ring-1 ring-accent/20" : deactivated ? "opacity-55 hover:bg-hover-fill" : "hover:bg-hover-fill"}`}
                        onClick={() => selectMember(member.employeeId)}
                        type="button"
                      >
                        <PresenceAvatar pipSize="sm" userId={member.id}>
                          <UserAvatar
                            className="h-10 w-10 rounded-full text-xs"
                            name={member.name}
                            size={40}
                            userId={member.id}
                            version={member.updatedAt.getTime()}
                          />
                        </PresenceAvatar>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{member.name}</span>
                          <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-muted"><span>#{member.employeeId}</span>{deactivated ? <span className="rounded-full bg-danger/10 px-1.5 py-0.5 font-sans text-[9px] font-semibold text-danger uppercase">Inactive</span> : null}</span>
                        </span>
                        {active ? <span className="h-5 w-1 rounded-full bg-accent" /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="grid place-items-center px-6 py-14 text-center">
                <Search aria-hidden className="text-muted" size={22} />
                <p className="mt-3 text-sm font-medium">No people found</p>
                <p className="mt-1 text-xs leading-5 text-muted">Try a name, employee ID, email, or designation.</p>
              </div>
            )}
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch">
          {selected ? (
            <TeamProfileView
              key={selected.id}
              canManageAvatar={selected.id === viewerId}
              embedded
              member={selected}
              ticketsResolved={ticketsResolvedByUserId[selected.id] ?? 0}
            />
          ) : (
            <div className="ui-panel-dashed min-h-[420px]">
              <p className="text-sm text-muted">Select a team member to open their profile.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}