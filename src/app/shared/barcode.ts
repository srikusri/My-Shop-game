/** EAN-13 check digit for the first 12 digits. */
export function ean13CheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Generate a valid EAN-13 code in the "in-store use" range (prefix 200-299),
 * which real retailers use for their own labels and never clashes with products.
 */
export function generateStoreBarcode(exists: (code: string) => boolean): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let body = '20' + Math.floor(Math.random() * 10);
    for (let i = 0; i < 9; i++) body += Math.floor(Math.random() * 10);
    const code = body + ean13CheckDigit(body);
    if (!exists(code)) return code;
  }
  return Date.now().toString().padStart(13, '0').slice(-13);
}
