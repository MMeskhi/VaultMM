// Treat UPC-A and its zero-prefixed EAN-13 representation as one code.
// Keep any additional leading zeros, including those in the UPC itself.
export function canonicalBarcode(value) {
  const digits = value.replace(/[\s-]/g, "");
  if (!/^\d{12,13}$/.test(digits)) return null;
  const ean = digits.padStart(13, "0");
  let sum = 0;
  for (let i = 0; i < ean.length; i++) {
    sum += Number(ean[i]) * (i % 2 ? 3 : 1);
  }
  if (sum % 10) return null;
  return ean.startsWith("0") ? ean.slice(1) : ean;
}
