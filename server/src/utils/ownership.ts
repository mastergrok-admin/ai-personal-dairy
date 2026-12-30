import { prisma } from "../models/prisma.js";
import { NotFoundError } from "./errors.js";

/** Rejects a familyMemberId that belongs to another user. */
export async function assertFamilyMember(userId: string, familyMemberId: string): Promise<void> {
  const member = await prisma.familyMember.findFirst({
    where: { id: familyMemberId, userId },
    select: { id: true },
  });
  if (!member) throw new NotFoundError("Family member not found");
}
