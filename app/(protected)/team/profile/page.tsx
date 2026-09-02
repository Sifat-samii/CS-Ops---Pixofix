import { TeamProfileWorkspace } from "../../../components/team-profile-workspace";
import { ProfileEditRequestReview } from "../../../components/profile-edit-request-review";
import { requireRole } from "../../../../lib/auth/guards";
import { getPrismaClient } from "../../../../lib/prisma";
import { listPendingProfileEditRequests } from "../../../../lib/team/server/profile-edit-request-service";
import {
  getTeamProfileStatsByUserIds,
  listTeamMembers,
} from "../../../../lib/team/server/team-service";

export default async function TeamProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ member?: string }>;
}) {
  const viewer = await requireRole(["ADMIN"]);
  const members = await listTeamMembers(getPrismaClient());
  const [query, requests, statsByUserId] = await Promise.all([
    searchParams,
    listPendingProfileEditRequests(getPrismaClient()),
    getTeamProfileStatsByUserIds(
      getPrismaClient(),
      members.map((member) => member.id),
    ),
  ]);
  const ticketsResolvedByUserId = Object.fromEntries(
    Object.entries(statsByUserId).map(([userId, profileStats]) => [
      userId,
      profileStats.ticketsResolved,
    ]),
  );

  return (
    <>
      <TeamProfileWorkspace
        initialEmployeeId={query.member}
        members={members}
        ticketsResolvedByUserId={ticketsResolvedByUserId}
        viewerId={viewer.id}
        topContent={
          requests.length ? (
            <section className="mb-5">
              <h2 className="mb-3 text-sm font-semibold">Profile edit requests</h2>
              <ul className="ui-panel overflow-hidden p-0">
                {requests.map((request) => (
                  <ProfileEditRequestReview
                    employeeId={request.employeeId}
                    key={request.id}
                    requestId={request.id}
                    userName={request.userName}
                  />
                ))}
              </ul>
            </section>
          ) : null
        }
      />
    </>
  );
}
