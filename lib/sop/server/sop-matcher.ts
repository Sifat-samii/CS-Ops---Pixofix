import type { TicketCategory } from "../../../generated/prisma/client";

export type MatchableProcedure = {
  id: string;
  code: string;
  title: string;
  description: string;
  roleTag: string;
  clientTag: string | null;
  categoryTag: string | null;
  ruleText: string;
  published: boolean;
  sortOrder: number;
};

export type TicketSopContext = {
  category: TicketCategory;
  clientInternalName?: string;
  needsFirstResponse: boolean;
  hasFiles: boolean;
  hasClientDue: boolean;
};

type ProcedureReader<T extends MatchableProcedure> = {
  sopProcedure: {
    findMany: (input: {
      where: { published: true };
      orderBy: Array<{ sortOrder: "asc" } | { code: "asc" }>;
    }) => Promise<T[]>;
  };
};

export async function matchProcedures<T extends MatchableProcedure>(
  prisma: ProcedureReader<T>,
  input: TicketSopContext,
): Promise<T[]> {
  const procedures = await prisma.sopProcedure.findMany({
    where: { published: true },
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
  });
  return matchProcedureRecords(procedures, input);
}

export function matchProcedureRecords<T extends MatchableProcedure>(
  procedures: T[],
  input: TicketSopContext,
): T[] {
  return procedures
    .flatMap((procedure) => {
      const rank = matchRank(procedure, input);
      return rank === null ? [] : [{ procedure, rank }];
    })
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        left.procedure.sortOrder - right.procedure.sortOrder ||
        left.procedure.title.localeCompare(right.procedure.title),
    )
    .map(({ procedure }) => procedure);
}

function matchRank(
  procedure: MatchableProcedure,
  input: TicketSopContext,
): number | null {
  if (!procedure.published || procedure.code === "SOP-CS-04") return null;
  if (procedure.code === "SOP-CS-01") {
    return input.needsFirstResponse &&
      (input.category === "NEW_ORDER" || input.category === "COMMUNICATION")
      ? 1
      : null;
  }
  if (procedure.code === "SOP-CS-02") {
    return input.category === "REVISION" ||
      (input.category === "NEW_ORDER" && input.hasClientDue)
      ? 1
      : null;
  }
  if (procedure.code === "SOP-CS-03") {
    return input.hasFiles ? 1 : null;
  }

  const clientMatches =
    !procedure.clientTag ||
    procedure.clientTag.localeCompare(input.clientInternalName ?? "", undefined, {
      sensitivity: "accent",
    }) === 0;
  const categoryMatches =
    !procedure.categoryTag || procedure.categoryTag === input.category;
  if (!clientMatches || !categoryMatches) return null;
  if (procedure.clientTag && procedure.categoryTag) return 0;
  if (procedure.clientTag || procedure.categoryTag) return 1;
  return 2;
}
