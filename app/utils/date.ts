const dateFormatter = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const dateTimeFormatter = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function parseUtcTimestamp(value: string): Date {
  const hasTimeZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value);
  return new Date(hasTimeZone ? value.replace(/z$/i, "Z") : `${value}Z`);
}

export function formatDateTime(value: string): string {
  const date = parseUtcTimestamp(value);
  return Number.isNaN(date.getTime()) ? value : dateTimeFormatter.format(date);
}

export function formatDate(value: string, separator: "/" | "-" = "/"): string {
  const date = parseUtcTimestamp(value);
  return Number.isNaN(date.getTime())
    ? value
    : dateFormatter.format(date).replaceAll("/", separator);
}

export function normalizeTimestamp(value: string): string {
  return parseUtcTimestamp(value).toISOString();
}
