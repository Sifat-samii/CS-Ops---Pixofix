import Link from "next/link";

import { ClientProfileView } from "../../../components/client-profile";
import { PageHeader } from "../../../components/page-header";
import { requireUser } from "../../../../lib/auth/guards";
import { CLIENT_ERRORS } from "../../../../lib/clients/domain/errors";
import {
  getClient,
  type ClientRecord,
} from "../../../../lib/clients/server/client-service";
import { getPrismaClient } from "../../../../lib/prisma";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const user = await requireUser();
  const { clientId } = await params;
  const client = await loadClient(clientId);
  if (!client) {
    return <MissingClient />;
  }
  return (
    <ClientProfileView canEdit={user.role === "ADMIN"} client={client} />
  );
}

async function loadClient(clientId: string): Promise<ClientRecord | null> {
  try {
    return await getClient(getPrismaClient(), clientId);
  } catch (error) {
    if (error instanceof Error && error.message === CLIENT_ERRORS.NOT_FOUND) {
      return null;
    }
    throw error;
  }
}

function MissingClient() {
  return (
    <section>
      <PageHeader kicker="Clients" title="Client unavailable" />
      <p className="mb-4 text-sm text-muted">This client could not be found.</p>
      <Link className="ui-btn ui-btn-primary px-4 py-2.5" href="/clients">
        Back to clients
      </Link>
    </section>
  );
}
