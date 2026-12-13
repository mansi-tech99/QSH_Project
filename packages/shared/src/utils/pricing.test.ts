import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDiscountPercent,
  calculateGstInclusiveBreakdown,
  fromPaise,
  toPaise,
} from './pricing';
import { normalizeIndianMobile, registerSchema } from '../schemas/auth.schema';

describe('pricing utilities', () => {
  it('converts INR to paise and back without floating-point drift', () => {
    const paise = toPaise(1999.99) + toPaise(0.01);
    assert.equal(paise, 200000);
    assert.equal(fromPaise(paise), 2000);
  });

  it('computes discount percentage accurately', () => {
    assert.equal(calculateDiscountPercent(1000, 750), 25);
    assert.equal(calculateDiscountPercent(1000, 1200), 0);
  });

  it('computes GST inclusive CGST/SGST split accurately', () => {
    const gst = calculateGstInclusiveBreakdown(1180, 18);
    assert.equal(gst.taxableValue, 1000);
    assert.equal(gst.gstAmount, 180);
    assert.equal(gst.cgst, 90);
    assert.equal(gst.sgst, 90);
  });
});

describe('auth schemas', () => {
  it('normalizes 10-digit Indian mobile numbers', () => {
    assert.equal(normalizeIndianMobile('9876543210'), '+919876543210');
    assert.equal(normalizeIndianMobile('+919876543210'), '+919876543210');
  });

  it('validates strong registration payloads', () => {
    const parsed = registerSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'AARAV@Example.com',
      mobile: '9876543210',
      password: 'StrongPassword@1',
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.email, 'aarav@example.com');
    }
  });
});
