import { formatDate, formatDateTime, normalizeTimestamp } from "../../app/utils/date";

describe("timestamp formatting", () => {
  it.each([
    "2024-01-01T15:30:00",
    "2024-01-01T15:30:00Z",
    "2024-01-01T15:30:00z",
    "2024-01-02T00:30:00+09:00",
    "2024-01-01T10:30:00-05:00",
  ])("respects the timestamp offset: %s", value => {
    expect(formatDateTime(value)).toBe("2024/01/02 00:30");
    expect(formatDate(value)).toBe("2024/01/02");
    expect(formatDate(value, "-")).toBe("2024-01-02");
    expect(normalizeTimestamp(value)).toBe("2024-01-01T15:30:00.000Z");
  });

  it("preserves fractional seconds when normalizing", () => {
    expect(normalizeTimestamp("2024-01-01T15:30:00.123456")).toBe("2024-01-01T15:30:00.123Z");
  });

  it("formats the last minute before the Japanese date boundary", () => {
    expect(formatDateTime("2024-01-01T14:59:00")).toBe("2024/01/01 23:59");
  });

  it.each(["not/a/timestamp", ""])("returns invalid display values unchanged: %s", value => {
    expect(formatDateTime(value)).toBe(value);
    expect(formatDate(value, "-")).toBe(value);
    expect(() => normalizeTimestamp(value)).toThrow(RangeError);
  });
});
