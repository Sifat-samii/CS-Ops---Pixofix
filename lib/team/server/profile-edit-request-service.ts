import type { PrismaClient } from "../../../generated/prisma/client";
import { notifyUser } from "../../notifications/server/notification-service";
import {
  composePersonName,
  normalizeOptionalEmail,
  normalizeOptionalPhone,
  normalizeOptionalProfileText,
  parseJoiningDateInput,
} from "../domain/contact";
 type GenderValue = "FEMALE" | "MALE" | "NON_BINARY" | "PREFER_NOT_TO_SAY";

 export type ProfileEditRequestRecord = {
   id: string;
   userId: string;
   userName: string;
   employeeId: string;
   status: "PENDING" | "APPROVED" | "REJECTED";
   createdAt: Date;
 };

 function normalizeGender(value: string | null | undefined): GenderValue | null {
   const normalized = value?.trim() ?? "";
   if (normalized === "") return null;
   if (normalized === "FEMALE" || normalized === "MALE" || normalized === "NON_BINARY" || normalized === "PREFER_NOT_TO_SAY") return normalized;
   throw new Error("Choose a valid gender.");
 }

 export async function requestOwnProfileEdit(db: PrismaClient, userId: string) {
   return db.$transaction(async (transaction) => {
     const existing = await transaction.profileEditRequest.findFirst({
       where: { userId, status: { in: ["PENDING", "APPROVED"] } },
       orderBy: { createdAt: "desc" },
     });
     if (existing) return existing;
     const request = await transaction.profileEditRequest.create({ data: { userId } });
     const user = await transaction.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, employeeId: true } });
     const admins = await transaction.user.findMany({ where: { role: "ADMIN", accountStatus: "ACTIVE" }, select: { id: true } });
     await Promise.all(admins.map((admin) => notifyUser(transaction, {
       userId: admin.id,
       title: "Profile edit request",
        type: "PROFILE_EDIT_REQUEST",
       body: `${user.name} (${user.employeeId}) requested permission to edit their profile.`,
       dedupeKey: `profile-edit-request:${request.id}:${admin.id}`,
     })));
     return request;
   });
 }

 export async function listPendingProfileEditRequests(db: PrismaClient): Promise<ProfileEditRequestRecord[]> {
   const requests = await db.profileEditRequest.findMany({
     where: { status: "PENDING" },
     orderBy: { createdAt: "asc" },
     include: { user: { select: { name: true, employeeId: true } } },
   });
   return requests.map((request) => ({ ...request, userName: request.user.name, employeeId: request.user.employeeId }));
 }

 export async function reviewProfileEditRequest(db: PrismaClient, input: { actorId: string; requestId: string; decision: "APPROVED" | "REJECTED" }) {
   return db.$transaction(async (transaction) => {
     const request = await transaction.profileEditRequest.findFirst({ where: { id: input.requestId, status: "PENDING" } });
     if (!request) throw new Error("This profile edit request is no longer pending.");
     const updated = await transaction.profileEditRequest.update({ where: { id: request.id }, data: { status: input.decision, reviewerId: input.actorId, reviewedAt: new Date() } });
     await transaction.auditLog.create({ data: { actorId: input.actorId, targetId: request.userId, action: "PROFILE_EDIT_REQUEST_REVIEWED", details: { requestId: request.id, decision: input.decision } } });
     await notifyUser(transaction, {
       userId: request.userId,
       title: input.decision === "APPROVED" ? "Profile edit approved" : "Profile edit declined",
       type: "PROFILE_EDIT_REQUEST",
       body: input.decision === "APPROVED"
         ? "An Admin approved your profile edit request. Open your profile to make changes."
         : "An Admin declined your profile edit request.",
       dedupeKey: `profile-edit-decision:${request.id}`,
     });
     return updated;
   });
 }

 export async function latestOwnProfileEditStatus(
   db: PrismaClient,
   userId: string,
 ): Promise<ProfileEditRequestRecord["status"] | null> {
   const latest = await db.profileEditRequest.findFirst({
     where: { userId },
     orderBy: { createdAt: "desc" },
     select: { status: true },
   });
   return latest?.status ?? null;
 }

 export async function updateOwnProfile(db: PrismaClient, input: { userId: string; firstName: string; lastName?: string | null; email?: string | null; phone?: string | null; location?: string | null; birthDate?: string | null; nationalId?: string | null; emergencyContact?: string | null; gender?: string | null; }) {
   const name = composePersonName(input.firstName, input.lastName ?? "");
   const email = normalizeOptionalEmail(input.email);
   const phone = normalizeOptionalPhone(input.phone);
   const location = normalizeOptionalProfileText(input.location);
   const birthDate = parseJoiningDateInput(input.birthDate);
   const nationalId = normalizeOptionalProfileText(input.nationalId);
   const emergencyContact = normalizeOptionalProfileText(input.emergencyContact);
   const gender = normalizeGender(input.gender);
   return db.$transaction(async (transaction) => {
     const request = await transaction.profileEditRequest.findFirst({ where: { userId: input.userId, status: "APPROVED" }, orderBy: { createdAt: "desc" } });
     if (!request) throw new Error("An Admin must approve your profile edit request before you can save changes.");
     if (email) {
       const existing = await transaction.user.findFirst({ where: { email, NOT: { id: input.userId } }, select: { id: true } });
       if (existing) throw new Error("That email is already in use.");
     }
     const user = await transaction.user.update({ where: { id: input.userId }, data: { name, email, phone, location, birthDate, nationalId, emergencyContact, gender } });
     await transaction.profileEditRequest.update({ where: { id: request.id }, data: { status: "REJECTED" } });
     await transaction.auditLog.create({ data: { actorId: input.userId, targetId: input.userId, action: "OWN_PROFILE_UPDATED", details: { requestId: request.id } } });
     return user;
   });
 }
