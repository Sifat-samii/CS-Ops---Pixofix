import type { ReactNode } from "react";

export function PageHeader({
  actions,
  kicker,
  subtitle,
  title,
  titleId,
}: {
  actions?: ReactNode;
  kicker?: string;
  subtitle?: string;
  title: string;
  titleId?: string;
}) {
  return (
    <div
      className={
        actions
          ? "mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          : "mb-5"
      }
    >
      <div className="min-w-0">
        {kicker ? <p className="ui-kicker">{kicker}</p> : null}
        <h1 className={`ui-title ${kicker ? "mt-1" : ""}`} id={titleId}>
          {title}
        </h1>
        {subtitle ? <p className="ui-subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </div>
  );
}
