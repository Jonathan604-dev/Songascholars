import { describe, expect, it } from "vitest";
import {
  calculateAge,
  formatDate,
  formatDateTime,
  formatPhone,
  formatRwf,
  generateReference,
  slugify,
} from "@/lib/utils/formatters";
import { buildCsvContent } from "@/lib/utils/csv";

describe("formatters & utilities", () => {
  it("formats RWF without decimals", () => {
    expect(formatRwf(25000)).toBe("RWF 25,000");
    expect(formatRwf(0)).toBe("RWF 0");
  });

  it("formats dates in Africa/Kigali", () => {
    expect(formatDate("2027-03-12T12:00:00Z")).toBe("12 Mar 2027");
    expect(formatDateTime("2027-03-12T12:00:00Z")).toBe("12 Mar 2027, 14:00");
  });

  it("formats Rwandan phone numbers", () => {
    expect(formatPhone("+250788100001")).toBe("+250 788 100 001");
  });

  it("calculates age accurately for safeguarding checks", () => {
    const ref = new Date("2027-06-01T00:00:00Z");
    expect(calculateAge("2013-07-01", ref)).toBe(13);
    expect(calculateAge("2010-05-01", ref)).toBe(17);
    expect(calculateAge("2005-01-01", ref)).toBe(22);
  });

  it("generates references and slugs", () => {
    expect(generateReference(1, 2027)).toBe("SSF-2027-0001");
    expect(slugify("Songa Girls' Scrunchies Business")).toBe(
      "songa-girls-scrunchies-business"
    );
  });

  it("prepends UTF-8 BOM for CSV export", () => {
    const csv = buildCsvContent([{ name: "Aline" }], [
      { header: "Name", accessor: (r) => r.name },
    ]);
    expect(csv.startsWith("\uFEFFName\r\nAline")).toBe(true);
  });
});
