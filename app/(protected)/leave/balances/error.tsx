"use client";

import { ModuleError } from "../../../components/module-status";

export default function Error({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return <ModuleError error={error} reset={reset} />;
}
