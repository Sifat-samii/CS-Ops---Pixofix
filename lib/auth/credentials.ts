import argon2 from "argon2";

import type { PrismaClient } from "../../generated/prisma/client";
import type { AuthenticatedUser } from "./guards";
import {
  clearLoginFailures,
  isLoginAllowed,
  loginThrottleKey,
  recordLoginFailure,
} from "./rate-limit";
import { loginSchema, normalizeEmployeeId, type LoginInput } from "./validation";

export const INVALID_CREDENTIALS_MESSAGE =
  "The employee ID or password is invalid.";

const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,p=1,t=2$EdHMXG/iQEqNOkErN8fu+g$4+URf3ZkzmcjbD7yr+RTiwV82uVNmGttyCvhj+Vu2rg";

type InvalidCredentials = {
  ok: false;
  message: typeof INVALID_CREDENTIALS_MESSAGE;
};

export async function authenticateCredentials(
  prisma: PrismaClient,
  input: LoginInput,
  options: {
    now?: Date;
    rateLimitSecret: string;
  },
): Promise<AuthenticatedUser | InvalidCredentials> {
  const parsed = loginSchema.safeParse(input);
  const normalizedEmployeeId = normalizeEmployeeId(String(input.employeeId ?? ""));
  if (!parsed.success) {
    await argon2.verify(DUMMY_PASSWORD_HASH, String(input.password ?? ""));
    return invalidCredentials();
  }

  const now = options.now ?? new Date();
  const throttleKey = loginThrottleKey(normalizedEmployeeId, options.rateLimitSecret);
  if (!(await isLoginAllowed(prisma, throttleKey, now))) {
    await argon2.verify(DUMMY_PASSWORD_HASH, parsed.data.password);
    return invalidCredentials();
  }

  const user = await prisma.user.findUnique({
    where: { employeeId: parsed.data.employeeId },
    include: { credential: true },
  });
  const passwordHash = user?.credential?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const passwordMatches = await argon2.verify(passwordHash, parsed.data.password);
  const canSignIn =
    passwordMatches && user?.accountStatus === "ACTIVE" && Boolean(user.credential);

  if (!canSignIn || !user) {
    await recordLoginFailure(prisma, throttleKey, now);
    return invalidCredentials();
  }

  await clearLoginFailures(prisma, throttleKey);
  return {
    id: user.id,
    employeeId: user.employeeId,
    name: user.name,
    designation: user.designation,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

function invalidCredentials(): InvalidCredentials {
  return { ok: false, message: INVALID_CREDENTIALS_MESSAGE };
}
