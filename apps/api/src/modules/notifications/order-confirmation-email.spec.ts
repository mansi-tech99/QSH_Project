import { renderOrderConfirmationEmail } from './order-confirmation-email';

describe('renderOrderConfirmationEmail', () => {
  const data = {
    orderNumber: 'QSH-2026-123456',
    customerName: 'Aarav Mehta',
    items: [
      {
        name: 'Sample Headphones',
        sku: 'QSH-AUD-101',
        variant: 'Midnight Navy',
        quantity: 2,
        unitPrice: 5499,
        lineTotal: 10998,
      },
    ],
    shippingAddress: {
      fullName: 'Aarav Mehta',
      addressLine1: '42 MG Road',
      addressLine2: 'Apartment 4',
      landmark: null,
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
      country: 'India',
    },
    subtotal: 10998,
    discount: 100,
    couponCode: 'QSH10',
    taxAmount: 1677.66,
    shippingCharge: 0,
    totalAmount: 10898,
    paymentMethod: 'UPI',
    ordersUrl: 'http://localhost:3000/orders',
  };

  it('includes the order, item, delivery, and price details', () => {
    const html = renderOrderConfirmationEmail(data);

    expect(html).toContain('QSH-2026-123456');
    expect(html).toContain('Sample Headphones');
    expect(html).toContain('QSH-AUD-101');
    expect(html).toContain('42 MG Road');
    expect(html).toContain('QSH10');
    expect(html).toContain('UPI');
    expect(html).toContain('View your order');
  });

  it('escapes user-supplied values before inserting them into HTML', () => {
    const html = renderOrderConfirmationEmail({
      ...data,
      customerName: '<script>alert(1)</script>',
    });

    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });
});
