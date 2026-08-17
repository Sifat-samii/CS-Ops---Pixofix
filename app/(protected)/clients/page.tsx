import { ClientDirectory } from "../../components/client-directory";
import { requireUser } from "../../../lib/auth/guards";
import {
  listClients,
  summarizeClients,
} from "../../../lib/clients/server/client-service";
import { getPrismaClient } from "../../../lib/prisma";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    country?: string;
    completeness?: string;
    house?: string;
  }>;
}) {
  const user = await requireUser();
  const query = await searchParams;
  const search = query.q?.trim() ?? "";
  const country = query.country?.trim() ?? "";
  const completeness =
    query.completeness === "complete" || query.completeness === "incomplete"
      ? query.completeness
      : "all";
  const houseAccount = query.house === "1";

  const prisma = getPrismaClient();
  const searched = await listClients(prisma, { search });
  const summary = summarizeClients(searched);
  const clients = await listClients(prisma, {
    search: search || undefined,
    country: country || undefined,
    completeness,
    houseAccount: houseAccount ? true : undefined,
  });

  return (
    <ClientDirectory
      canEdit={user.role === "ADMIN"}
      clients={clients}
      countries={summary.countries}
      country={country}
      completeness={completeness}
      houseAccount={houseAccount}
      search={search}
      summary={summary}
    />
  );
}
