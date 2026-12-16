// Gym settings already store a currency (INR by default). Once the session
// carries it, this will read it. Until then it formats as Indian rupees.
export function formatMoney(value) {
  const number = Number(value);
  if (Number.isNaN(number)) return value;
  return number.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
  });
}

// Short money for tight spaces: 978650 -> "\u20b99.79L", 12500000 -> "\u20b91.25Cr".
// Below one lakh it shows the full rupee amount without paise ("\u20b998,500").
// Always pair it with the exact amount (formatMoney) in a tooltip.
export function formatCompactMoney(value) {
  const number = Number(value);
  if (Number.isNaN(number)) return value;
  const abs = Math.abs(number);
  const sign = number < 0 ? "-" : "";
  if (abs >= 1e5) {
    const lakh = Number((abs / 1e5).toFixed(2));
    if (lakh < 100) return `${sign}\u20b9${lakh}L`;
    return `${sign}\u20b9${Number((abs / 1e7).toFixed(2))}Cr`;
  }
  return number.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
}

// The server stores UTC instants; the browser shows them in local time.
export function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// "2026-12-02" -> "02-12-2026", the default display format from the gym settings.
export function formatDate(iso) {
  if (typeof iso !== "string") return iso;
  const [year, month, day] = iso.split("-");
  return year && month && day ? `${day}-${month}-${year}` : iso;
}