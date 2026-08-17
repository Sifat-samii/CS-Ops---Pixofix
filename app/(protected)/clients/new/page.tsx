import { ClientForm } from "../../../components/client-form";
import { PageHeader } from "../../../components/page-header";
import { requireRole } from "../../../../lib/auth/guards";

export default async function NewClientPage() {
  await requireRole(["ADMIN"]);
  return (
    <section>
      <PageHeader
        kicker="Clients"
        subtitle="Internal name is required. Contacts can be added now or later."
        title="Add client"
      />
      <div className="ui-panel p-6">
        <ClientForm />
      </div>
    </section>
  );
}
