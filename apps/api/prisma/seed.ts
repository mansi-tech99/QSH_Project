import { PrismaClient, CouponDiscountType, StockMovementType, UserType } from '@prisma/client';
import * as argon2 from 'argon2';
import { authenticator } from 'otplib';
import { PERMISSIONS } from '@qsh/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding QSH Store database...');

  // 1. Permissions
  const permissionEntries = Object.entries(PERMISSIONS).map(([name, key]) => ({
    key,
    module: key.split(':')[0],
    description: `Permission for ${name.toLowerCase().replace(/_/g, ' ')}`,
  }));

  for (const perm of permissionEntries) {
    await prisma.permission.upsert({
      where: { key: perm.key },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
  }

  const allPermissions = await prisma.permission.findMany();

  // 2. Roles
  const superAdminRole = await prisma.role.upsert({
    where: { slug: 'super-admin' },
    update: {},
    create: {
      name: 'Super Admin',
      slug: 'super-admin',
      description: 'Full unrestricted access to QSH Store platform and RBAC management',
      isSystem: true,
    },
  });

  const catalogManagerRole = await prisma.role.upsert({
    where: { slug: 'catalog-manager' },
    update: {},
    create: {
      name: 'Catalog & Inventory Manager',
      slug: 'catalog-manager',
      description: 'Manage products, categories, stock, and reviews',
      isSystem: true,
    },
  });

  const orderSupportRole = await prisma.role.upsert({
    where: { slug: 'order-support' },
    update: {},
    create: {
      name: 'Order & Support Executive',
      slug: 'order-support',
      description: 'Manage orders, returns, refunds, and support tickets',
      isSystem: true,
    },
  });

  for (const p of allPermissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: superAdminRole.id, permissionId: p.id } },
      update: {},
      create: { roleId: superAdminRole.id, permissionId: p.id },
    });
  }

  const catalogKeys = new Set<string>([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PRODUCTS_READ,
    PERMISSIONS.PRODUCTS_WRITE,
    PERMISSIONS.CATEGORIES_MANAGE,
    PERMISSIONS.INVENTORY_MANAGE,
    PERMISSIONS.REVIEWS_MODERATE,
  ]);
  for (const p of allPermissions.filter((perm) => catalogKeys.has(perm.key))) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: catalogManagerRole.id, permissionId: p.id } },
      update: {},
      create: { roleId: catalogManagerRole.id, permissionId: p.id },
    });
  }

  const supportKeys = new Set<string>([
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.ORDERS_READ,
    PERMISSIONS.ORDERS_MANAGE,
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.REFUNDS_MANAGE,
    PERMISSIONS.SUPPORT_MANAGE,
  ]);
  for (const p of allPermissions.filter((perm) => supportKeys.has(perm.key))) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: orderSupportRole.id, permissionId: p.id } },
      update: {},
      create: { roleId: orderSupportRole.id, permissionId: p.id },
    });
  }

  // 3. Seed Admin User & Demo Customer
  const adminPasswordHash = await argon2.hash('QshAdmin@2026', { type: argon2.argon2id });
  const mfaSecret = authenticator.generateSecret();

  const adminUserAccount = await prisma.user.upsert({
    where: { email: 'admin@quicksolutionhub.in' },
    update: {},
    create: {
      fullName: 'QSH Store Super Admin',
      email: 'admin@quicksolutionhub.in',
      mobile: '+919900000001',
      passwordHash: adminPasswordHash,
      userType: UserType.ADMIN,
      emailVerifiedAt: new Date(),
      mobileVerifiedAt: new Date(),
    },
  });

  await prisma.adminUser.upsert({
    where: { userId: adminUserAccount.id },
    update: {},
    create: {
      userId: adminUserAccount.id,
      roleId: superAdminRole.id,
      employeeCode: 'QSH-ADM-001',
      department: 'Executive Operations',
      mfaEnabled: true,
      mfaSecretEnc: mfaSecret,
    },
  });

  const customerPasswordHash = await argon2.hash('Customer@2026', { type: argon2.argon2id });
  const customerUser = await prisma.user.upsert({
    where: { email: 'customer@quicksolutionhub.in' },
    update: {},
    create: {
      fullName: 'Aarav Mehta',
      email: 'customer@quicksolutionhub.in',
      mobile: '+919876543210',
      passwordHash: customerPasswordHash,
      userType: UserType.CUSTOMER,
      emailVerifiedAt: new Date(),
      mobileVerifiedAt: new Date(),
      customerProfile: { create: {} },
    },
  });

  await prisma.address.upsert({
    where: { id: 'seed-addr-1' },
    update: {},
    create: {
      id: 'seed-addr-1',
      userId: customerUser.id,
      fullName: 'Aarav Mehta',
      mobile: '+919876543210',
      addressLine1: '402 Horizon Residency, MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
      country: 'India',
      isDefault: true,
    },
  });

  // 4. Categories & Subcategories
  const electronics = await prisma.category.upsert({
    where: { slug: 'electronics' },
    update: {},
    create: {
      name: 'Electronics & Audio',
      slug: 'electronics',
      description: 'Smartphones, audio gear, accessories, and everyday tech essentials.',
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800',
      sortOrder: 1,
    },
  });

  const audioSub = await prisma.category.upsert({
    where: { slug: 'headphones-audio' },
    update: {},
    create: {
      name: 'Headphones & Audio',
      slug: 'headphones-audio',
      parentId: electronics.id,
      description: 'ANC headphones, studio monitors, and wireless earbuds.',
      imageUrl: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=800',
      sortOrder: 1,
    },
  });

  const workspace = await prisma.category.upsert({
    where: { slug: 'workspace-gear' },
    update: {},
    create: {
      name: 'Workspace & Home Office',
      slug: 'workspace-gear',
      description: 'Mechanical keyboards, ergonomic stands, and desk essentials.',
      imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=800',
      sortOrder: 2,
    },
  });

  const fashion = await prisma.category.upsert({
    where: { slug: 'lifestyle-carry' },
    update: {},
    create: {
      name: 'Lifestyle & Carry',
      slug: 'lifestyle-carry',
      description: 'Minimal backpacks, insulated bottles, and travel essentials.',
      imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800',
      sortOrder: 3,
    },
  });

  // 5. Sample Catalog Products (with variants & inventory ledger)
  const seedProducts = [
    {
      sku: 'QSH-AUD-101',
      name: 'QSH Acoustic Pro ANC Wireless Headphones',
      slug: 'qsh-acoustic-pro-anc-headphones',
      brand: 'QSH Audio',
      categoryId: audioSub.id,
      shortDescription: '40dB Hybrid Active Noise Cancellation with 45-hour battery & USB-C fast charge.',
      description:
        'Engineered for focus and studio-grade clarity. Features custom 40mm dynamic drivers, dual-device multipoint Bluetooth 5.3, memory foam earcups, and 45-hour playback.',
      specifications: {
        Driver: '40mm Dynamic',
        Bluetooth: 'v5.3 Multipoint',
        Battery: '45 Hours (ANC Off)',
        Charging: 'USB-C Fast Charge (10 min = 5 hrs)',
        Warranty: '1 Year Quick Solution Hub Warranty',
      },
      mrp: 7999,
      sellingPrice: 5499,
      costPrice: 3600,
      discountPercent: 31,
      weightGrams: 290,
      isPublished: true,
      isFeatured: true,
      isSpecialOffer: true,
      salesCount: 142,
      keywords: ['headphones', 'anc', 'wireless', 'bluetooth', 'audio'],
      images: [
        'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=900',
        'https://images.unsplash.com/photo-1583394838336-acd977736f90?w=900',
      ],
      variants: [
        { sku: 'QSH-AUD-101-NVY', name: 'Midnight Navy', color: 'Midnight Navy', qty: 28 },
        { sku: 'QSH-AUD-101-SLV', name: 'Brushed Silver', color: 'Brushed Silver', qty: 14 },
      ],
    },
    {
      sku: 'QSH-WRK-201',
      name: 'TactileKey 75% Mechanical Keyboard',
      slug: 'tactilekey-75-mechanical-keyboard',
      brand: 'KeyCraft',
      categoryId: workspace.id,
      shortDescription: 'Hot-swappable gasket-mounted mechanical keyboard with aluminum top frame.',
      description:
        'Built for developers and writers. Includes pre-lubed tactile switches, PBT double-shot keycaps, tri-mode wireless connectivity, and Mac/Windows toggle.',
      specifications: {
        Layout: '75% Compact (84 Keys)',
        Switches: 'Hot-swappable Tactile',
        Connectivity: 'USB-C / 2.4GHz / Bluetooth',
        Frame: 'CNC Anodized Aluminum',
      },
      mrp: 8999,
      sellingPrice: 6799,
      costPrice: 4500,
      discountPercent: 24,
      weightGrams: 920,
      isPublished: true,
      isFeatured: true,
      isSpecialOffer: false,
      salesCount: 98,
      keywords: ['keyboard', 'mechanical', 'workspace', 'wireless'],
      images: [
        'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=900',
        'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?w=900',
      ],
      variants: [
        { sku: 'QSH-WRK-201-CHR', name: 'Charcoal / Tactile', color: 'Charcoal', qty: 18 },
        { sku: 'QSH-WRK-201-WHT', name: 'Off-White / Linear', color: 'Off-White', qty: 4 },
      ],
    },
    {
      sku: 'QSH-CAR-301',
      name: 'Nomad Everyday 22L Tech Backpack',
      slug: 'nomad-everyday-22l-tech-backpack',
      brand: 'NomadGear',
      categoryId: fashion.id,
      shortDescription: 'Water-resistant recycled ballistic nylon pack with 16-inch suspended laptop sleeve.',
      description:
        'Thoughtfully organized daily commute backpack featuring magnetic quick-access pocket, luggage pass-through, YKK AquaGuard zippers, and breathable back panel.',
      specifications: {
        Capacity: '22 Liters',
        LaptopFit: 'Up to 16-inch',
        Material: '840D Recycled Ballistic Nylon',
        Weight: '850g',
      },
      mrp: 4499,
      sellingPrice: 3199,
      costPrice: 1950,
      discountPercent: 29,
      weightGrams: 850,
      isPublished: true,
      isFeatured: true,
      isSpecialOffer: true,
      salesCount: 210,
      keywords: ['backpack', 'laptop bag', 'commute', 'travel'],
      images: [
        'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=900',
      ],
      variants: [
        { sku: 'QSH-CAR-301-BLK', name: 'Obsidian Black / 22L', size: '22L', color: 'Black', qty: 45 },
      ],
    },
  ];

  for (const p of seedProducts) {
    const product = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: {
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        brand: p.brand,
        categoryId: p.categoryId,
        shortDescription: p.shortDescription,
        description: p.description,
        specifications: p.specifications,
        mrp: p.mrp,
        sellingPrice: p.sellingPrice,
        costPrice: p.costPrice,
        discountPercent: p.discountPercent,
        weightGrams: p.weightGrams,
        isPublished: p.isPublished,
        isFeatured: p.isFeatured,
        isSpecialOffer: p.isSpecialOffer,
        salesCount: p.salesCount,
        keywords: p.keywords,
        images: {
          create: p.images.map((url, idx) => ({
            url,
            isPrimary: idx === 0,
            sortOrder: idx,
            altText: p.name,
          })),
        },
      },
    });

    for (const v of p.variants) {
      const variant = await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {},
        create: {
          productId: product.id,
          sku: v.sku,
          name: v.name,
          color: v.color,
          size: 'size' in v ? v.size : null,
        },
      });

      const existingInv = await prisma.productInventory.findUnique({
        where: { variantId: variant.id },
      });

      if (!existingInv) {
        const inv = await prisma.productInventory.create({
          data: {
            productId: product.id,
            variantId: variant.id,
            sku: v.sku,
            availableQuantity: v.qty,
            lowStockThreshold: 5,
          },
        });
        await prisma.inventoryTransaction.create({
          data: {
            inventoryId: inv.id,
            movementType: StockMovementType.STOCK_IN,
            quantityDelta: v.qty,
            previousQty: 0,
            newQty: v.qty,
            reason: 'Initial seed inventory',
          },
        });
      }
    }
  }

  // 6. Storefront CMS Settings, Banners, FAQs, Welcome Coupon
  await prisma.storeSetting.upsert({
    where: { key: 'store_config' },
    update: {},
    create: {
      key: 'store_config',
      value: {
        companyName: 'Quick Solution Hub LLP',
        storeName: 'QSH Store',
        supportEmail: 'support@quicksolutionhub.in',
        supportPhone: '+91 80 4123 9900',
        announcementText: 'Free Express Delivery across India on orders above ₹999 • Use code QSH10 for 10% off',
        freeShippingThreshold: 999,
        standardShippingCharge: 79,
        returnEligibilityDays: 7,
        autoRestoreStockOnCancel: true,
        autoRestoreStockOnReturn: true,
        gstNumber: '29AAACQ1234F1Z5',
      },
    },
  });

  const existingBanners = await prisma.promotionalBanner.count();
  if (existingBanners === 0) {
    await prisma.promotionalBanner.createMany({
      data: [
        {
          title: 'Crafted Tech & Everyday Essentials',
          subtitle: 'Thoughtfully curated electronics, studio audio, and minimalist workspace gear.',
          imageUrl: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=1400',
          linkUrl: '/products',
          ctaLabel: 'Explore Catalog',
          placement: 'HERO',
          sortOrder: 1,
        },
        {
          title: 'Upgrade Your Workspace',
          subtitle: 'Up to 30% off mechanical keyboards, acoustic headphones, and commute packs.',
          imageUrl: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1400',
          linkUrl: '/categories/workspace-gear',
          ctaLabel: 'Shop Workspace',
          placement: 'HERO',
          sortOrder: 2,
        },
      ],
    });
  }

  await prisma.coupon.upsert({
    where: { code: 'QSH10' },
    update: {},
    create: {
      code: 'QSH10',
      description: '10% welcome discount up to ₹1,000 on orders above ₹999',
      discountType: CouponDiscountType.PERCENTAGE,
      discountValue: 10,
      maxDiscount: 1000,
      minOrderValue: 999,
      startDate: new Date('2025-01-01T00:00:00Z'),
      expiryDate: new Date('2028-12-31T23:59:59Z'),
      usageLimit: 5000,
      perUserLimit: 3,
    },
  });

  const existingFaqs = await prisma.faq.count();
  if (existingFaqs === 0) {
    await prisma.faq.createMany({
      data: [
        {
          category: 'Orders & Delivery',
          question: 'How long does shipping take across India?',
          answer: 'Standard orders are dispatched within 24 hours and delivered within 2–5 business days depending on your PIN code.',
          sortOrder: 1,
        },
        {
          category: 'Payments',
          question: 'Which payment methods are supported on QSH Store?',
          answer: 'We accept UPI, Credit/Debit Cards, Net Banking, Digital Wallets via Razorpay, as well as Cash on Delivery (COD) for eligible PIN codes.',
          sortOrder: 2,
        },
        {
          category: 'Returns & Refunds',
          question: 'What is the return policy?',
          answer: 'Eligible unused items in original packaging can be returned within 7 days of delivery directly from your My Orders page.',
          sortOrder: 3,
        },
      ],
    });
  }

  console.log('Seed completed. Admin: admin@quicksolutionhub.in / QshAdmin@2026');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
