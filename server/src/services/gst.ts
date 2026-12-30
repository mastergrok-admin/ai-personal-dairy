import { prisma } from "../models/prisma.js";
import { toPaise } from "../utils/money.js";
import { getFiscalYear } from "../utils/dates.js";
import { NotFoundError } from "../utils/errors.js";

/** Tax collected minus input credit; excess credit carries forward, so never negative. */
function netPayable(e: { cgst: bigint; sgst: bigint; igst: bigint; itcClaimed: bigint }): bigint {
  const net = e.cgst + e.sgst + e.igst - e.itcClaimed;
  return net > 0n ? net : 0n;
}

export async function getBusinessProfile(userId: string) {
  return prisma.businessProfile.findUnique({ where: { userId } });
}

export async function upsertBusinessProfile(
  userId: string,
  data: { businessName: string; gstNumber?: string; pan?: string; isComposition?: boolean }
) {
  return prisma.businessProfile.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
}

export async function listGSTEntries(userId: string, fiscalYear: string) {
  return prisma.gSTEntry.findMany({
    where: { userId, fiscalYear },
    orderBy: [{ year: "asc" }, { month: "asc" }],
  });
}

export async function createGSTEntry(
  userId: string,
  data: {
    month: number;
    year: number;
    turnover: number;
    taxableValue: number;
    cgst?: number;
    sgst?: number;
    igst?: number;
    itcClaimed?: number;
    notes?: string;
  }
) {
  const tax = {
    cgst: toPaise(data.cgst ?? 0),
    sgst: toPaise(data.sgst ?? 0),
    igst: toPaise(data.igst ?? 0),
    itcClaimed: toPaise(data.itcClaimed ?? 0),
  };
  return prisma.gSTEntry.create({
    data: {
      userId,
      month: data.month,
      year: data.year,
      fiscalYear: getFiscalYear(data.month, data.year),
      turnover: toPaise(data.turnover),
      taxableValue: toPaise(data.taxableValue),
      ...tax,
      netGstPayable: netPayable(tax),
      notes: data.notes ?? null,
    },
  });
}

export async function updateGSTEntry(
  id: string,
  userId: string,
  data: {
    turnover?: number;
    taxableValue?: number;
    cgst?: number;
    sgst?: number;
    igst?: number;
    itcClaimed?: number;
    filed?: boolean;
    filedDate?: string;
    notes?: string;
  }
) {
  const existing = await prisma.gSTEntry.findFirst({ where: { id, userId } });
  if (!existing) throw new NotFoundError("GST entry not found");

  const tax = {
    cgst: data.cgst !== undefined ? toPaise(data.cgst) : existing.cgst,
    sgst: data.sgst !== undefined ? toPaise(data.sgst) : existing.sgst,
    igst: data.igst !== undefined ? toPaise(data.igst) : existing.igst,
    itcClaimed: data.itcClaimed !== undefined ? toPaise(data.itcClaimed) : existing.itcClaimed,
  };
  return prisma.gSTEntry.update({
    where: { id, userId },
    data: {
      ...tax,
      netGstPayable: netPayable(tax),
      ...(data.turnover !== undefined && { turnover: toPaise(data.turnover) }),
      ...(data.taxableValue !== undefined && { taxableValue: toPaise(data.taxableValue) }),
      ...(data.filed !== undefined && {
        filed: data.filed,
        filedDate: data.filed ? new Date(data.filedDate ?? Date.now()) : null,
      }),
      ...(data.notes !== undefined && { notes: data.notes }),
    },
  });
}

export async function deleteGSTEntry(id: string, userId: string) {
  return prisma.gSTEntry.delete({ where: { id, userId } });
}

export async function getGSTSummary(userId: string, fiscalYear: string) {
  const entries = await listGSTEntries(userId, fiscalYear);
  const sum = (field: keyof typeof entries[0]) =>
    entries.reduce((s, e) => s + Number(e[field] as bigint), 0);
  return {
    fiscalYear,
    totalTurnover: sum("turnover"),
    totalTaxableValue: sum("taxableValue"),
    totalCgst: sum("cgst"),
    totalSgst: sum("sgst"),
    totalIgst: sum("igst"),
    totalItcClaimed: sum("itcClaimed"),
    totalNetGstPayable: sum("netGstPayable"),
    monthsFiled: entries.filter((e) => e.filed).length,
    monthsPending: entries.filter((e) => !e.filed).length,
    entries,
  };
}
