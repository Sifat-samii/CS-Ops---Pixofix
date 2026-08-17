import { z } from "zod";

export function normalizeEmployeeId(value: string): string {
  return value.normalize("NFKC").trim();
}

export const loginSchema = z
  .object({
    employeeId: z
      .string()
      .transform(normalizeEmployeeId)
      .pipe(z.string().regex(/^\d{1,32}$/, "Enter a valid employee ID.")),
    password: z.string().min(1, "Enter your password.").max(1024),
  })
  .strict();

export const strongPassword = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(1024)
  .regex(/[a-z]/, "Include a lowercase letter.")
  .regex(/[A-Z]/, "Include an uppercase letter.")
  .regex(/\d/, "Include a number.");

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(1024),
    newPassword: strongPassword,
    confirmPassword: z.string().min(1).max(1024),
  })
  .strict()
  .refine(({ confirmPassword, newPassword }) => confirmPassword === newPassword, {
    message: "New passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine(({ currentPassword, newPassword }) => currentPassword !== newPassword, {
    message: "Choose a password different from your current password.",
    path: ["newPassword"],
  });

export type LoginInput = z.input<typeof loginSchema>;
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
