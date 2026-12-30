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

/** Rejects a bankAccountId that belongs to another user. */
export async function assertBankAccount(userId: string, bankAccountId: string): Promise<void> {
  const account = await prisma.bankAccount.findFirst({
    where: { id: bankAccountId, userId },
    select: { id: true },
  });
  if (!account) throw new NotFoundError("Bank account not found");
}

/** Rejects a loan id that belongs to another user. */
export async function assertLoan(userId: string, loanId: string): Promise<void> {
  const loan = await prisma.loan.findFirst({
    where: { id: loanId, userId },
    select: { id: true },
  });
  if (!loan) throw new NotFoundError("Loan not found");
}

/** Rejects an insurance policy id that belongs to another user. */
export async function assertInsurancePolicy(userId: string, policyId: string): Promise<void> {
  const policy = await prisma.insurancePolicy.findFirst({
    where: { id: policyId, userId },
    select: { id: true },
  });
  if (!policy) throw new NotFoundError("Insurance policy not found");
}
