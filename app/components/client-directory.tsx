import Link from "next/link";

import type { ClientRecord } from "../../lib/clients/server/client-service";
import {
  completenessLabel,
  displayOptional,
  pocOf,
} from "../../lib/clients/server/presenters";
import { PageHeader } from "./page-header";

export function ClientDirectory({
  canEdit,
  clients,
  countries,
  country,
  completeness,
  houseAccount,
  search,
  summary,
}: {
  canEdit: boolean;
  clients: ClientRecord[];
  countries: string[];
  country: string;
  completeness: "all" | "complete" | "incomplete";
  houseAccount: boolean;
  search: string;
  summary: {
    total: number;
    complete: number;
    incomplete: number;
    houseAccounts: number;
  };
}) {
  const filteredEmpty = clients.length === 0;
  const noClientsAtAll = summary.total === 0 && search === "";

  return (
    <section>
      <PageHeader
        actions={
          canEdit ? (
            <Link className="ui-btn ui-btn-primary px-3 py-2" href="/clients/new">
              Add client
            </Link>
          ) : null
        }
        kicker="Clients"
        subtitle="Account directory for CS lookup. Incomplete rows still need a contact email."
        title="Clients"
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <FilterPill
          active={completeness === "all" && !houseAccount && country === ""}
          href={directoryHref({ search })}
          label={`All ${summary.total}`}
        />
        <FilterPill
          active={completeness === "incomplete"}
          href={directoryHref({ search, completeness: "incomplete" })}
          label={`Incomplete ${summary.incomplete}`}
          tone="warning"
        />
        <FilterPill
          active={completeness === "complete"}
          href={directoryHref({ search, completeness: "complete" })}
          label={`Complete ${summary.complete}`}
          tone="success"
        />
        <FilterPill
          active={houseAccount}
          href={directoryHref({ search, house: "1" })}
          label={`House ${summary.houseAccounts}`}
          tone="accent"
        />
      </div>

      <form
        action="/clients"
        className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
        method="get"
      >
        {completeness !== "all" ? (
          <input name="completeness" type="hidden" value={completeness} />
        ) : null}
        {houseAccount ? <input name="house" type="hidden" value="1" /> : null}
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <label className="sr-only" htmlFor="client-search">
            Search clients
          </label>
          <input
            className="ui-field w-full px-3 py-2 text-sm"
            defaultValue={search}
            id="client-search"
            name="q"
            placeholder="Search name, company, email"
            type="search"
          />
        </div>
        <div>
          <label className="sr-only" htmlFor="client-country">
            Country
          </label>
          <select
            className="ui-field px-3 py-2 text-sm"
            defaultValue={country}
            id="client-country"
            name="country"
          >
            <option value="">All countries</option>
            {countries.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <button className="ui-btn px-3 py-2" type="submit">
          Filter
        </button>
      </form>

      {filteredEmpty ? (
        <div className="ui-panel-dashed">
          <div>
            <h2 className="text-lg font-semibold">
              {noClientsAtAll ? "No clients yet" : "No matching clients"}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted">
              {noClientsAtAll
                ? canEdit
                  ? "Import the contact CSV or add the first account."
                  : "No client accounts have been added yet."
                : "Nothing matches this search or filter."}
            </p>
            {noClientsAtAll && canEdit ? (
              <Link
                className="ui-btn ui-btn-primary mt-5 px-4 py-2.5"
                href="/clients/new"
              >
                Add client
              </Link>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="ui-panel overflow-x-auto">
          <table className="ui-table">
            <thead>
              <tr>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Country</th>
                <th className="px-4 py-3">Time zone</th>
                <th className="px-4 py-3">Point of contact</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => {
                const poc = pocOf(client);
                return (
                  <tr key={client.id}>
                    <td className="px-4 py-3">
                      <Link
                        className="font-medium hover:underline"
                        href={`/clients/${client.id}`}
                      >
                        {client.internalName}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted">
                        {client.companyName &&
                        client.companyName !== client.internalName
                          ? client.companyName
                          : "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {displayOptional(client.country).replace("Not set", "—")}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {displayOptional(client.timeZone).replace("Not set", "—")}
                    </td>
                    <td className="px-4 py-3">
                      {poc ? (
                        <div>
                          <p className="font-medium">{poc.name ?? "—"}</p>
                          {poc.email ? (
                            <a
                              className="text-xs text-accent hover:underline"
                              href={`mailto:${poc.email}`}
                            >
                              {poc.email}
                            </a>
                          ) : (
                            <p className="text-xs text-muted">No email</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`ui-pill border ${
                            client.complete
                              ? "border-success/30 bg-success/10 text-success"
                              : "border-warning/30 bg-warning/10 text-warning"
                          }`}
                        >
                          {completenessLabel(client.complete)}
                        </span>
                        {client.houseAccount ? (
                          <span className="ui-pill border border-accent/30 bg-accent/10 text-accent">
                            House
                          </span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function directoryHref({
  completeness,
  country,
  house,
  search,
}: {
  completeness?: string;
  country?: string;
  house?: string;
  search: string;
}): string {
  const params = new URLSearchParams();
  if (search) {
    params.set("q", search);
  }
  if (completeness) {
    params.set("completeness", completeness);
  }
  if (country) {
    params.set("country", country);
  }
  if (house) {
    params.set("house", house);
  }
  const query = params.toString();
  return query === "" ? "/clients" : `/clients?${query}`;
}

function FilterPill({
  active,
  href,
  label,
  tone,
}: {
  active: boolean;
  href: string;
  label: string;
  tone?: "success" | "warning" | "accent";
}) {
  const colors =
    tone === "success"
      ? "border-success/30 bg-success/10 text-success"
      : tone === "warning"
        ? "border-warning/30 bg-warning/10 text-warning"
        : tone === "accent"
          ? "border-accent/30 bg-accent/10 text-accent"
          : "border-border bg-white/5 text-muted";
  return (
    <Link
      className={`ui-pill border ${active ? colors : "border-border bg-transparent text-muted"}`}
      href={href}
    >
      {label}
    </Link>
  );
}
