import type { AppRole } from "../../auth/authorization";
import { hashPassword } from "../../auth/password";
import {
  revokeAllAuthSessions,
  summarizeAuthSessions,
} from "../../auth/sessions";
import {
  normalizeEmployeeId,
  strongPassword,
} from "../../auth/validation";
import {
  assertCanChangeRole,
  assertCanChangeStatus,
  assertCanResetPassword,
  type TeamAccountStatus,
} from "../domain/account-guards";
import {
  composePersonName,
  normalizeOptionalEmail,
  normalizeOptionalPhone,
  normalizeOptionalProfileText,
  parseJoiningDateInput,
  requireTrimmedText,
  TEAM_ERRORS,
} from "../domain/contact";
import type { Prisma, PrismaClient } from "../../../generated/prisma/client";
import { isUniqueConstraintViolation } from "../../prisma-errors";
import { addActiveUserToOpenChannels } from "../../messages/server/message-service";

type Db = PrismaClient | Prisma.TransactionClient;

const memberInclude = {
  credential: { select: { id: true, updatedAt: true } },
  sessions: {
    select: { lastActiveAt: true, expiresAt: true, revokedAt: true },
  },
} satisfies Prisma.UserInclude;

export type TeamMemberRecord = {
  id: string;
  employeeId: string;
  name: string;
  designation: string;
  avatarKey: string | null;
  role: AppRole;
  accountStatus: TeamAccountStatus;
  email: string | null;
  phone: string | null;
  department: string | null;
  teamLabel: string | null;
  managerName: string | null;
  timeZone: string | null;
  location: string | null;
  birthDate: Date | null;
  nationalId: string | null;
  emergencyContact: string | null;
  gender: "FEMALE" | "MALE" | "NON_BINARY" | "PREFER_NOT_TO_SAY" | null;
  joiningDate: Date | null;
  updatedAt: Date;
  hasCredential: boolean;
  mustChangePassword: boolean;
  activeSessionCount: number;
  lastActiveAt: Date | null;
  passwordChangedAt: Date | null;
};

export type CreateTeamUserInput = {
  actorId: string;
  employeeId: string;
  name: string;
  designation: string;
  role: AppRole;
  password: string;
  confirmPassword: string;
  email?: string | null;
  phone?: string | null;
  joiningDate?: string | null;
};

export type UpdateTeamProfileInput = {
  actorId: string;
  employeeId: string;
  firstName: string;
  lastName?: string | null;
  designation: string;
  email?: string | null;
  phone?: string | null;
  joiningDate?: string | null;
  department?: string | null;
  teamLabel?: string | null;
  managerName?: string | null;
  timeZone?: string | null;
  location?: string | null;
  birthDate?: string | null;
  nationalId?: string | null;
  emergencyContact?: string | null;
  gender?: string | null;
};

function requireEmployeeId(value: string): string {
  const employeeId = normalizeEmployeeId(value);
  if (!/^\d{1,32}$/.test(employeeId)) {
    throw new Error(TEAM_ERRORS.INVALID_EMPLOYEE_ID);
  }
  return employeeId;
}

function normalizeGender(value: string | null | undefined): "FEMALE" | "MALE" | "NON_BINARY" | "PREFER_NOT_TO_SAY" | null {
  const normalized = value?.trim() ?? "";
  if (normalized === "") return null;
  if (normalized === "FEMALE" || normalized === "MALE" || normalized === "NON_BINARY" || normalized === "PREFER_NOT_TO_SAY") return normalized;
  throw new Error("Choose a valid gender.");
}
function requireRole(value: string): AppRole {
  if (value !== "ADMIN" && value !== "CS_EXECUTIVE") {
    throw new Error("Choose Admin or CS Executive.");
  }
  return value;
}

function toRecord(user: {
  avatarKey: string | null;
  id: string;
  employeeId: string;
  name: string;
  designation: string;
  role: AppRole;
  accountStatus: TeamAccountStatus;
  email: string | null;
  phone: string | null;
  department: string | null;
  teamLabel: string | null;
  managerName: string | null;
  timeZone: string | null;
  location: string | null;
  birthDate: Date | null;
  nationalId: string | null;
  emergencyContact: string | null;
  gender: "FEMALE" | "MALE" | "NON_BINARY" | "PREFER_NOT_TO_SAY" | null;
  joiningDate: Date | null;
  updatedAt: Date;
  credential?: { id: string; updatedAt?: Date } | null;
  mustChangePassword: boolean;
  sessions?: Array<{
    lastActiveAt: Date;
    expiresAt: Date;
    revokedAt: Date | null;
  }>;
}): TeamMemberRecord {
  const summary = summarizeAuthSessions(user.sessions ?? []);
  return {
    id: user.id,
    employeeId: user.employeeId,
    name: user.name,
    designation: user.designation,
    role: user.role,
    accountStatus: user.accountStatus,
    avatarKey: user.avatarKey,
    email: user.email,
    phone: user.phone,
    department: user.department,
    teamLabel: user.teamLabel,
    managerName: user.managerName,
    timeZone: user.timeZone,
    location: user.location,
    birthDate: user.birthDate,
    nationalId: user.nationalId,
    emergencyContact: user.emergencyContact,
    gender: user.gender,
    joiningDate: user.joiningDate,
    updatedAt: user.updatedAt,
    hasCredential: Boolean(user.credential),
    mustChangePassword: user.mustChangePassword,
    activeSessionCount: summary.activeCount,
    lastActiveAt: summary.lastActiveAt,
    passwordChangedAt: user.credential?.updatedAt ?? null,
  };
}

async function countActiveAdmins(db: Db): Promise<number> {
  return db.user.count({
    where: { role: "ADMIN", accountStatus: "ACTIVE" },
  });
}

async function findMemberByEmployeeId(db: Db, employeeId: string) {
  const user = await db.user.findUnique({
    where: { employeeId },
    include: memberInclude,
  });
  if (!user) {
    throw new Error(TEAM_ERRORS.NOT_FOUND);
  }
  return user;
}

export async function listTeamMembers(
  prisma: PrismaClient,
  filter: { search?: string } = {},
): Promise<TeamMemberRecord[]> {
  const search = filter.search?.trim() ?? "";
  const digits = search.replace(/\D/g, "");
  const users = await prisma.user.findMany({
    where:
      search === ""
        ? undefined
        : {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              ...(digits.length > 0
                ? [{ employeeId: { contains: digits } }]
                : []),
            ],
          },
    include: memberInclude,
    orderBy: [{ accountStatus: "asc" }, { role: "asc" }, { name: "asc" }, { employeeId: "asc" }],
  });
  return users.map(toRecord);
}

export async function getTeamMember(
  prisma: PrismaClient,
  employeeId: string,
): Promise<TeamMemberRecord> {
  return toRecord(
    await findMemberByEmployeeId(prisma, requireEmployeeId(employeeId)),
  );
}

export async function createTeamUser(
  prisma: PrismaClient,
  input: CreateTeamUserInput,
): Promise<TeamMemberRecord> {
  const employeeId = requireEmployeeId(input.employeeId);
  const name = requireTrimmedText(input.name, TEAM_ERRORS.INVALID_NAME);
  const designation = requireTrimmedText(
    input.designation,
    TEAM_ERRORS.INVALID_DESIGNATION,
  );
  const role = requireRole(input.role);
  const email = normalizeOptionalEmail(input.email);
  const phone = normalizeOptionalPhone(input.phone);
  const joiningDate = parseJoiningDateInput(input.joiningDate);
  if (input.password !== input.confirmPassword) {
    throw new Error(TEAM_ERRORS.PASSWORD_MISMATCH);
  }
  const password = strongPassword.safeParse(input.password);
  if (!password.success) {
    throw new Error(password.error.issues[0]?.message ?? "Use a stronger password.");
  }
  const passwordHash = await hashPassword(password.data);

  try {
    return await prisma.$transaction(async (transaction) => {
      const existingId = await transaction.user.findUnique({
        where: { employeeId },
        select: { id: true },
      });
      if (existingId) {
        throw new Error(TEAM_ERRORS.DUPLICATE_EMPLOYEE_ID);
      }
      if (email) {
        const existingEmail = await transaction.user.findUnique({
          where: { email },
          select: { id: true },
        });
        if (existingEmail) {
          throw new Error(TEAM_ERRORS.DUPLICATE_EMAIL);
        }
      }

      const user = await transaction.user.create({
        data: {
          employeeId,
          name,
          designation,
          role,
          email,
          phone,
          joiningDate,
          department: "Customer Support",
          accountStatus: "ACTIVE",
          mustChangePassword: true,
          credential: { create: { passwordHash } },
        },
        include: memberInclude,
      });
      await transaction.auditLog.create({
        data: {
          actorId: input.actorId,
          targetId: user.id,
          action: "TEAM_USER_CREATED",
          details: { employeeId, role },
        },
      });
      await addActiveUserToOpenChannels(transaction, user.id);
      return toRecord(user);
    });
  } catch (error) {
    if (error instanceof Error && error.message === TEAM_ERRORS.DUPLICATE_EMPLOYEE_ID) {
      throw error;
    }
    if (error instanceof Error && error.message === TEAM_ERRORS.DUPLICATE_EMAIL) {
      throw error;
    }
    if (isUniqueConstraintViolation(error, "employeeId")) {
      throw new Error(TEAM_ERRORS.DUPLICATE_EMPLOYEE_ID);
    }
    if (isUniqueConstraintViolation(error, "email")) {
      throw new Error(TEAM_ERRORS.DUPLICATE_EMAIL);
    }
    throw error;
  }
}

function optionalInput<T>(
  value: string | null | undefined,
  parse: (value: string | null | undefined) => T,
): T | undefined {
  return value === undefined ? undefined : parse(value);
}

function keepCurrent<T>(current: T, next: T | undefined): T {
  return next === undefined ? current : next;
}

export async function updateTeamProfile(
  prisma: PrismaClient,
  input: UpdateTeamProfileInput,
): Promise<TeamMemberRecord> {
  const employeeId = requireEmployeeId(input.employeeId);
  const name = composePersonName(input.firstName, input.lastName ?? "");
  const designation = requireTrimmedText(
    input.designation,
    TEAM_ERRORS.INVALID_DESIGNATION,
  );
  const parsed = {
    email: optionalInput(input.email, normalizeOptionalEmail),
    phone: optionalInput(input.phone, normalizeOptionalPhone),
    joiningDate: optionalInput(input.joiningDate, parseJoiningDateInput),
    department: optionalInput(input.department, normalizeOptionalProfileText),
    teamLabel: optionalInput(input.teamLabel, normalizeOptionalProfileText),
    managerName: optionalInput(input.managerName, normalizeOptionalProfileText),
    timeZone: optionalInput(input.timeZone, normalizeOptionalProfileText),
    location: optionalInput(input.location, normalizeOptionalProfileText),
    birthDate: optionalInput(input.birthDate, parseJoiningDateInput),
    nationalId: optionalInput(input.nationalId, normalizeOptionalProfileText),
    emergencyContact: optionalInput(
      input.emergencyContact,
      normalizeOptionalProfileText,
    ),
    gender: optionalInput(input.gender, normalizeGender),
  };

  try {
    return await prisma.$transaction(async (transaction) => {
      const current = await findMemberByEmployeeId(transaction, employeeId);
      const email = keepCurrent(current.email, parsed.email);
      const phone = keepCurrent(current.phone, parsed.phone);
      const joiningDate = keepCurrent(current.joiningDate, parsed.joiningDate);
      const department = keepCurrent(current.department, parsed.department);
      const teamLabel = keepCurrent(current.teamLabel, parsed.teamLabel);
      const managerName = keepCurrent(current.managerName, parsed.managerName);
      const timeZone = keepCurrent(current.timeZone, parsed.timeZone);
      const location = keepCurrent(current.location, parsed.location);
      const birthDate = keepCurrent(current.birthDate, parsed.birthDate);
      const nationalId = keepCurrent(current.nationalId, parsed.nationalId);
      const emergencyContact = keepCurrent(
        current.emergencyContact,
        parsed.emergencyContact,
      );
      const gender = keepCurrent(current.gender, parsed.gender);
      if (email) {
        const existingEmail = await transaction.user.findFirst({
          where: { email, NOT: { id: current.id } },
          select: { id: true },
        });
        if (existingEmail) {
          throw new Error(TEAM_ERRORS.DUPLICATE_EMAIL);
        }
      }

      const fields: string[] = [];
      if (name !== current.name) fields.push("name");
      if (designation !== current.designation) fields.push("designation");
      if (email !== current.email) fields.push("email");
      if (phone !== current.phone) fields.push("phone");
      if (department !== current.department) fields.push("department");
      if (teamLabel !== current.teamLabel) fields.push("teamLabel");
      if (managerName !== current.managerName) fields.push("managerName");
      if (timeZone !== current.timeZone) fields.push("timeZone");
      if (location !== current.location) fields.push("location");
      const currentBirthDate = current.birthDate?.toISOString().slice(0, 10) ?? null;
      const nextBirthDate = birthDate?.toISOString().slice(0, 10) ?? null;
      if (currentBirthDate !== nextBirthDate) fields.push("birthDate");
      if (nationalId !== current.nationalId) fields.push("nationalId");
      if (emergencyContact !== current.emergencyContact) {
        fields.push("emergencyContact");
      }
      if (gender !== current.gender) fields.push("gender");
      const currentJoining = current.joiningDate?.toISOString().slice(0, 10) ?? null;
      const nextJoining = joiningDate?.toISOString().slice(0, 10) ?? null;
      if (currentJoining !== nextJoining) fields.push("joiningDate");

      const user = await transaction.user.update({
        where: { id: current.id },
        data: {
          name,
          designation,
          email,
          phone,
          joiningDate,
          teamLabel,
          managerName,
          timeZone,
          location,
          birthDate,
          nationalId,
          emergencyContact,
          gender,
          department,
        },
        include: memberInclude,
      });
      if (fields.length > 0) {
        await transaction.auditLog.create({
          data: {
            actorId: input.actorId,
            targetId: user.id,
            action: "TEAM_PROFILE_UPDATED",
            details: { fields },
          },
        });
      }
      return toRecord(user);
    });
  } catch (error) {
    if (error instanceof Error && error.message === TEAM_ERRORS.DUPLICATE_EMAIL) {
      throw error;
    }
    if (isUniqueConstraintViolation(error, "email")) {
      throw new Error(TEAM_ERRORS.DUPLICATE_EMAIL);
    }
    throw error;
  }
}

export async function changeTeamRole(
  prisma: PrismaClient,
  input: { actorId: string; employeeId: string; nextRole: AppRole },
): Promise<TeamMemberRecord> {
  const employeeId = requireEmployeeId(input.employeeId);
  const nextRole = requireRole(input.nextRole);
  return prisma.$transaction(async (transaction) => {
    const current = await findMemberByEmployeeId(transaction, employeeId);
    const activeAdminCount = await countActiveAdmins(transaction);
    assertCanChangeRole({
      actorId: input.actorId,
      target: {
        id: current.id,
        role: current.role,
        accountStatus: current.accountStatus,
        hasCredential: Boolean(current.credential),
      },
      nextRole,
      activeAdminCount,
    });
    const user = await transaction.user.update({
      where: { id: current.id },
      data: { role: nextRole },
      include: memberInclude,
    });
    if (current.role !== nextRole) {
      await revokeAllAuthSessions(transaction, user.id);
      await transaction.auditLog.create({
        data: {
          actorId: input.actorId,
          targetId: user.id,
          action: "TEAM_ROLE_CHANGED",
          details: { from: current.role, to: nextRole },
        },
      });
    }
    return toRecord(user);
  });
}

export async function resetTeamPassword(
  prisma: PrismaClient,
  input: {
    actorId: string;
    employeeId: string;
    password: string;
    confirmPassword: string;
  },
): Promise<TeamMemberRecord> {
  const employeeId = requireEmployeeId(input.employeeId);
  if (input.password !== input.confirmPassword) {
    throw new Error(TEAM_ERRORS.PASSWORD_MISMATCH);
  }
  const password = strongPassword.safeParse(input.password);
  if (!password.success) {
    throw new Error(password.error.issues[0]?.message ?? "Use a stronger password.");
  }
  const passwordHash = await hashPassword(password.data);

  return prisma.$transaction(async (transaction) => {
    const current = await findMemberByEmployeeId(transaction, employeeId);
    assertCanResetPassword({ actorId: input.actorId, targetId: current.id });
    await transaction.credential.upsert({
      where: { userId: current.id },
      create: { userId: current.id, passwordHash },
      update: { passwordHash },
    });
    const user = await transaction.user.update({
      where: { id: current.id },
      data: {
        accountStatus: "ACTIVE",
        mustChangePassword: true,
      },
      include: memberInclude,
    });
    await transaction.auditLog.create({
      data: {
        actorId: input.actorId,
        targetId: user.id,
        action: "TEAM_PASSWORD_RESET",
        details: { algorithm: "argon2id" },
      },
    });
    await revokeAllAuthSessions(transaction, user.id);
    await addActiveUserToOpenChannels(transaction, user.id);
    return toRecord(user);
  });
}

export async function setTeamAccountStatus(
  prisma: PrismaClient,
  input: {
    actorId: string;
    employeeId: string;
    nextStatus: Exclude<TeamAccountStatus, "PENDING_ACTIVATION">;
  },
): Promise<TeamMemberRecord> {
  const employeeId = requireEmployeeId(input.employeeId);
  return prisma.$transaction(async (transaction) => {
    const current = await findMemberByEmployeeId(transaction, employeeId);
    const activeAdminCount = await countActiveAdmins(transaction);
    assertCanChangeStatus({
      actorId: input.actorId,
      target: {
        id: current.id,
        role: current.role,
        accountStatus: current.accountStatus,
        hasCredential: Boolean(current.credential),
      },
      nextStatus: input.nextStatus,
      activeAdminCount,
    });
    const user = await transaction.user.update({
      where: { id: current.id },
      data: { accountStatus: input.nextStatus },
      include: memberInclude,
    });
    if (current.accountStatus !== input.nextStatus) {
      await revokeAllAuthSessions(transaction, user.id);
      await transaction.auditLog.create({
        data: {
          actorId: input.actorId,
          targetId: user.id,
          action: "TEAM_STATUS_CHANGED",
          details: { from: current.accountStatus, to: input.nextStatus },
        },
      });
    }
    if (input.nextStatus === "ACTIVE" && current.accountStatus !== "ACTIVE") {
      await addActiveUserToOpenChannels(transaction, user.id);
    }
    return toRecord(user);
  });
}

export async function getTeamProfileStats(
  prisma: PrismaClient,
  userId: string,
): Promise<{ ticketsResolved: number }> {
  const ticketsResolved = await prisma.ticket.count({
    where: {
      assignment: { assigneeId: userId },
      status: { in: ["RESOLVED", "CLOSED"] },
    },
  });
  return { ticketsResolved };
}

export async function getTeamProfileStatsByUserIds(
  prisma: PrismaClient,
  userIds: string[],
): Promise<Record<string, { ticketsResolved: number }>> {
  if (userIds.length === 0) {
    return {};
  }

  const rows = await prisma.ticketAssignment.groupBy({
    by: ["assigneeId"],
    where: {
      assigneeId: { in: userIds },
      ticket: { status: { in: ["RESOLVED", "CLOSED"] } },
    },
    _count: { _all: true },
  });
  const counts = new Map(
    rows.map((row) => [row.assigneeId, row._count._all]),
  );
  return Object.fromEntries(
    userIds.map((userId) => [
      userId,
      { ticketsResolved: counts.get(userId) ?? 0 },
    ]),
  );
}
