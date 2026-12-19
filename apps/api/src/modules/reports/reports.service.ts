import { BadRequestException, Injectable } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { notDeletedProduct } from '../../common/utils/mongo-null-filters';
import { PrismaService } from '../../prisma/prisma.service';

export type ReportType =
  | 'daily_sales'
  | 'weekly_sales'
  | 'monthly_sales'
  | 'annual_sales'
  | 'product_sales'
  | 'category_sales'
  | 'customer_orders'
  | 'payments'
  | 'profit_estimation'
  | 'inventory';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async generateReportData(type: ReportType, from?: string, to?: string) {
    const startDate = from ? new Date(from) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const endDate = to ? new Date(to) : new Date();

    const validOrderFilter = {
      placedAt: { gte: startDate, lte: endDate },
      status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REFUNDED] },
    };

    switch (type) {
      case 'daily_sales':
      case 'weekly_sales':
      case 'monthly_sales':
      case 'annual_sales': {
        const orders = await this.prisma.order.findMany({
          where: validOrderFilter,
          select: { placedAt: true, totalAmount: true, discountAmount: true, taxAmount: true },
          orderBy: { placedAt: 'asc' },
        });
        const buckets = new Map<string, { period: string; orders: number; revenue: number; tax: number }>();
        for (const o of orders) {
          const d = o.placedAt;
          let key = d.toISOString().slice(0, 10);
          if (type === 'weekly_sales') {
            const firstDay = new Date(d);
            firstDay.setDate(d.getDate() - d.getDay());
            key = `Week of ${firstDay.toISOString().slice(0, 10)}`;
          } else if (type === 'monthly_sales') {
            key = d.toISOString().slice(0, 7);
          } else if (type === 'annual_sales') {
            key = String(d.getFullYear());
          }
          const cur = buckets.get(key) ?? { period: key, orders: 0, revenue: 0, tax: 0 };
          cur.orders += 1;
          cur.revenue += Number(o.totalAmount);
          cur.tax += Number(o.taxAmount);
          buckets.set(key, cur);
        }
        return {
          title: `${type.replace(/_/g, ' ').toUpperCase()} REPORT`,
          columns: ['Period', 'Orders', 'Revenue (INR)', 'Tax Included (INR)'],
          rows: Array.from(buckets.values()).map((r) => [
            r.period,
            r.orders,
            Number(r.revenue.toFixed(2)),
            Number(r.tax.toFixed(2)),
          ]),
        };
      }

      case 'product_sales': {
        const items = await this.prisma.orderItem.findMany({
          where: { order: validOrderFilter },
          select: { skuSnap: true, productNameSnap: true, quantity: true, lineTotal: true },
        });
        const map = new Map<string, { sku: string; name: string; qty: number; revenue: number }>();
        for (const i of items) {
          const cur = map.get(i.skuSnap) ?? {
            sku: i.skuSnap,
            name: i.productNameSnap,
            qty: 0,
            revenue: 0,
          };
          cur.qty += i.quantity;
          cur.revenue += Number(i.lineTotal);
          map.set(i.skuSnap, cur);
        }
        return {
          title: 'PRODUCT-WISE SALES REPORT',
          columns: ['SKU', 'Product Name', 'Units Sold', 'Gross Sales (INR)'],
          rows: Array.from(map.values())
            .sort((a, b) => b.revenue - a.revenue)
            .map((r) => [r.sku, r.name, r.qty, Number(r.revenue.toFixed(2))]),
        };
      }

      case 'category_sales': {
        const items = await this.prisma.orderItem.findMany({
          where: { order: validOrderFilter },
          include: { product: { include: { category: true } } },
        });
        const map = new Map<string, { category: string; units: number; revenue: number }>();
        for (const i of items) {
          const catName = i.product.category.name;
          const cur = map.get(catName) ?? { category: catName, units: 0, revenue: 0 };
          cur.units += i.quantity;
          cur.revenue += Number(i.lineTotal);
          map.set(catName, cur);
        }
        return {
          title: 'CATEGORY-WISE SALES REPORT',
          columns: ['Category', 'Units Sold', 'Revenue (INR)'],
          rows: Array.from(map.values()).map((r) => [
            r.category,
            r.units,
            Number(r.revenue.toFixed(2)),
          ]),
        };
      }

      case 'customer_orders': {
        const orders = await this.prisma.order.findMany({
          where: { placedAt: { gte: startDate, lte: endDate } },
          include: { user: { select: { fullName: true, email: true } } },
        });
        const map = new Map<string, { name: string; email: string; orders: number; spent: number }>();
        for (const o of orders) {
          const cur = map.get(o.userId) ?? {
            name: o.user.fullName,
            email: o.user.email,
            orders: 0,
            spent: 0,
          };
          cur.orders += 1;
          if (o.status !== OrderStatus.CANCELLED && o.status !== OrderStatus.REFUNDED) {
            cur.spent += Number(o.totalAmount);
          }
          map.set(o.userId, cur);
        }
        return {
          title: 'CUSTOMER-WISE ORDERS REPORT',
          columns: ['Customer Name', 'Email', 'Total Orders', 'Net Spend (INR)'],
          rows: Array.from(map.values())
            .sort((a, b) => b.spent - a.spent)
            .map((r) => [r.name, r.email, r.orders, Number(r.spent.toFixed(2))]),
        };
      }

      case 'payments': {
        const payments = await this.prisma.payment.findMany({
          where: { createdAt: { gte: startDate, lte: endDate } },
          include: { order: { select: { orderNumber: true } } },
          orderBy: { createdAt: 'desc' },
        });
        return {
          title: 'PAYMENT TRANSACTIONS REPORT',
          columns: ['Order Number', 'Method', 'Provider', 'Status', 'Amount (INR)', 'Gateway Payment ID'],
          rows: payments.map((p) => [
            p.order.orderNumber,
            p.method,
            p.provider,
            p.status,
            Number(p.amount),
            p.gatewayPaymentId || '-',
          ]),
        };
      }

      case 'profit_estimation': {
        const items = await this.prisma.orderItem.findMany({
          where: { order: validOrderFilter },
          select: {
            skuSnap: true,
            productNameSnap: true,
            quantity: true,
            lineTotal: true,
            taxAmount: true,
            unitCostPrice: true,
          },
        });
        const map = new Map<
          string,
          { sku: string; name: string; qty: number; netRevenue: number; cost: number; profit: number }
        >();
        for (const i of items) {
          const netRev = Number(i.lineTotal) - Number(i.taxAmount);
          const cost = Number(i.unitCostPrice) * i.quantity;
          const cur = map.get(i.skuSnap) ?? {
            sku: i.skuSnap,
            name: i.productNameSnap,
            qty: 0,
            netRevenue: 0,
            cost: 0,
            profit: 0,
          };
          cur.qty += i.quantity;
          cur.netRevenue += netRev;
          cur.cost += cost;
          cur.profit += netRev - cost;
          map.set(i.skuSnap, cur);
        }
        return {
          title: 'PROFIT ESTIMATION REPORT',
          calculationBasis:
            'Estimated Profit = (Line Selling Total - Included GST Tax) - (Configured Product Cost Price × Quantity). Assumes configured cost prices in Product Catalog.',
          columns: ['SKU', 'Product', 'Units', 'Ex-Tax Revenue (INR)', 'COGS (INR)', 'Est. Profit (INR)'],
          rows: Array.from(map.values()).map((r) => [
            r.sku,
            r.name,
            r.qty,
            Number(r.netRevenue.toFixed(2)),
            Number(r.cost.toFixed(2)),
            Number(r.profit.toFixed(2)),
          ]),
        };
      }

      case 'inventory': {
        const inv = await this.prisma.productInventory.findMany({
          where: { product: { AND: [notDeletedProduct] } },
          include: { product: { select: { name: true, brand: true } }, variant: { select: { name: true } } },
          orderBy: { availableQuantity: 'asc' },
        });
        return {
          title: 'INVENTORY STOCK REPORT',
          columns: ['SKU', 'Product', 'Variant', 'Available Qty', 'Low Stock Threshold', 'Status'],
          rows: inv.map((i) => [
            i.sku,
            i.product.name,
            i.variant?.name || 'Default',
            i.availableQuantity,
            i.lowStockThreshold,
            i.availableQuantity <= 0
              ? 'OUT_OF_STOCK'
              : i.availableQuantity <= i.lowStockThreshold
                ? 'LOW_STOCK'
                : 'IN_STOCK',
          ]),
        };
      }

      default:
        throw new BadRequestException('Unsupported report type');
    }
  }

  async exportCsv(type: ReportType, from?: string, to?: string): Promise<string> {
    const report = await this.generateReportData(type, from, to);
    const escape = (v: unknown) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      report.columns.map(escape).join(','),
      ...report.rows.map((row) => row.map(escape).join(',')),
    ];
    return lines.join('\n');
  }

  async exportExcel(type: ReportType, from?: string, to?: string): Promise<Buffer> {
    const report = await this.generateReportData(type, from, to);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(report.title.slice(0, 31));
    sheet.addRow([report.title]);
    if ('calculationBasis' in report && report.calculationBasis) {
      sheet.addRow([`Basis: ${report.calculationBasis}`]);
    }
    sheet.addRow([]);
    const headerRow = sheet.addRow(report.columns);
    headerRow.font = { bold: true };
    for (const r of report.rows) {
      sheet.addRow(r);
    }
    const buf = await workbook.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  async exportPdf(type: ReportType, from?: string, to?: string): Promise<Buffer> {
    const report = await this.generateReportData(type, from, to);
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(16).text('QSH Store — Quick Solution Hub LLP', { align: 'left' });
      doc.fontSize(12).text(report.title);
      doc.fontSize(9).text(`Generated: ${new Date().toISOString()}`);
      if ('calculationBasis' in report && report.calculationBasis) {
        doc.moveDown(0.5).fontSize(9).text(`Basis: ${report.calculationBasis}`);
      }
      doc.moveDown(1);

      doc.fontSize(9).text(report.columns.join('  |  '));
      doc.moveTo(40, doc.y + 2).lineTo(555, doc.y + 2).stroke();
      doc.moveDown(0.5);

      for (const row of report.rows.slice(0, 200)) {
        doc.fontSize(8.5).text(row.map((c) => String(c)).join('  |  '));
      }

      doc.end();
    });
  }
}
