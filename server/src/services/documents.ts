import { prisma } from "../models/prisma.js";
import type { DocumentRecord, DocumentType } from "@prisma/client";
import { daysBetween } from "../utils/dates.js";
import { assertFamilyMember } from "../utils/ownership.js";

const EXPIRY_WARNING_DAYS = 60;

function withExpiry<T extends DocumentRecord>(doc: T) {
  const daysUntilExpiry = doc.expiryDate ? daysBetween(new Date(), doc.expiryDate) : null;
  return {
    ...doc,
    daysUntilExpiry,
    expired: daysUntilExpiry !== null && daysUntilExpiry < 0,
    expiringSoon:
      daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= EXPIRY_WARNING_DAYS,
  };
}

export async function listDocuments(userId: string, type?: DocumentType) {
  const docs = await prisma.documentRecord.findMany({
    where: { userId, isActive: true, ...(type ? { documentType: type } : {}) },
    include: { familyMember: { select: { name: true, relationship: true } } },
    orderBy: [{ expiryDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
  });
  return docs.map(withExpiry);
}

export async function createDocument(
  userId: string,
  data: {
    familyMemberId?: string;
    documentType: DocumentType;
    name: string;
    referenceNumber?: string;
    issueDate?: string;
    expiryDate?: string;
    physicalLocation?: string;
    digitalHint?: string;
    notes?: string;
  }
) {
  if (data.familyMemberId) await assertFamilyMember(userId, data.familyMemberId);
  const doc = await prisma.documentRecord.create({
    data: {
      userId,
      familyMemberId: data.familyMemberId ?? null,
      documentType: data.documentType,
      name: data.name,
      referenceNumber: data.referenceNumber ?? null,
      issueDate: data.issueDate ? new Date(data.issueDate) : null,
      expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
      physicalLocation: data.physicalLocation ?? null,
      digitalHint: data.digitalHint ?? null,
      notes: data.notes ?? null,
    },
    include: { familyMember: { select: { name: true, relationship: true } } },
  });
  return withExpiry(doc);
}

export async function updateDocument(
  id: string,
  userId: string,
  data: {
    name?: string;
    referenceNumber?: string;
    issueDate?: string | null;
    expiryDate?: string | null;
    physicalLocation?: string;
    digitalHint?: string;
    notes?: string;
  }
) {
  const doc = await prisma.documentRecord.update({
    where: { id, userId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.referenceNumber !== undefined && { referenceNumber: data.referenceNumber }),
      ...(data.issueDate !== undefined && { issueDate: data.issueDate ? new Date(data.issueDate) : null }),
      ...(data.expiryDate !== undefined && { expiryDate: data.expiryDate ? new Date(data.expiryDate) : null }),
      ...(data.physicalLocation !== undefined && { physicalLocation: data.physicalLocation }),
      ...(data.digitalHint !== undefined && { digitalHint: data.digitalHint }),
      ...(data.notes !== undefined && { notes: data.notes }),
    },
    include: { familyMember: { select: { name: true, relationship: true } } },
  });
  return withExpiry(doc);
}

export async function deleteDocument(id: string, userId: string) {
  return prisma.documentRecord.update({ where: { id, userId }, data: { isActive: false } });
}
