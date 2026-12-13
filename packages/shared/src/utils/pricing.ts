/**
 * Exact monetary helpers using integer paise to prevent IEEE-754 floating-point drift.
 */

export function toPaise(amount: number | string): number {
  const num = typeof amount === 'string' ? Number.parseFloat(amount) : amount;
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid monetary amount: ${String(amount)}`);
  }
  return Math.round(num * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatInr(amount: number | string): string {
  const num = typeof amount === 'string' ? Number.parseFloat(amount) : amount;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0);
}

export function calculateDiscountPercent(mrp: number, sellingPrice: number): number {
  const mrpPaise = toPaise(mrp);
  const sellPaise = toPaise(sellingPrice);
  if (mrpPaise <= 0 || sellPaise >= mrpPaise) return 0;
  return Math.round(((mrpPaise - sellPaise) / mrpPaise) * 100);
}

export function calculateGstInclusiveBreakdown(grossAmount: number, gstRatePercent: number): {
  taxableValue: number;
  gstAmount: number;
  cgst: number;
  sgst: number;
} {
  const grossPaise = toPaise(grossAmount);
  if (gstRatePercent <= 0 || grossPaise <= 0) {
    return { taxableValue: fromPaise(grossPaise), gstAmount: 0, cgst: 0, sgst: 0 };
  }
  const taxablePaise = Math.round((grossPaise * 100) / (100 + gstRatePercent));
  const gstPaise = grossPaise - taxablePaise;
  const cgstPaise = Math.floor(gstPaise / 2);
  const sgstPaise = gstPaise - cgstPaise;
  return {
    taxableValue: fromPaise(taxablePaise),
    gstAmount: fromPaise(gstPaise),
    cgst: fromPaise(cgstPaise),
    sgst: fromPaise(sgstPaise),
  };
}
