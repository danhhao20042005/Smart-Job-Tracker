import { formatDate, getStatusColor, getStatusLabel } from "@/lib/utils";

describe("formatDate", () => {
  it("returns em-dash for null input", () => {
    expect(formatDate(null)).toBe("—");
  });

  it("formats a valid ISO date string to Vietnamese locale", () => {
    const result = formatDate("2024-06-15T00:00:00.000Z");
    // vi-VN locale → DD/MM/YYYY
    expect(result).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });
});

describe("getStatusColor", () => {
  const cases = [
    ["SAVED", "slate"],
    ["APPLIED", "blue"],
    ["INTERVIEWING", "amber"],
    ["OFFERED", "emerald"],
    ["REJECTED", "rose"],
  ] as const;

  cases.forEach(([status, color]) => {
    it(`status ${status} contains color ${color}`, () => {
      expect(getStatusColor(status)).toContain(color);
    });
  });

  it("returns gray for unknown status", () => {
    expect(getStatusColor("UNKNOWN")).toContain("gray");
  });
});

describe("getStatusLabel", () => {
  it("returns Vietnamese label for APPLIED", () => {
    expect(getStatusLabel("APPLIED")).toBe("Đã nộp");
  });

  it("returns status string as-is for unknown values", () => {
    expect(getStatusLabel("CUSTOM")).toBe("CUSTOM");
  });
});
