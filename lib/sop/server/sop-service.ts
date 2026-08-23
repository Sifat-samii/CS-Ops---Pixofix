import type {
  Prisma,
  PrismaClient,
  SopStepPriority,
} from "../../../generated/prisma/client";
import type { AppRole } from "../../auth/authorization";
import { AuthorizationError } from "../../auth/guards";

type Actor = { id: string; role: AppRole };

const procedureInclude = {
  scenarios: {
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    include: {
      steps: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
    },
  },
} satisfies Prisma.SopProcedureInclude;

export async function listProcedures(
  prisma: PrismaClient,
  input: { search?: string; publishedOnly: boolean },
) {
  const search = input.search?.trim() ?? "";
  return prisma.sopProcedure.findMany({
    where: {
      ...(input.publishedOnly ? { published: true } : {}),
      ...(search
        ? {
            OR: [
              { code: { contains: search, mode: "insensitive" as const } },
              { title: { contains: search, mode: "insensitive" as const } },
              {
                description: {
                  contains: search,
                  mode: "insensitive" as const,
                },
              },
            ],
          }
        : {}),
    },
    include: procedureInclude,
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
  });
}

export async function getProcedure(
  prisma: PrismaClient,
  id: string,
  input: { publishedOnly?: boolean } = {},
) {
  return prisma.sopProcedure.findFirstOrThrow({
    where: { id, ...(input.publishedOnly ? { published: true } : {}) },
    include: procedureInclude,
  });
}

export async function createProcedure(
  prisma: PrismaClient,
  input: {
    actor: Actor;
    code: string;
    title: string;
    description?: string;
    roleTag?: string;
    clientTag?: string | null;
    categoryTag?: string | null;
    ruleText?: string;
    published?: boolean;
    sortOrder?: number;
  },
) {
  requireAdmin(input.actor);
  return prisma.sopProcedure.create({
    data: {
      code: requiredText(input.code, "Add a procedure code."),
      title: requiredText(input.title, "Add a procedure title."),
      description: input.description?.trim() ?? "",
      roleTag: input.roleTag?.trim() || "CS_EXECUTIVE",
      clientTag: optionalText(input.clientTag),
      categoryTag: optionalText(input.categoryTag),
      ruleText: input.ruleText?.trim() ?? "",
      published: input.published ?? false,
      sortOrder: input.sortOrder ?? 0,
    },
    include: procedureInclude,
  });
}

export async function updateProcedure(
  prisma: PrismaClient,
  input: {
    actor: Actor;
    procedureId: string;
    code?: string;
    title?: string;
    description?: string;
    roleTag?: string;
    clientTag?: string | null;
    categoryTag?: string | null;
    ruleText?: string;
    published?: boolean;
    sortOrder?: number;
  },
) {
  requireAdmin(input.actor);
  return prisma.sopProcedure.update({
    where: { id: input.procedureId },
    data: {
      ...(input.code === undefined
        ? {}
        : { code: requiredText(input.code, "Add a procedure code.") }),
      ...(input.title === undefined
        ? {}
        : { title: requiredText(input.title, "Add a procedure title.") }),
      ...(input.description === undefined
        ? {}
        : { description: input.description.trim() }),
      ...(input.roleTag === undefined
        ? {}
        : { roleTag: requiredText(input.roleTag, "Add a role tag.") }),
      ...(input.clientTag === undefined
        ? {}
        : { clientTag: optionalText(input.clientTag) }),
      ...(input.categoryTag === undefined
        ? {}
        : { categoryTag: optionalText(input.categoryTag) }),
      ...(input.ruleText === undefined
        ? {}
        : { ruleText: input.ruleText.trim() }),
      ...(input.published === undefined
        ? {}
        : { published: input.published }),
      ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
    },
    include: procedureInclude,
  });
}

export async function deleteProcedure(
  prisma: PrismaClient,
  input: { actor: Actor; procedureId: string },
): Promise<void> {
  requireAdmin(input.actor);
  await prisma.sopProcedure.delete({ where: { id: input.procedureId } });
}

export async function upsertScenario(
  prisma: PrismaClient,
  input: {
    actor: Actor;
    procedureId: string;
    scenarioId?: string;
    name: string;
    sortOrder?: number;
  },
) {
  requireAdmin(input.actor);
  const name = requiredText(input.name, "Add a scenario name.");
  if (!input.scenarioId) {
    const sortOrder =
      input.sortOrder ??
      (await prisma.sopScenario.count({
        where: { procedureId: input.procedureId },
      }));
    return prisma.sopScenario.create({
      data: { procedureId: input.procedureId, name, sortOrder },
      include: { steps: true },
    });
  }
  await prisma.sopScenario.findFirstOrThrow({
    where: { id: input.scenarioId, procedureId: input.procedureId },
  });
  return prisma.sopScenario.update({
    where: { id: input.scenarioId },
    data: {
      name,
      ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
    },
    include: { steps: true },
  });
}

export async function upsertStep(
  prisma: PrismaClient,
  input: SopStepInput & {
    actor: Actor;
    scenarioId: string;
    stepId?: string;
  },
) {
  requireAdmin(input.actor);
  const title = requiredText(input.title, "Add a step title.");
  const data = {
    title,
    description: input.description?.trim() ?? "",
    actionItem:
      input.actionItem?.trim() || "I confirm this step is complete.",
    appPath: optionalText(input.appPath),
    imageObjectKey: optionalText(input.imageObjectKey),
    priority: input.priority ?? "NORMAL",
  } satisfies Prisma.SopStepUpdateInput;
  if (!input.stepId) {
    const sortOrder =
      input.sortOrder ??
      (await prisma.sopStep.count({ where: { scenarioId: input.scenarioId } }));
    return prisma.sopStep.create({
      data: { ...data, scenarioId: input.scenarioId, sortOrder },
    });
  }
  await prisma.sopStep.findFirstOrThrow({
    where: { id: input.stepId, scenarioId: input.scenarioId },
  });
  return prisma.sopStep.update({
    where: { id: input.stepId },
    data: {
      ...data,
      ...(input.sortOrder === undefined ? {} : { sortOrder: input.sortOrder }),
    },
  });
}

export async function reorderSteps(
  prisma: PrismaClient,
  input: { actor: Actor; scenarioId: string; stepIds: string[] },
): Promise<void> {
  requireAdmin(input.actor);
  const stepIds = [...new Set(input.stepIds)];
  const stored = await prisma.sopStep.findMany({
    where: { scenarioId: input.scenarioId },
    select: { id: true },
  });
  if (
    stepIds.length !== stored.length ||
    stored.some(({ id }) => !stepIds.includes(id))
  ) {
    throw new Error("Reorder every step in this scenario.");
  }
  await prisma.$transaction(async (transaction) => {
    for (const [sortOrder, id] of stepIds.entries()) {
      await transaction.sopStep.update({
        where: { id },
        data: { sortOrder },
      });
    }
  });
}

function requireAdmin(actor: Actor): void {
  if (actor.role !== "ADMIN") throw new AuthorizationError("FORBIDDEN");
}

function requiredText(value: string, message: string): string {
  const text = value.trim();
  if (!text) throw new Error(message);
  return text;
}

function optionalText(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  return text || null;
}

export type SopStepInput = {
  title: string;
  description?: string;
  actionItem?: string;
  appPath?: string | null;
  imageObjectKey?: string | null;
  priority?: SopStepPriority;
  sortOrder?: number;
};
