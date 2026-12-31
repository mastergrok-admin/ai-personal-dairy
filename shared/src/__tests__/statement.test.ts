// cspell:disable -- bank narration samples
import { describe, it, expect } from "vitest";
import { parseStatement, parseStatementDate } from "../utils/statement";

describe("parseStatementDate", () => {
  it.each([
    ["05/12/26", "2026-12-05"],
    ["05/12/2026", "2026-12-05"],
    ["5-Dec-2026", "2026-12-05"],
    ["05 Dec 2026", "2026-12-05"],
    ["2026-12-05", "2026-12-05"],
    ["31/02/2026", null],
    ["Total", null],
  ])("%s → %s", (input, expected) => expect(parseStatementDate(input)).toBe(expected));
});

describe("parseStatement", () => {
  it("reads separate debit and credit columns below account details", () => {
    const { rows } = parseStatement(
      [
        "Account No :,XXXX1234",
        "Statement from 01/12/2026 to 31/12/2026",
        "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
        '05/12/26,"UPI-SWIGGY, BANGALORE",123,05/12/26,"1,250.50",,"98,749.50"',
        '06/12/26,ACME SALARY DEC,124,06/12/26,,"1,00,000.00","1,98,749.50"',
        "Total,,,,1250.50,100000.00,",
      ].join("\r\n"),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ date: "2026-12-05", description: "UPI-SWIGGY, BANGALORE", amount: 1250.5, direction: "debit", category: "eating_out" });
    expect(rows[1]).toMatchObject({ amount: 100000, direction: "credit", source: "salary" });
  });

  it("reads tab-separated files", () => {
    const { rows } = parseStatement(
      "Txn Date\tValue Date\tDescription\tDebit\tCredit\tBalance\n5 Dec 2026\t5 Dec 2026\tBESCOM BILL\t900.00\t \t100.00",
    );
    expect(rows[0]).toMatchObject({ amount: 900, direction: "debit", category: "utilities" });
  });

  it("reads one amount column with a Dr/Cr marker", () => {
    const { rows } = parseStatement(
      "Date,Description,Amount,Dr / Cr\n05-12-2026,UBER RIDE,250,DR\n06-12-2026,Interest,10,CR",
    );
    expect(rows.map((r) => r.direction)).toEqual(["debit", "credit"]);
  });

  it("reads signed amounts and markers inside the amount", () => {
    const { rows } = parseStatement("Date,Details,Amount\n05-12-2026,A,-250\n06-12-2026,B,300.00 Dr\n07-12-2026,C,40 Cr");
    expect(rows.map((r) => [r.direction, r.amount])).toEqual([["debit", 250], ["debit", 300], ["credit", 40]]);
  });

  it("skips amounts whose direction is unknown instead of guessing", () => {
    expect(parseStatement("Date,Details,Amount\n05-12-2026,A,250")).toEqual({ rows: [], skipped: 1 });
  });

  it("flags transfers between the user's own accounts", () => {
    const { rows } = parseStatement("Date,Narration,Debit,Credit\n05/12/2026,CREDIT CARD PAYMENT HDFC,5000,");
    expect(rows[0].likelyTransfer).toBe(true);
  });

  it("rejects files with no transaction table", () => {
    expect(() => parseStatement("hello,world")).toThrow("No transactions found");
  });
});
