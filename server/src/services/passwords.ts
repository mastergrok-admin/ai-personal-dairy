import crypto from "crypto";
import { prisma } from "../models/prisma.js";
import { comparePassword, hashPassword } from "./auth.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";

const RESET_EXPIRY_MINUTES = 60;
const RESET_COOLDOWN_MINUTES = 2;

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** Sets a new password and signs the user out everywhere. */
async function setPassword(userId: string, newPassword: string): Promise<void> {
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.deleteMany({ where: { userId } }),
    prisma.passwordReset.deleteMany({ where: { userId } }),
  ]);
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError("User not found");
  if (!user.passwordHash) {
    throw new ValidationError("Your account has no password yet. Use \"Forgot password\" to set one");
  }
  if (!(await comparePassword(currentPassword, user.passwordHash))) {
    throw new ValidationError("Your current password is incorrect");
  }
  await setPassword(userId, newPassword);
}

/**
 * Returns null when no email should be sent: unknown or inactive account, or
 * one was sent moments ago. Callers must not reveal which.
 */
export async function createPasswordReset(
  email: string,
): Promise<{ user: { name: string; email: string }; token: string } | null> {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { passwordReset: true },
  });
  if (!user?.isActive) return null;

  const cooldownStart = new Date(Date.now() - RESET_COOLDOWN_MINUTES * 60 * 1000);
  if (user.passwordReset && user.passwordReset.createdAt > cooldownStart) return null;

  const token = crypto.randomBytes(32).toString("hex");
  const data = {
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + RESET_EXPIRY_MINUTES * 60 * 1000),
    createdAt: new Date(),
  };
  await prisma.passwordReset.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...data },
    update: data,
  });
  return { user: { name: user.name, email: user.email }, token };
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const reset = await prisma.passwordReset.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!reset || reset.expiresAt < new Date() || !reset.user.isActive) {
    throw new ValidationError("This reset link is invalid or has expired. Request a new one");
  }
  await setPassword(reset.userId, newPassword);
}
