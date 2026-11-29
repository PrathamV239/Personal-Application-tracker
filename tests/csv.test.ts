import { describe, it, expect } from "vitest";
import { csvCell, toCsv } from "../src/lib/csv";
import { escapeLike, isDateString } from "../src/lib/sql-utils";

describe("csv helpers", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(3)).toBe("3");
  });

  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("normal")).toBe("normal");
  });

  it("builds a CSV with BOM and CRLF endings", () => {
    const out = toCsv(["a", "b"], [[1, "x,y"]]);
    expect(out).toBe('\uFEFFa,b\r\n1,"x,y"\r\n');
  });
});

describe("sql helpers", () => {
  it("escapes LIKE wildcards", () => {
    expect(escapeLike("100%_ok\\")).toBe("100\\%\\_ok\\\\");
    expect(escapeLike("plain")).toBe("plain");
  });

  it("recognises plain dates", () => {
    expect(isDateString("2026-11-28")).toBe(true);
    expect(isDateString("28-11-2026")).toBe(false);
    expect(isDateString(5)).toBe(false);
  });
});
