import { prisma } from "../models/prisma.js";
import { toPaise } from "../utils/money.js";
import { assertFamilyMember } from "../utils/ownership.js";

function fiscalYearMonths(fiscalYear: string): Array<{ year: number; month: { gte: number } | { lte: number } }> {
  const startYear = parseInt(fiscalYear.split("-")[0], 10);
  return [
    { year: startYear, month: { gte: 4 } },
    { year: startYear + 1, month: { lte: 3 } },
  ];
}

export async function listSalarySlips(userId: string, fiscalYear?: string) {
  return prisma.salarySlip.findMany({
    where: { userId, ...(fiscalYear ? { OR: fiscalYearMonths(fiscalYear) } : {}) },
    include: { familyMember: { select: { name: true, relationship: true } } },
    orderBy: [{ year: "desc" }, { month: "desc" }],
  });
}

export async function createSalarySlip(
  userId: string,
  data: {
    familyMemberId: string;
    month: number;
    year: number;
    employerName: string;
    grossSalary: number;
    basic?: number;
    hra?: number;
    specialAllow?: number;
    otherAllow?: number;
    pfDeduction?: number;
    professionalTax?: number;
    tdsDeducted?: number;
    otherDeductions?: number;
    netTakeHome?: number;
  }
) {
  await assertFamilyMember(userId, data.familyMemberId);
  const deductions =
    (data.pfDeduction ?? 0) +
    (data.professionalTax ?? 0) +
    (data.tdsDeducted ?? 0) +
    (data.otherDeductions ?? 0);
  return prisma.salarySlip.create({
    data: {
      userId,
      familyMemberId: data.familyMemberId,
      month: data.month,
      year: data.year,
      employerName: data.employerName,
      grossSalary: toPaise(data.grossSalary),
      basic: toPaise(data.basic ?? 0),
      hra: toPaise(data.hra ?? 0),
      specialAllow: toPaise(data.specialAllow ?? 0),
      otherAllow: toPaise(data.otherAllow ?? 0),
      pfDeduction: toPaise(data.pfDeduction ?? 0),
      professionalTax: toPaise(data.professionalTax ?? 0),
      tdsDeducted: toPaise(data.tdsDeducted ?? 0),
      otherDeductions: toPaise(data.otherDeductions ?? 0),
      netTakeHome: toPaise(data.netTakeHome ?? Math.max(0, data.grossSalary - deductions)),
    },
    include: { familyMember: { select: { name: true, relationship: true } } },
  });
}

export async function updateSalarySlip(id: string, userId: string, data: {
  employerName?: string;
  grossSalary?: number;
  basic?: number;
  hra?: number;
  specialAllow?: number;
  otherAllow?: number;
  pfDeduction?: number;
  professionalTax?: number;
  tdsDeducted?: number;
  otherDeductions?: number;
  netTakeHome?: number;
}) {
  return prisma.salarySlip.update({
    where: { id, userId },
    data: {
      ...(data.employerName && { employerName: data.employerName }),
      ...(data.grossSalary !== undefined && { grossSalary: toPaise(data.grossSalary) }),
      ...(data.basic !== undefined && { basic: toPaise(data.basic) }),
      ...(data.hra !== undefined && { hra: toPaise(data.hra) }),
      ...(data.specialAllow !== undefined && { specialAllow: toPaise(data.specialAllow) }),
      ...(data.otherAllow !== undefined && { otherAllow: toPaise(data.otherAllow) }),
      ...(data.pfDeduction !== undefined && { pfDeduction: toPaise(data.pfDeduction) }),
      ...(data.professionalTax !== undefined && { professionalTax: toPaise(data.professionalTax) }),
      ...(data.tdsDeducted !== undefined && { tdsDeducted: toPaise(data.tdsDeducted) }),
      ...(data.otherDeductions !== undefined && { otherDeductions: toPaise(data.otherDeductions) }),
      ...(data.netTakeHome !== undefined && { netTakeHome: toPaise(data.netTakeHome) }),
    },
    include: { familyMember: { select: { name: true, relationship: true } } },
  });
}

export async function deleteSalarySlip(id: string, userId: string) {
  // Hard delete: a soft-deleted row would block re-adding the same member + month.
  return prisma.salarySlip.delete({ where: { id, userId } });
}

export async function getSalarySlipSummary(userId: string, fiscalYear: string) {
  const slips = await listSalarySlips(userId, fiscalYear);
  const byMemberMap = new Map<string, {
    familyMemberId: string; name: string; totalGross: number; totalTds: number; totalNet: number
  }>();

  for (const slip of slips) {
    const key = slip.familyMemberId;
    const existing = byMemberMap.get(key) ?? {
      familyMemberId: key,
      name: slip.familyMember?.name ?? key,
      totalGross: 0,
      totalTds: 0,
      totalNet: 0,
    };
    existing.totalGross += Number(slip.grossSalary);
    existing.totalTds += Number(slip.tdsDeducted);
    existing.totalNet += Number(slip.netTakeHome);
    byMemberMap.set(key, existing);
  }

  return {
    fiscalYear,
    totalGrossSalary: slips.reduce((s, sl) => s + Number(sl.grossSalary), 0),
    totalTdsDeducted: slips.reduce((s, sl) => s + Number(sl.tdsDeducted), 0),
    totalPfDeduction: slips.reduce((s, sl) => s + Number(sl.pfDeduction), 0),
    totalNetTakeHome: slips.reduce((s, sl) => s + Number(sl.netTakeHome), 0),
    byMember: Array.from(byMemberMap.values()),
  };
}
