import writeExcelFile, { type Cell, type Row } from "write-excel-file/node";
import { INCOME_SOURCE_LABELS, PASSIVE_INCOME_TYPE_LABELS, type IncomeSource, type PassiveIncomeType } from "@diary/shared";
import { prisma } from "../models/prisma.js";
import { getSalarySlipSummary, listSalarySlips } from "./salarySlips.js";
import { getTaxSummary } from "./tax.js";

const MONEY = "#,##,##0.00";
const DEDUCTION_LABELS: Record<string, string> = {
  epf: "80C: EPF (employee share)",
  ppf: "80C: PPF",
  elss: "80C: ELSS funds",
  nsc: "80C: NSC",
  kvp: "80C: KVP",
  homeLoanPrincipal: "80C: Home loan principal (estimate)",
  lifeInsurance: "80C: Life insurance",
  childrenTuition: "80C: Children's tuition",
  sec80C_other: "80C: Other",
  sec80C_total: "80C total, after the limit",
  sec80D: "80D: Health insurance",
  sec80E: "80E: Education loan interest",
  sec80G: "80G: Donations",
  sec24b: "24(b): Home loan interest",
  hra: "HRA exemption",
};

const bold = (value: string): Cell => ({ value, fontWeight: "bold" });
const rupees = (paise: number | bigint, isBold = false): Cell => ({
  value: Number(paise) / 100,
  type: Number,
  format: MONEY,
  ...(isBold && { fontWeight: "bold" }),
});
// Typed as text, so a description such as "=1+1" can never run as a formula
const text = (value: string | null | undefined): Cell => ({ value: value ?? "", type: String });
const date = (value: Date): Cell => ({ value, type: Date, format: "dd-mmm-yyyy" });
const monthOf = (month: number, year: number) =>
  text(new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }));

/** One workbook with everything a chartered accountant asks for at filing time. */
export async function buildTaxWorkbook(userId: string, fiscalYear: string): Promise<Buffer> {
  const startYear = Number(fiscalYear.split("-")[0]);
  const start = new Date(Date.UTC(startYear, 3, 1));
  const end = new Date(Date.UTC(startYear + 1, 3, 1));
  const [user, tax, slips, slipTotals, incomes, passive, deductions, gst, business, homeLoans] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    getTaxSummary(userId, fiscalYear),
    listSalarySlips(userId, fiscalYear),
    getSalarySlipSummary(userId, fiscalYear),
    prisma.income.findMany({
      where: { userId, isActive: true, fiscalYear },
      include: { familyMember: { select: { name: true } } },
      orderBy: [{ year: "asc" }, { month: "asc" }],
    }),
    prisma.passiveIncome.findMany({ where: { userId, isActive: true, date: { gte: start, lt: end } }, orderBy: { date: "asc" } }),
    prisma.taxDeduction.findMany({ where: { userId, isActive: true, fiscalYear }, orderBy: { section: "asc" } }),
    prisma.gSTEntry.findMany({ where: { userId, fiscalYear }, orderBy: [{ year: "asc" }, { month: "asc" }] }),
    prisma.businessProfile.findUnique({ where: { userId } }),
    prisma.loan.findMany({ where: { userId, isActive: true, loanType: "home" } }),
  ]);

  const passiveTotal = passive.reduce((s, p) => s + Number(p.amount), 0);
  const passiveTds = passive.reduce((s, p) => s + Number(p.tdsDeducted), 0);
  const blank: Row = [null];

  const summary: Row[] = [
    [bold(`Tax records for FY ${fiscalYear}`)],
    [text(user.name)],
    [text("Entered in FinDiary by the user. Check against Form 16, Form 26AS and the AIS before filing.")],
    blank,
    [bold("Income"), bold("Amount (₹)")],
    [text("Salary"), rupees(tax.income.salary)],
    [text("Business"), rupees(tax.income.business)],
    [text("Rental"), rupees(tax.income.rental)],
    [text("Other"), rupees(tax.income.other)],
    [text("Agricultural (exempt)"), rupees(tax.income.agriculturalIncome)],
    [text("Dividends and interest"), rupees(passiveTotal)],
    blank,
    [bold("TDS already deducted"), bold("Amount (₹)")],
    [text("From salary slips"), rupees(slipTotals.totalTdsDeducted)],
    [text("From dividends and interest"), rupees(passiveTds)],
    [bold("Total"), rupees(slipTotals.totalTdsDeducted + passiveTds, true)],
    blank,
    [bold("Deductions (old regime)"), bold("Amount (₹)")],
    ...Object.entries(DEDUCTION_LABELS)
      .map(([key, label]): [string, number] => [label, Number((tax.deductions as Record<string, number>)[key] ?? 0)])
      .filter(([, amount]) => amount > 0)
      .map(([label, amount]): Row => [text(label), rupees(amount)]),
  ];

  const sheets = [
    { sheet: "Summary", data: summary, columns: [{ width: 44 }, { width: 18 }] },
    {
      sheet: "Income",
      data: [
        ["Month", "Person", "Source", "Amount (₹)", "Notes"].map(bold),
        ...incomes.map((i): Row => [
          monthOf(i.month, i.year), text(i.familyMember.name), text(INCOME_SOURCE_LABELS[i.source as IncomeSource]),
          rupees(i.amount), text(i.description),
        ]),
      ],
      columns: [{ width: 12 }, { width: 20 }, { width: 22 }, { width: 16 }, { width: 36 }],
    },
    {
      sheet: "Salary slips",
      data: [
        ["Month", "Person", "Employer", "Gross (₹)", "Basic (₹)", "HRA (₹)", "PF (₹)", "Professional tax (₹)", "TDS (₹)", "Take-home (₹)"].map(bold),
        ...[...slips].reverse().map((s): Row => [
          monthOf(s.month, s.year), text(s.familyMember.name), text(s.employerName), rupees(s.grossSalary), rupees(s.basic),
          rupees(s.hra), rupees(s.pfDeduction), rupees(s.professionalTax), rupees(s.tdsDeducted), rupees(s.netTakeHome),
        ]),
      ],
      columns: [{ width: 12 }, { width: 20 }, { width: 24 }, ...Array.from({ length: 7 }, () => ({ width: 16 }))],
    },
    {
      sheet: "Dividends and interest",
      data: [
        ["Date", "Type", "From", "Amount (₹)", "TDS (₹)", "Notes"].map(bold),
        ...passive.map((p): Row => [
          date(p.date), text(PASSIVE_INCOME_TYPE_LABELS[p.incomeType as PassiveIncomeType]), text(p.source),
          rupees(p.amount), rupees(p.tdsDeducted), text(p.notes),
        ]),
      ],
      columns: [{ width: 14 }, { width: 26 }, { width: 28 }, { width: 16 }, { width: 14 }, { width: 36 }],
    },
    {
      sheet: "Deductions entered",
      data: [
        ["Section", "Description", "Amount (₹)"].map(bold),
        ...deductions.map((d): Row => [text(d.section.replace(/^sec/, "").replace(/_/g, " ")), text(d.description), rupees(d.amount)]),
      ],
      columns: [{ width: 34 }, { width: 40 }, { width: 16 }],
    },
    {
      sheet: "Home loans",
      data: [
        ["Lender", "Outstanding (₹)", "Rate (%)", "EMI (₹)"].map(bold),
        ...homeLoans.map((l): Row => [text(l.lenderName), rupees(l.outstandingAmount), { value: l.interestRate, type: Number }, rupees(l.emiAmount)]),
      ],
      columns: [{ width: 28 }, { width: 18 }, { width: 10 }, { width: 16 }],
    },
    ...(business || gst.length > 0
      ? [{
          sheet: "GST",
          data: [
            [text([business?.businessName, business?.gstNumber].filter(Boolean).join(", "))],
            ["Month", "Turnover (₹)", "Taxable value (₹)", "CGST (₹)", "SGST (₹)", "IGST (₹)", "Input credit (₹)", "Net payable (₹)", "Filed on"].map(bold),
            ...gst.map((g): Row => [
              monthOf(g.month, g.year), rupees(g.turnover), rupees(g.taxableValue), rupees(g.cgst), rupees(g.sgst), rupees(g.igst),
              rupees(g.itcClaimed), rupees(g.netGstPayable), g.filed && g.filedDate ? date(g.filedDate) : text("Not filed"),
            ]),
          ] as Row[],
          columns: [{ width: 12 }, ...Array.from({ length: 8 }, () => ({ width: 17 }))],
        }]
      : []),
  ];
  return writeExcelFile(sheets).toBuffer();
}
