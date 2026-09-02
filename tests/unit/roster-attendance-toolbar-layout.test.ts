import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "vitest";

test("current roster keeps the week filter and Reset on one row", () => {
  const source = readFileSync(
    resolve(process.cwd(), "app/components/roster-board.tsx"),
    "utf8",
  );
  const toolbar = source.slice(
    source.indexOf('className="mb-5 flex flex-wrap items-center justify-between gap-3"'),
    source.indexOf("<FormError message={error ?? undefined} />"),
  );

  expect(toolbar).toContain("This week");
  expect(toolbar).toContain("Next week");
  expect(toolbar).toContain("<AdminRosterActions");
  expect(source).not.toContain("actions={\n          canEdit ? (\n            <AdminRosterActions");
});

test("attendance day board shows count cards beside Refresh", () => {
  const source = readFileSync(
    resolve(process.cwd(), "app/components/attendance-board.tsx"),
    "utf8",
  );
  const toolbar = source.slice(
    source.indexOf('className="mb-5 flex flex-wrap items-center justify-between gap-3"'),
    source.indexOf("{board.rows.length === 0 ? ("),
  );

  expect(toolbar).toContain("<CountCard");
  expect(toolbar).toContain('label="Present"');
  expect(toolbar).toContain("<RefreshButton");
  expect(source).toContain('title="Day board"');
  expect(source).toContain("inline-flex items-center gap-2 rounded-lg");
  expect(source).not.toContain("xl:grid-cols-6");
  expect(source).toContain('aria-label={`${label} ${value}`}');
  expect(source).not.toContain("actions={<RefreshButton />}");
});

test("attendance record keeps month arrows and Day board in the summary header", () => {
  const source = readFileSync(
    resolve(process.cwd(), "app/components/attendance-record.tsx"),
    "utf8",
  );
  const header = source.slice(
    source.indexOf('<section className="ui-panel mb-5 overflow-hidden p-0">'),
    source.indexOf('<div className="grid divide-y divide-border'),
  );

  expect(header).toContain('aria-label="Previous month"');
  expect(header).toContain('aria-label="Next month"');
  expect(header).toContain("<AttendanceDayPicker");
  expect(source).not.toContain("actions={\n          <div className=\"flex items-center gap-2\">");
});
