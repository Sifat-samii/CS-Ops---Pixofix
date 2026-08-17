import { Clock3 } from "lucide-react";

import { PageHeader } from "./page-header";

export function ComingLater({ title }: { title: string }) {
  return (
    <section aria-labelledby="page-title">
      <PageHeader
        kicker="TUUO CS Ops"
        subtitle="This protected workspace is ready for its planned feature phase."
        title={title}
        titleId="page-title"
      />
      <div className="ui-panel-dashed">
        <div>
          <Clock3 className="mx-auto text-accent" size={28} />
          <h2 className="mt-3 text-base font-semibold tracking-tight">Coming later</h2>
          <p className="ui-subtitle mx-auto">
            No operational records are shown because this module is scheduled
            for a later phase.
          </p>
        </div>
      </div>
    </section>
  );
}
