import { BillingSettings, computeBill } from './orders.service';

describe('computeBill', () => {
  const base: BillingSettings = {
    mode: 'EXACT',
    gstPercent: 5,
    gstIncluded: false,
    serviceChargePercent: 0,
    extras: [],
  };

  it('shows no total in estimate mode', () => {
    const r = computeBill(10000, null);
    expect(r.mode).toBe('ESTIMATE');
    expect(r.totalPaise).toBeNull();
  });

  it('adds GST on top when prices exclude it', () => {
    expect(computeBill(10000, base).totalPaise).toBe(10500);
  });

  it('does not add GST again when prices include it', () => {
    expect(computeBill(10000, { ...base, gstIncluded: true }).totalPaise).toBe(10000);
  });

  it('applies service charge, GST and a fixed extra', () => {
    // 10% service = 1000, taxable = 11000, GST 5% = 550, fixed extra 2000 => 13550
    const r = computeBill(10000, {
      ...base,
      serviceChargePercent: 10,
      extras: [{ name: 'Packaging', mode: 'FIXED', value: 2000 }],
    });
    expect(r.totalPaise).toBe(13550);
  });

  it('applies a percentage extra to the food subtotal', () => {
    const r = computeBill(10000, {
      ...base,
      gstPercent: 0,
      extras: [{ name: 'Cover', mode: 'PERCENT', value: 10 }],
    });
    expect(r.totalPaise).toBe(11000);
  });
});
