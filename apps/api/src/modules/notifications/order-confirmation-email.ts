export interface OrderConfirmationEmailData {
  orderNumber: string;
  customerName: string;
  items: Array<{
    name: string;
    sku: string;
    variant?: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  shippingAddress: {
    fullName: string;
    addressLine1: string;
    addressLine2?: string | null;
    landmark?: string | null;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  subtotal: number;
  discount: number;
  couponCode?: string | null;
  taxAmount: number;
  shippingCharge: number;
  totalAmount: number;
  paymentMethod: string;
  ordersUrl: string;
}

function escapeHtml(value: string | null | undefined) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(value);
}

export function renderOrderConfirmationEmail(data: OrderConfirmationEmailData) {
  const rows = data.items
    .map(
      (item) => `
        <tr>
          <td style="padding:14px 10px;border-bottom:1px solid #e5e7eb">
            <strong>${escapeHtml(item.name)}</strong>
            <div style="margin-top:4px;color:#64748b;font-size:12px">
              SKU ${escapeHtml(item.sku)}${item.variant ? ` · ${escapeHtml(item.variant)}` : ''}
            </div>
          </td>
          <td style="padding:14px 10px;border-bottom:1px solid #e5e7eb;text-align:center">${item.quantity}</td>
          <td style="padding:14px 10px;border-bottom:1px solid #e5e7eb;text-align:right">${formatCurrency(item.unitPrice)}</td>
          <td style="padding:14px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600">${formatCurrency(item.lineTotal)}</td>
        </tr>`,
    )
    .join('');
  const addressLines = [
    data.shippingAddress.addressLine1,
    data.shippingAddress.addressLine2,
    data.shippingAddress.landmark,
    `${data.shippingAddress.city}, ${data.shippingAddress.state} ${data.shippingAddress.postalCode}`,
    data.shippingAddress.country,
  ]
    .filter(Boolean)
    .map((line) => escapeHtml(line))
    .join('<br>');

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
    <div style="max-width:720px;margin:0 auto;padding:28px 16px">
      <div style="overflow:hidden;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff">
        <header style="padding:24px 28px;background:#0f172a;color:#ffffff">
          <div style="font-size:12px;font-weight:700;letter-spacing:2px">QSH STORE</div>
          <h1 style="margin:12px 0 4px;font-size:24px">Thanks for your order, ${escapeHtml(data.customerName)}!</h1>
          <p style="margin:0;color:#cbd5e1">We have received your order and will keep you updated.</p>
        </header>
        <main style="padding:24px 28px">
          <div style="margin-bottom:20px;padding:14px 16px;border-radius:10px;background:#f8fafc">
            <div style="color:#64748b;font-size:12px;text-transform:uppercase;letter-spacing:1px">Order reference</div>
            <div style="margin-top:4px;font-size:18px;font-weight:700">${escapeHtml(data.orderNumber)}</div>
          </div>
          <h2 style="margin:24px 0 10px;font-size:16px">Items ordered</h2>
          <table role="presentation" style="width:100%;border-collapse:collapse;font-size:13px">
            <thead>
              <tr style="color:#64748b;text-align:left">
                <th style="padding:10px">Product</th>
                <th style="padding:10px;text-align:center">Qty</th>
                <th style="padding:10px;text-align:right">Price</th>
                <th style="padding:10px;text-align:right">Total</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
          <div style="display:flex;justify-content:flex-end;margin-top:18px">
            <table role="presentation" style="width:100%;max-width:340px;font-size:13px">
              <tr><td style="padding:5px 0;color:#64748b">Subtotal</td><td style="padding:5px 0;text-align:right">${formatCurrency(data.subtotal)}</td></tr>
              ${data.discount > 0 ? `<tr><td style="padding:5px 0;color:#047857">Discount${data.couponCode ? ` (${escapeHtml(data.couponCode)})` : ''}</td><td style="padding:5px 0;text-align:right;color:#047857">-${formatCurrency(data.discount)}</td></tr>` : ''}
              <tr><td style="padding:5px 0;color:#64748b">Delivery</td><td style="padding:5px 0;text-align:right">${data.shippingCharge === 0 ? 'Free' : formatCurrency(data.shippingCharge)}</td></tr>
              <tr><td style="padding:5px 0;color:#64748b">GST included</td><td style="padding:5px 0;text-align:right">${formatCurrency(data.taxAmount)}</td></tr>
              <tr><td style="padding:12px 0;border-top:1px solid #cbd5e1;font-size:16px;font-weight:700">Order total</td><td style="padding:12px 0;border-top:1px solid #cbd5e1;text-align:right;font-size:16px;font-weight:700">${formatCurrency(data.totalAmount)}</td></tr>
            </table>
          </div>
          <div style="display:flex;gap:24px;margin-top:26px;padding-top:20px;border-top:1px solid #e2e8f0">
            <div style="flex:1">
              <h2 style="margin:0 0 8px;font-size:14px">Delivering to</h2>
              <div style="font-size:13px;line-height:1.6;color:#475569"><strong>${escapeHtml(data.shippingAddress.fullName)}</strong><br>${addressLines}</div>
            </div>
            <div style="min-width:150px">
              <h2 style="margin:0 0 8px;font-size:14px">Payment method</h2>
              <div style="font-size:13px;color:#475569">${escapeHtml(data.paymentMethod.replace(/_/g, ' '))}</div>
            </div>
          </div>
          <div style="margin-top:26px;text-align:center">
            <a href="${escapeHtml(data.ordersUrl)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#0284c7;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700">View your order</a>
          </div>
        </main>
        <footer style="padding:16px 28px;background:#f8fafc;color:#64748b;text-align:center;font-size:12px">
          QSH Store · Quick Solution Hub LLP · Thank you for shopping with us.
        </footer>
      </div>
    </div>
  </body>
</html>`;
}
