import { describe, expect, it } from "vitest";
import { parseReceipt, parseTransactionMessage } from "../utils/transactionText";

// cspell:disable
describe("parseTransactionMessage", () => {
  it.each([
    ["Rs.450.00 debited from A/c XX1234 on 02-01-27 to VPA swiggy.stores@icici (UPI Ref 700212345678). Not you? Call 18002586161",
      { amount: 450, date: "2027-01-02", description: "swiggy stores", category: "eating_out" }],
    ["INR 1,249.50 spent on HDFC Bank Card x1234 at BIGBASKET on 2027-01-03:18:22:10. Avl bal: INR 54,000.00",
      { amount: 1249.5, date: "2027-01-03", description: "BIGBASKET", category: "groceries" }],
    ["Sent Rs.250.00 From HDFC Bank A/C *1234 To Ramesh Kumar On 04/01/27 Ref 123456",
      { amount: 250, date: "2027-01-04", description: "Ramesh Kumar", category: "other" }],
    ["ICICI Bank Acct XX123 debited for Rs 899.00 on 05-Jan-27; AIRTEL PREPAID credited. UPI:712345678",
      { amount: 899, date: "2027-01-05", description: "AIRTEL PREPAID", category: "internet_mobile" }],
    ["Avl Bal Rs.12,000.00. Rs 2000 withdrawn at ATM on 06Jan27",
      { amount: 2000, date: "2027-01-06", description: "ATM", category: "other" }],
  ])("reads %s", (text, expected) => {
    expect(parseTransactionMessage(text)).toEqual({ kind: "expense", ...expected });
  });

  it("spots money coming in", () => {
    expect(parseTransactionMessage("Rs.90,000.00 credited to your A/c XX1234 on 01-01-27 by NEFT"))
      .toEqual({ kind: "credit", amount: 90000 });
  });

  it.each([
    "123456 is your OTP for the transaction of Rs.500 at AMAZON",
    "Your EMI of Rs 5,000 will be debited on 05-01-27",
    "Your account balance is Rs.5,000",
    "Hello, are we meeting today?",
  ])("ignores %s", (text) => {
    expect(parseTransactionMessage(text)).toEqual({ kind: "none" });
  });
});

describe("parseReceipt", () => {
  it("takes the grand total, not the subtotal, tax or change", () => {
    const text = `APOLLO PHARMACY\nMG Road, Bengaluru\nGSTIN 29AABCU9603R1ZP\nDate: 03/01/2027\nDolo 650  2  60.00\nSub Total 560.00\nGST 12% 67.20\nTotal Items 4\nGrand Total Rs. 627.20\nCash 700.00\nChange 72.80`;
    expect(parseReceipt(text)).toEqual({ amount: 627.2, date: "2027-01-03", description: "APOLLO PHARMACY", category: "medical" });
  });

  it("finds a figure pushed onto the next line", () => {
    expect(parseReceipt("Sri Krishna Cafe\nTOTAL\n₹ 1,340.00\nThank you")).toMatchObject({ amount: 1340, category: "eating_out" });
  });

  it("gives up without a total", () => {
    expect(parseReceipt("blurry text 12 34")).toBeNull();
  });
});
