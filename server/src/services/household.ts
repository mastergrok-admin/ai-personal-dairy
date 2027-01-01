import crypto from "crypto";
import type { HouseholdRole as MemberRole } from "@prisma/client";
import type { HouseholdResponse } from "@diary/shared";
import { prisma } from "../models/prisma.js";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../utils/errors.js";

const INVITE_EXPIRY_DAYS = 7;
const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
const person = { select: { id: true, name: true, email: true } } as const;

export async function getHousehold(actorId: string): Promise<HouseholdResponse> {
  const membership = await prisma.householdMember.findUnique({ where: { userId: actorId } });
  const ownerId = membership?.ownerId ?? actorId;
  const [owner, members, invites] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: ownerId }, ...person }),
    prisma.householdMember.findMany({
      where: { ownerId },
      include: { user: person },
      orderBy: { createdAt: "asc" },
    }),
    membership
      ? []
      : prisma.householdInvite.findMany({
          where: { ownerId, expiresAt: { gt: new Date() } },
          orderBy: { createdAt: "desc" },
        }),
  ]);
  return {
    role: membership?.role ?? "owner",
    people: [
      { userId: owner.id, name: owner.name, email: owner.email, role: "owner" },
      ...members.map((m) => ({ userId: m.user.id, name: m.user.name, email: m.user.email, role: m.role })),
    ],
    invites: invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      expiresAt: i.expiresAt.toISOString(),
    })),
  };
}

async function assertOwner(actorId: string): Promise<void> {
  if (await prisma.householdMember.findUnique({ where: { userId: actorId } })) {
    throw new ForbiddenError("Only the person who owns these finances can do that");
  }
}

/** The token is returned once, for the link; only its hash is stored. Inviting again replaces it. */
export async function invite(ownerId: string, emailInput: string, role: MemberRole) {
  await assertOwner(ownerId);
  const email = emailInput.trim().toLowerCase();
  const owner = await prisma.user.findUniqueOrThrow({ where: { id: ownerId } });
  if (owner.email.toLowerCase() === email) throw new ValidationError("That's your own email address");
  const already = await prisma.householdMember.findFirst({
    where: { ownerId, user: { email: { equals: email, mode: "insensitive" } } },
  });
  if (already) throw new ConflictError("That person already has access");

  const token = crypto.randomBytes(32).toString("hex");
  const data = {
    role,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000),
  };
  await prisma.householdInvite.upsert({
    where: { ownerId_email: { ownerId, email } },
    create: { ownerId, email, ...data },
    update: data,
  });
  return { token, email, ownerName: owner.name };
}

export async function cancelInvite(ownerId: string, id: string): Promise<void> {
  await prisma.householdInvite.delete({ where: { id, ownerId } });
}

async function findInvite(token: string) {
  const found = await prisma.householdInvite.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { owner: { select: { name: true, isActive: true } } },
  });
  if (!found || found.expiresAt < new Date() || !found.owner.isActive) {
    throw new NotFoundError("This invitation is no longer valid. Ask for a new one");
  }
  return found;
}

export async function previewInvite(token: string) {
  const { email, role, owner } = await findInvite(token);
  return { email, role, ownerName: owner.name };
}

export async function acceptInvite(actorId: string, token: string): Promise<void> {
  const found = await findInvite(token);
  const actor = await prisma.user.findUniqueOrThrow({
    where: { id: actorId },
    include: { householdMembership: true, _count: { select: { householdMembers: true } } },
  });
  // A forwarded link must not let someone else in
  if (actor.email.toLowerCase() !== found.email) {
    throw new ForbiddenError(`This invitation is for ${found.email}. Sign in with that email to accept it`);
  }
  if (actor.householdMembership) {
    throw new ConflictError("You already share someone's finances. Leave that family first");
  }
  if (actor._count.householdMembers > 0) {
    throw new ConflictError("Other people use your finances. Remove their access first");
  }
  await prisma.$transaction([
    prisma.householdMember.create({ data: { userId: actorId, ownerId: found.ownerId, role: found.role } }),
    prisma.householdInvite.delete({ where: { id: found.id } }),
    // Invites sent earlier would otherwise let people into finances nobody is using
    prisma.householdInvite.deleteMany({ where: { ownerId: actorId } }),
  ]);
}

export async function changeRole(ownerId: string, userId: string, role: MemberRole): Promise<void> {
  await prisma.householdMember.update({ where: { userId, ownerId }, data: { role } });
}

/** Owners remove others; members can remove themselves. Their own records are untouched. */
export async function removeMember(actorId: string, userId: string): Promise<void> {
  await prisma.householdMember.delete({
    where: { userId, ...(actorId === userId ? {} : { ownerId: actorId }) },
  });
}
