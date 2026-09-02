"use client";

import { useLayoutEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { registerPageTitle } from "../../lib/shell/page-title";

export function PageHeader({
  actions,
  kicker,
  title,
  titleId,
}: {
  actions?: ReactNode;
  kicker?: string;
  subtitle?: string;
  title: string;
  titleId?: string;
}) {
  const pathname = usePathname();

  useLayoutEffect(() => {
    registerPageTitle({
      kicker,
      pathname,
      title,
      titleId: titleId ?? "page-title",
    });
    return () => {
      registerPageTitle(null);
    };
  }, [kicker, pathname, title, titleId]);

  if (!actions) {
    return null;
  }

  return (
    <div className="mb-5 flex justify-end">
      <div className="shrink-0">{actions}</div>
    </div>
  );
}
