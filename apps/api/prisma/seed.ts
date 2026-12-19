import { PrismaClient, CouponDiscountType, StockMovementType, UserType } from '@prisma/client';
import * as argon2 from 'argon2';
import { authenticator } from 'otplib';
import { PERMISSIONS } from '@qsh/shared';

const prisma = new PrismaClient();

type SampleCatalogProduct = {
  sku: string;
  name: string;
  slug: string;
  brand: string;
  categoryId: string;
  shortDescription: string;
  description: string;
  specifications: Record<string, string>;
  mrp: number;
  sellingPrice: number;
  costPrice: number;
  weightGrams: number;
  imageUrl: string;
  keywords: string[];
  variantName: string;
  color: string;
  size?: string;
  quantity: number;
  isFeatured?: boolean;
  isSpecialOffer?: boolean;
  salesCount?: number;
};

function sampleCatalogProduct(input: SampleCatalogProduct) {
  return {
    sku: input.sku,
    name: input.name,
    slug: input.slug,
    brand: input.brand,
    categoryId: input.categoryId,
    shortDescription: input.shortDescription,
    description: input.description,
    specifications: input.specifications,
    mrp: input.mrp,
    sellingPrice: input.sellingPrice,
    costPrice: input.costPrice,
    discountPercent: Math.round(((input.mrp - input.sellingPrice) / input.mrp) * 100),
    weightGrams: input.weightGrams,
    isPublished: true,
    isFeatured: input.isFeatured ?? false,
    isSpecialOffer: input.isSpecialOffer ?? false,
    salesCount: input.salesCount ?? 0,
    keywords: input.keywords,
    images: [input.imageUrl],
    variants: [
      {
        sku: `${input.sku}-STD`,
        name: input.variantName,
        color: input.color,
        ...(input.size ? { size: input.size } : {}),
        qty: input.quantity,
      },
    ],
  };
}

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
    update: {
      name: 'Electronics & Audio',
      description: 'Headphones, speakers, mobiles, laptops, smartwatches, and everyday tech.',
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800',
      sortOrder: 1,
    },
    create: {
      name: 'Electronics & Audio',
      slug: 'electronics',
      description: 'Headphones, speakers, mobiles, laptops, smartwatches, and everyday tech.',
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800',
      sortOrder: 1,
    },
  });

  const audioSub = await prisma.category.upsert({
    where: { slug: 'headphones-audio' },
    update: {
      name: 'Headphones & Audio',
      parentId: electronics.id,
      description: 'Headphones, speakers, and wireless audio accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=800',
      sortOrder: 1,
    },
    create: {
      name: 'Headphones & Audio',
      slug: 'headphones-audio',
      parentId: electronics.id,
      description: 'Headphones, speakers, and wireless audio accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=800',
      sortOrder: 1,
    },
  });

  const workspace = await prisma.category.upsert({
    where: { slug: 'workspace-gear' },
    update: {
      name: 'Workspace & Home Office',
      description: 'Keyboards, mice, desks, chairs, and desk accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=800',
      sortOrder: 3,
    },
    create: {
      name: 'Workspace & Home Office',
      slug: 'workspace-gear',
      description: 'Keyboards, mice, desks, chairs, and desk accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=800',
      sortOrder: 3,
    },
  });

  const fashion = await prisma.category.upsert({
    where: { slug: 'fashion-accessories' },
    update: {
      name: 'Fashion & Accessories',
      description: 'Clothing, footwear, bags, watches, and everyday accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800',
      sortOrder: 2,
    },
    create: {
      name: 'Fashion & Accessories',
      slug: 'fashion-accessories',
      description: 'Clothing, footwear, bags, watches, and everyday accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800',
      sortOrder: 2,
    },
  });

  const lifestyle = await prisma.category.upsert({
    where: { slug: 'lifestyle-carry' },
    update: {
      name: 'Lifestyle & Travel',
      description: 'Backpacks, luggage, wallets, and travel accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800',
      sortOrder: 4,
    },
    create: {
      name: 'Lifestyle & Travel',
      slug: 'lifestyle-carry',
      description: 'Backpacks, luggage, wallets, and travel accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800',
      sortOrder: 4,
    },
  });

  const gaming = await prisma.category.upsert({
    where: { slug: 'gaming-gear' },
    update: {
      name: 'Gaming Gear',
      description: 'Gaming consoles, controllers, headsets, and accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=800',
      sortOrder: 5,
    },
    create: {
      name: 'Gaming Gear',
      slug: 'gaming-gear',
      description: 'Gaming consoles, controllers, headsets, and accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=800',
      sortOrder: 5,
    },
  });

  const smartHome = await prisma.category.upsert({
    where: { slug: 'smart-home' },
    update: {
      name: 'Smart Home',
      description: 'Smart lights, security, sensors, and connected plugs.',
      imageUrl: 'https://images.unsplash.com/photo-1558002038-1055907df827?w=800',
      sortOrder: 6,
    },
    create: {
      name: 'Smart Home',
      slug: 'smart-home',
      description: 'Smart lights, security, sensors, and connected plugs.',
      imageUrl: 'https://images.unsplash.com/photo-1558002038-1055907df827?w=800',
      sortOrder: 6,
    },
  });

  const cameras = await prisma.category.upsert({
    where: { slug: 'cameras-photography' },
    update: {
      name: 'Cameras & Photography',
      description: 'Cameras, lenses, tripods, and photography lighting.',
      imageUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800',
      sortOrder: 7,
    },
    create: {
      name: 'Cameras & Photography',
      slug: 'cameras-photography',
      description: 'Cameras, lenses, tripods, and photography lighting.',
      imageUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800',
      sortOrder: 7,
    },
  });

  const fitness = await prisma.category.upsert({
    where: { slug: 'fitness-wellness' },
    update: {
      name: 'Fitness & Wellness',
      description: 'Fitness bands, yoga mats, gym equipment, and recovery gear.',
      imageUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=800',
      sortOrder: 8,
    },
    create: {
      name: 'Fitness & Wellness',
      slug: 'fitness-wellness',
      description: 'Fitness bands, yoga mats, gym equipment, and recovery gear.',
      imageUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=800',
      sortOrder: 8,
    },
  });

  const homeKitchen = await prisma.category.upsert({
    where: { slug: 'home-kitchen-tech' },
    update: {
      name: 'Home & Kitchen',
      description: 'Kitchen appliances, cookware, and home essentials.',
      imageUrl: 'https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800',
      sortOrder: 9,
    },
    create: {
      name: 'Home & Kitchen',
      slug: 'home-kitchen-tech',
      description: 'Kitchen appliances, cookware, and home essentials.',
      imageUrl: 'https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800',
      sortOrder: 9,
    },
  });

  const beauty = await prisma.category.upsert({
    where: { slug: 'beauty-personal-care' },
    update: {
      name: 'Beauty & Personal Care',
      description: 'Skincare, grooming, and beauty accessories.',
      sortOrder: 10,
    },
    create: {
      name: 'Beauty & Personal Care',
      slug: 'beauty-personal-care',
      description: 'Skincare, grooming, and beauty accessories.',
      imageUrl: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=800',
      sortOrder: 10,
    },
  });

  const grocery = await prisma.category.upsert({
    where: { slug: 'grocery-daily-essentials' },
    update: {
      name: 'Grocery & Daily Essentials',
      description: 'Packaged foods, beverages, and everyday cleaning essentials.',
      sortOrder: 11,
    },
    create: {
      name: 'Grocery & Daily Essentials',
      slug: 'grocery-daily-essentials',
      description: 'Packaged foods, beverages, and everyday cleaning essentials.',
      imageUrl: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=800',
      sortOrder: 11,
    },
  });

  const bundles = await prisma.category.upsert({
    where: { slug: 'bundles-gift-sets' },
    update: {
      name: 'Bundles & Gift Sets',
      description: 'Gift boxes, combo offers, and curated collections.',
      imageUrl: 'https://images.unsplash.com/photo-1513201099705-a9746e1e201f?w=800',
      sortOrder: 12,
    },
    create: {
      name: 'Bundles & Gift Sets',
      slug: 'bundles-gift-sets',
      description: 'Gift boxes, combo offers, and curated collections.',
      imageUrl: 'https://images.unsplash.com/photo-1513201099705-a9746e1e201f?w=800',
      sortOrder: 12,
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
      categoryId: lifestyle.id,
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
    {
      sku: 'QSH-AUD-102',
      name: 'PulseFit True Wireless Earbuds',
      slug: 'pulsefit-true-wireless-earbuds',
      brand: 'QSH Audio',
      categoryId: audioSub.id,
      shortDescription: 'Compact wireless earbuds with hybrid noise reduction and all-day charging case.',
      description:
        'Enjoy clear calls and balanced sound with touch controls, Bluetooth multipoint, and a pocket-sized USB-C charging case.',
      specifications: {
        Connectivity: 'Bluetooth 5.3',
        Playback: 'Up to 30 hours with case',
        Charging: 'USB-C',
        Microphones: 'Dual-mic noise reduction',
      },
      mrp: 3999,
      sellingPrice: 2899,
      costPrice: 1700,
      discountPercent: 28,
      weightGrams: 80,
      isPublished: true,
      isFeatured: true,
      isSpecialOffer: true,
      salesCount: 76,
      keywords: ['earbuds', 'wireless', 'bluetooth', 'audio'],
      images: ['https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=900'],
      variants: [{ sku: 'QSH-AUD-102-BLK', name: 'Graphite Black', color: 'Black', qty: 32 }],
    },
    {
      sku: 'QSH-AUD-103',
      name: 'Roam Mini Bluetooth Speaker',
      slug: 'roam-mini-bluetooth-speaker',
      brand: 'QSH Audio',
      categoryId: audioSub.id,
      shortDescription: 'Portable, water-resistant speaker with room-filling sound and a 12-hour battery.',
      description:
        'Take music anywhere with a compact wireless speaker featuring stereo pairing, USB-C charging, and a durable water-resistant finish.',
      specifications: {
        Battery: 'Up to 12 Hours',
        Connectivity: 'Bluetooth 5.3',
        Charging: 'USB-C',
        Rating: 'IPX5 Water Resistant',
      },
      mrp: 4999,
      sellingPrice: 3699,
      costPrice: 2200,
      discountPercent: 26,
      weightGrams: 540,
      isPublished: true,
      isFeatured: false,
      isSpecialOffer: false,
      salesCount: 41,
      keywords: ['speaker', 'bluetooth', 'portable', 'audio'],
      images: ['https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=900'],
      variants: [{ sku: 'QSH-AUD-103-NVY', name: 'Deep Navy', color: 'Navy', qty: 20 }],
    },
    {
      sku: 'QSH-ELE-110',
      name: 'VoltGo 20,000mAh Power Bank',
      slug: 'voltgo-20000mah-power-bank',
      brand: 'VoltGo',
      categoryId: electronics.id,
      shortDescription: 'High-capacity USB-C power bank with fast charging for phones and tablets.',
      description:
        'Keep your devices charged on the move with a 20,000mAh battery, dual USB-A output, USB-C input and output, and built-in safety protection.',
      specifications: {
        Capacity: '20,000mAh',
        Output: 'USB-C PD 20W, Dual USB-A',
        Input: 'USB-C',
        Protection: 'Over-current and temperature protection',
      },
      mrp: 2999,
      sellingPrice: 2099,
      costPrice: 1250,
      discountPercent: 30,
      weightGrams: 420,
      isPublished: true,
      isFeatured: true,
      isSpecialOffer: true,
      salesCount: 64,
      keywords: ['power bank', 'charger', 'usb-c', 'travel'],
      images: ['https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=900'],
      variants: [{ sku: 'QSH-ELE-110-BLK', name: 'Carbon Black', color: 'Black', qty: 36 }],
    },
    {
      sku: 'QSH-ELE-111',
      name: 'NanoCharge 65W GaN USB-C Charger',
      slug: 'nanocharge-65w-gan-usb-c-charger',
      brand: 'VoltGo',
      categoryId: electronics.id,
      shortDescription: 'Compact 65W GaN wall charger with two USB-C ports and one USB-A port.',
      description:
        'Power a laptop, phone, and accessory from one travel-ready charger. Smart power distribution and built-in safeguards support everyday charging.',
      specifications: {
        Output: 'Up to 65W',
        Ports: '2 x USB-C, 1 x USB-A',
        Technology: 'GaN',
        Protection: 'Over-voltage and short-circuit protection',
      },
      mrp: 2499,
      sellingPrice: 1799,
      costPrice: 1050,
      discountPercent: 28,
      weightGrams: 180,
      isPublished: true,
      isFeatured: false,
      isSpecialOffer: true,
      salesCount: 52,
      keywords: ['charger', 'gan', 'usb-c', 'laptop'],
      images: ['https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=900'],
      variants: [{ sku: 'QSH-ELE-111-WHT', name: 'Cloud White', color: 'White', qty: 27 }],
    },
    {
      sku: 'QSH-ELE-112',
      name: 'ConnectPro 7-in-1 USB-C Hub',
      slug: 'connectpro-7-in-1-usb-c-hub',
      brand: 'ConnectPro',
      categoryId: electronics.id,
      shortDescription: 'Portable USB-C hub with HDMI, card readers, and pass-through charging.',
      description:
        'Expand a laptop workstation with 4K HDMI, USB data ports, SD and microSD readers, and USB-C power pass-through in a slim aluminum enclosure.',
      specifications: {
        Ports: 'HDMI, 2 x USB-A, USB-C data, SD, microSD, USB-C PD',
        Video: 'Up to 4K HDMI',
        Enclosure: 'Aluminum alloy',
        Compatibility: 'USB-C laptops and tablets',
      },
      mrp: 3299,
      sellingPrice: 2499,
      costPrice: 1500,
      discountPercent: 24,
      weightGrams: 110,
      isPublished: true,
      isFeatured: false,
      isSpecialOffer: false,
      salesCount: 37,
      keywords: ['usb-c hub', 'adapter', 'laptop', 'workspace'],
      images: ['https://images.unsplash.com/photo-1625842268584-8f3296236761?w=900'],
      variants: [{ sku: 'QSH-ELE-112-GRY', name: 'Space Grey', color: 'Grey', qty: 18 }],
    },
    {
      sku: 'QSH-WRK-202',
      name: 'Flow Ergo Wireless Mouse',
      slug: 'flow-ergo-wireless-mouse',
      brand: 'KeyCraft',
      categoryId: workspace.id,
      shortDescription: 'Quiet wireless mouse with adjustable DPI and ergonomic comfort.',
      description:
        'Work comfortably through long sessions with a contoured shape, quiet switches, adjustable tracking, and both Bluetooth and USB receiver connectivity.',
      specifications: {
        Connectivity: 'Bluetooth and 2.4GHz USB receiver',
        Sensitivity: 'Up to 4000 DPI',
        Buttons: '6 programmable buttons',
        Power: 'Rechargeable USB-C',
      },
      mrp: 2599,
      sellingPrice: 1899,
      costPrice: 1100,
      discountPercent: 27,
      weightGrams: 145,
      isPublished: true,
      isFeatured: true,
      isSpecialOffer: false,
      salesCount: 58,
      keywords: ['mouse', 'wireless', 'ergonomic', 'workspace'],
      images: ['https://images.unsplash.com/photo-1527814050087-3793815479db?w=900'],
      variants: [{ sku: 'QSH-WRK-202-GRY', name: 'Slate Grey', color: 'Grey', qty: 24 }],
    },
    {
      sku: 'QSH-WRK-203',
      name: 'Lift Aluminum Laptop Stand',
      slug: 'lift-aluminum-laptop-stand',
      brand: 'KeyCraft',
      categoryId: workspace.id,
      shortDescription: 'Adjustable aluminum laptop stand for a more comfortable desk setup.',
      description:
        'Raise your screen to a comfortable viewing height with a sturdy, ventilated aluminum stand that folds flat for storage and travel.',
      specifications: {
        Material: 'Anodized aluminum',
        Compatibility: 'Laptops up to 16 inches',
        Adjustability: 'Six viewing positions',
        Design: 'Foldable with non-slip pads',
      },
      mrp: 2799,
      sellingPrice: 1999,
      costPrice: 1180,
      discountPercent: 29,
      weightGrams: 780,
      isPublished: true,
      isFeatured: false,
      isSpecialOffer: true,
      salesCount: 33,
      keywords: ['laptop stand', 'desk', 'ergonomic', 'workspace'],
      images: ['https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=900'],
      variants: [{ sku: 'QSH-WRK-203-SLV', name: 'Aluminum Silver', color: 'Silver', qty: 16 }],
    },
    {
      sku: 'QSH-WRK-204',
      name: 'GridWeave Desk Mat',
      slug: 'gridweave-desk-mat',
      brand: 'KeyCraft',
      categoryId: workspace.id,
      shortDescription: 'Easy-clean extended desk mat with a textured, non-slip base.',
      description:
        'Give your workspace a clean, comfortable surface with a durable woven top, stitched edges, and a non-slip rubber base.',
      specifications: {
        Size: '800 x 400mm',
        Surface: 'Water-resistant woven fabric',
        Base: 'Non-slip natural rubber',
        Care: 'Wipe clean with a damp cloth',
      },
      mrp: 1499,
      sellingPrice: 999,
      costPrice: 520,
      discountPercent: 33,
      weightGrams: 620,
      isPublished: true,
      isFeatured: false,
      isSpecialOffer: true,
      salesCount: 47,
      keywords: ['desk mat', 'mouse pad', 'workspace', 'office'],
      images: ['https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=900'],
      variants: [{ sku: 'QSH-WRK-204-CHR', name: 'Charcoal Grid', color: 'Charcoal', qty: 29 }],
    },
    {
      sku: 'QSH-WRK-205',
      name: 'HaloScreen LED Monitor Light Bar',
      slug: 'haloscreen-led-monitor-light-bar',
      brand: 'KeyCraft',
      categoryId: workspace.id,
      shortDescription: 'Glare-controlled monitor light with adjustable warmth and brightness.',
      description:
        'Light your desk without taking up space. The screen-mounted bar offers adjustable color temperature and brightness with convenient USB power.',
      specifications: {
        Controls: 'Touch brightness and temperature controls',
        Temperature: 'Warm to cool white',
        Power: 'USB powered',
        Mount: 'Adjustable screen clip',
      },
      mrp: 3499,
      sellingPrice: 2599,
      costPrice: 1550,
      discountPercent: 26,
      weightGrams: 460,
      isPublished: true,
      isFeatured: false,
      isSpecialOffer: false,
      salesCount: 24,
      keywords: ['monitor light', 'desk lamp', 'workspace', 'lighting'],
      images: ['https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=900'],
      variants: [{ sku: 'QSH-WRK-205-BLK', name: 'Matte Black', color: 'Black', qty: 12 }],
    },
    {
      sku: 'QSH-CAR-302',
      name: 'ThermoTrail Insulated Bottle',
      slug: 'thermotrail-insulated-bottle',
      brand: 'NomadGear',
      categoryId: lifestyle.id,
      shortDescription: 'Double-wall stainless steel bottle designed for daily commutes and trips.',
      description:
        'Carry your favorite drink in a durable, leak-resistant bottle with a wide opening, easy-clean lid, and powder-coated finish.',
      specifications: {
        Capacity: '750ml',
        Material: 'Food-grade stainless steel',
        Insulation: 'Double-wall vacuum insulated',
        Care: 'Hand wash recommended',
      },
      mrp: 1299,
      sellingPrice: 899,
      costPrice: 480,
      discountPercent: 31,
      weightGrams: 390,
      isPublished: true,
      isFeatured: false,
      isSpecialOffer: true,
      salesCount: 61,
      keywords: ['bottle', 'insulated', 'travel', 'reusable'],
      images: ['https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=900'],
      variants: [{ sku: 'QSH-CAR-302-SGE', name: 'Sage Green', color: 'Green', qty: 34 }],
    },
    {
      sku: 'QSH-CAR-303',
      name: 'CrossTown Everyday Sling Bag',
      slug: 'crosstown-everyday-sling-bag',
      brand: 'NomadGear',
      categoryId: lifestyle.id,
      shortDescription: 'Compact crossbody sling with organized pockets for everyday essentials.',
      description:
        'Keep daily essentials close in a lightweight crossbody bag with an adjustable strap, secure zip compartments, and water-resistant recycled fabric.',
      specifications: {
        Capacity: '4 Liters',
        Material: 'Recycled water-resistant nylon',
        Pockets: 'Three zip compartments',
        Strap: 'Adjustable crossbody strap',
      },
      mrp: 2399,
      sellingPrice: 1699,
      costPrice: 980,
      discountPercent: 29,
      weightGrams: 310,
      isPublished: true,
      isFeatured: true,
      isSpecialOffer: false,
      salesCount: 39,
      keywords: ['sling bag', 'crossbody', 'commute', 'travel'],
      images: ['https://images.unsplash.com/photo-1590874103328-eac38a683ce7?w=900'],
      variants: [{ sku: 'QSH-CAR-303-OLV', name: 'Olive', color: 'Olive', qty: 21 }],
    },
    {
      sku: 'QSH-CAR-304',
      name: 'PackSmart Travel Organizer Set',
      slug: 'packsmart-travel-organizer-set',
      brand: 'NomadGear',
      categoryId: lifestyle.id,
      shortDescription: 'Lightweight packing organizers to keep luggage neat and easy to navigate.',
      description:
        'Pack efficiently with a coordinated set of breathable zip organizers in multiple sizes, made from durable recycled fabric for repeat trips.',
      specifications: {
        Pieces: 'Four organizers',
        Material: 'Recycled ripstop polyester',
        Closure: 'Smooth nylon zippers',
        Care: 'Machine washable on gentle cycle',
      },
      mrp: 1599,
      sellingPrice: 1199,
      costPrice: 650,
      discountPercent: 25,
      weightGrams: 260,
      isPublished: true,
      isFeatured: false,
      isSpecialOffer: false,
      salesCount: 28,
      keywords: ['travel organizer', 'packing cubes', 'luggage', 'travel'],
      images: ['https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=900'],
      variants: [{ sku: 'QSH-CAR-304-SND', name: 'Sandstone Set', color: 'Sand', qty: 19 }],
    },
    ...[
      sampleCatalogProduct({
        sku: 'QSH-ELE-113',
        name: 'PulseBand Active Smartwatch',
        slug: 'pulseband-active-smartwatch',
        brand: 'PulseBand',
        categoryId: electronics.id,
        shortDescription: 'Lightweight smartwatch with activity tracking and a bright touch display.',
        description:
          'Track everyday movement, sleep, and notifications with a comfortable smartwatch featuring a color display, multiple workout modes, and magnetic charging.',
        specifications: {
          Display: '1.8-inch color touchscreen',
          Battery: 'Up to 7 days',
          Connectivity: 'Bluetooth 5.2',
          WaterResistance: 'IP68',
        },
        mrp: 4999,
        sellingPrice: 3499,
        costPrice: 2150,
        weightGrams: 48,
        imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=900',
        keywords: ['smartwatch', 'wearable', 'fitness tracker', 'electronics'],
        variantName: 'Midnight Black',
        color: 'Black',
        quantity: 24,
        isFeatured: true,
        isSpecialOffer: true,
        salesCount: 31,
      }),
      sampleCatalogProduct({
        sku: 'QSH-ELE-114',
        name: 'ViewMax 27-inch 4K Monitor',
        slug: 'viewmax-27-inch-4k-monitor',
        brand: 'ViewMax',
        categoryId: electronics.id,
        shortDescription: 'Sharp 4K display with an adjustable stand for work and entertainment.',
        description:
          'Enjoy crisp detail and accurate color on a 27-inch UHD panel with HDMI and DisplayPort inputs, a low-blue-light mode, and a height-adjustable stand.',
        specifications: {
          Resolution: '3840 x 2160 UHD',
          Panel: '27-inch IPS',
          RefreshRate: '60Hz',
          Connectivity: '2 x HDMI, DisplayPort',
        },
        mrp: 26999,
        sellingPrice: 22999,
        costPrice: 18700,
        weightGrams: 5200,
        imageUrl: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=900',
        keywords: ['monitor', '4k', 'display', 'computer'],
        variantName: '27-inch UHD / Black',
        color: 'Black',
        quantity: 8,
        isFeatured: true,
        salesCount: 17,
      }),
      sampleCatalogProduct({
        sku: 'QSH-ELE-115',
        name: 'AirLink Qi Wireless Charging Pad',
        slug: 'airlink-qi-wireless-charging-pad',
        brand: 'VoltGo',
        categoryId: electronics.id,
        shortDescription: 'Slim wireless charger with temperature and over-current protection.',
        description:
          'Charge compatible phones and earbuds on a compact non-slip pad with USB-C input, an unobtrusive status light, and built-in charging safeguards.',
        specifications: {
          Output: 'Up to 15W',
          Standard: 'Qi-compatible',
          Input: 'USB-C',
          Protection: 'Temperature and over-current safeguards',
        },
        mrp: 1799,
        sellingPrice: 1199,
        costPrice: 650,
        weightGrams: 135,
        imageUrl: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=900',
        keywords: ['wireless charger', 'qi', 'phone accessories', 'electronics'],
        variantName: 'Graphite',
        color: 'Graphite',
        quantity: 33,
        isSpecialOffer: true,
        salesCount: 26,
      }),
      sampleCatalogProduct({
        sku: 'QSH-FAS-401',
        name: 'Everyday Oxford Cotton Shirt',
        slug: 'everyday-oxford-cotton-shirt',
        brand: 'Northline',
        categoryId: fashion.id,
        shortDescription: 'Versatile cotton Oxford shirt with a clean, comfortable fit.',
        description:
          'A wardrobe staple made from breathable cotton with a button-down collar, durable stitching, and an easy-care finish for workdays and weekends.',
        specifications: {
          Material: '100% cotton',
          Fit: 'Regular',
          Closure: 'Button front',
          Care: 'Machine wash cold',
        },
        mrp: 2199,
        sellingPrice: 1599,
        costPrice: 850,
        weightGrams: 280,
        imageUrl: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=900',
        keywords: ['shirt', 'cotton', 'fashion', 'menswear'],
        variantName: 'M / Classic White',
        color: 'White',
        size: 'M',
        quantity: 18,
        isFeatured: true,
        salesCount: 22,
      }),
      sampleCatalogProduct({
        sku: 'QSH-FAS-402',
        name: 'Stride Knit Everyday Sneakers',
        slug: 'stride-knit-everyday-sneakers',
        brand: 'Stride',
        categoryId: fashion.id,
        shortDescription: 'Breathable knit sneakers with a cushioned sole for daily wear.',
        description:
          'Lightweight everyday footwear with a flexible knit upper, padded collar, and grippy rubber outsole for comfortable city walks and commutes.',
        specifications: {
          Upper: 'Breathable recycled knit',
          Sole: 'Flexible rubber',
          Closure: 'Lace-up',
          Care: 'Wipe clean',
        },
        mrp: 3499,
        sellingPrice: 2599,
        costPrice: 1450,
        weightGrams: 680,
        imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=900',
        keywords: ['sneakers', 'shoes', 'footwear', 'fashion'],
        variantName: 'US 9 / Red',
        color: 'Red',
        size: 'US 9',
        quantity: 15,
        isSpecialOffer: true,
        salesCount: 19,
      }),
      sampleCatalogProduct({
        sku: 'QSH-FAS-403',
        name: 'Metro Classic Analog Watch',
        slug: 'metro-classic-analog-watch',
        brand: 'MetroTime',
        categoryId: fashion.id,
        shortDescription: 'Minimal analog watch with a stainless-steel case and easy-read dial.',
        description:
          'A versatile everyday timepiece with a clean dial, reliable quartz movement, mineral glass, and an adjustable stainless-steel mesh strap.',
        specifications: {
          Movement: 'Quartz',
          Case: '40mm stainless steel',
          Glass: 'Mineral crystal',
          WaterResistance: '3 ATM',
        },
        mrp: 3999,
        sellingPrice: 2799,
        costPrice: 1600,
        weightGrams: 115,
        imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=900',
        keywords: ['watch', 'accessories', 'fashion', 'analog'],
        variantName: 'Silver / White Dial',
        color: 'Silver',
        quantity: 20,
        isFeatured: true,
        salesCount: 14,
      }),
      sampleCatalogProduct({
        sku: 'QSH-WRK-206',
        name: 'LinkPro 10-in-1 USB-C Dock',
        slug: 'linkpro-10-in-1-usb-c-dock',
        brand: 'KeyCraft',
        categoryId: workspace.id,
        shortDescription: 'Desktop docking station with display, network, and peripheral ports.',
        description:
          'Connect a laptop to a complete workstation with dual display outputs, USB data ports, Ethernet, audio, and USB-C power delivery in one compact dock.',
        specifications: {
          Ports: 'HDMI, DisplayPort, Ethernet, USB-A, USB-C, audio',
          Video: 'Up to dual 4K display output',
          PowerDelivery: 'Up to 100W pass-through',
          Compatibility: 'USB-C laptops',
        },
        mrp: 6999,
        sellingPrice: 5299,
        costPrice: 3650,
        weightGrams: 340,
        imageUrl: 'https://images.unsplash.com/photo-1611078489935-0cb964de46d6?w=900',
        keywords: ['usb-c dock', 'workspace', 'laptop accessories', 'hub'],
        variantName: 'Space Grey',
        color: 'Grey',
        quantity: 12,
        isFeatured: true,
        salesCount: 11,
      }),
      sampleCatalogProduct({
        sku: 'QSH-WRK-207',
        name: 'TaskBeam Adjustable Desk Lamp',
        slug: 'taskbeam-adjustable-desk-lamp',
        brand: 'KeyCraft',
        categoryId: workspace.id,
        shortDescription: 'Dimmable LED task lamp with flexible positioning and USB power.',
        description:
          'Add focused light to a desk with adjustable brightness, three color temperatures, a stable weighted base, and an articulated arm for precise positioning.',
        specifications: {
          Light: 'LED, three color temperatures',
          Brightness: 'Five dimming levels',
          Power: 'USB-C',
          Arm: 'Adjustable two-joint design',
        },
        mrp: 2499,
        sellingPrice: 1799,
        costPrice: 950,
        weightGrams: 780,
        imageUrl: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=900',
        keywords: ['desk lamp', 'workspace', 'lighting', 'home office'],
        variantName: 'Matte Black',
        color: 'Black',
        quantity: 19,
        isSpecialOffer: true,
        salesCount: 18,
      }),
      sampleCatalogProduct({
        sku: 'QSH-WRK-208',
        name: 'DeskMate Cable Organizer Kit',
        slug: 'deskmate-cable-organizer-kit',
        brand: 'KeyCraft',
        categoryId: workspace.id,
        shortDescription: 'Reusable clips and sleeves to keep charging and desk cables tidy.',
        description:
          'Organize a workstation with adhesive cable clips, reusable hook-and-loop ties, and a flexible cable sleeve for a neat, easy-to-maintain setup.',
        specifications: {
          Pieces: '24 clips, 10 ties, 2 sleeves',
          Material: 'Silicone and hook-and-loop fabric',
          Mounting: 'Peel-and-stick clips',
          Use: 'Home and office cable management',
        },
        mrp: 999,
        sellingPrice: 699,
        costPrice: 330,
        weightGrams: 220,
        imageUrl: 'https://images.unsplash.com/photo-1593642632823-8f785ba67e45?w=900',
        keywords: ['cable organizer', 'desk accessories', 'workspace', 'office'],
        variantName: 'Black Kit',
        color: 'Black',
        quantity: 42,
        salesCount: 29,
      }),
      sampleCatalogProduct({
        sku: 'QSH-TRV-305',
        name: 'CabinReady 20-inch Carry-On Luggage',
        slug: 'cabinready-20-inch-carry-on-luggage',
        brand: 'NomadGear',
        categoryId: lifestyle.id,
        shortDescription: 'Lightweight cabin suitcase with spinner wheels and organized storage.',
        description:
          'Travel with a durable hard-shell cabin case featuring four smooth spinner wheels, a telescopic handle, internal compression straps, and a combination lock.',
        specifications: {
          Capacity: '38 Liters',
          Shell: 'Impact-resistant polycarbonate blend',
          Wheels: 'Four 360-degree spinner wheels',
          Dimensions: 'Cabin-size format',
        },
        mrp: 6999,
        sellingPrice: 5299,
        costPrice: 3650,
        weightGrams: 2800,
        imageUrl: 'https://images.unsplash.com/photo-1565026057447-bc90a3dceb87?w=900',
        keywords: ['luggage', 'carry-on', 'travel', 'suitcase'],
        variantName: 'Ocean Blue',
        color: 'Blue',
        quantity: 14,
        isFeatured: true,
        salesCount: 16,
      }),
      sampleCatalogProduct({
        sku: 'QSH-TRV-306',
        name: 'CloudRest Memory Foam Travel Pillow',
        slug: 'cloudrest-memory-foam-travel-pillow',
        brand: 'NomadGear',
        categoryId: lifestyle.id,
        shortDescription: 'Supportive travel pillow with a removable washable cover.',
        description:
          'A compact U-shaped pillow made with supportive memory foam, an adjustable front clasp, and a soft removable cover for flights and road trips.',
        specifications: {
          Fill: 'Shredded memory foam',
          Cover: 'Removable washable polyester',
          Closure: 'Adjustable front clasp',
          Storage: 'Includes travel pouch',
        },
        mrp: 1499,
        sellingPrice: 999,
        costPrice: 510,
        weightGrams: 360,
        imageUrl: 'https://images.unsplash.com/photo-1528642474498-1af0c17fd8c3?w=900',
        keywords: ['travel pillow', 'travel accessories', 'comfort', 'lifestyle'],
        variantName: 'Charcoal',
        color: 'Charcoal',
        quantity: 31,
        isSpecialOffer: true,
        salesCount: 23,
      }),
      sampleCatalogProduct({
        sku: 'QSH-TRV-307',
        name: 'RainGuard Compact Travel Umbrella',
        slug: 'rainguard-compact-travel-umbrella',
        brand: 'NomadGear',
        categoryId: lifestyle.id,
        shortDescription: 'Compact folding umbrella with a wind-resistant frame.',
        description:
          'Keep a compact umbrella close for changing weather, with a quick-open button, reinforced ribs, a wrist loop, and a protective travel sleeve.',
        specifications: {
          Canopy: 'Water-repellent polyester',
          Frame: 'Reinforced wind-resistant ribs',
          Opening: 'Automatic open, manual close',
          LengthFolded: '28cm',
        },
        mrp: 1199,
        sellingPrice: 799,
        costPrice: 390,
        weightGrams: 330,
        imageUrl: 'https://images.unsplash.com/photo-1511499767150-a48a237f0083?w=900',
        keywords: ['umbrella', 'travel', 'rain', 'accessories'],
        variantName: 'Forest Green',
        color: 'Green',
        quantity: 26,
        salesCount: 12,
      }),
      sampleCatalogProduct({
        sku: 'QSH-GAM-501',
        name: 'Arcade Wireless Gaming Controller',
        slug: 'arcade-wireless-gaming-controller',
        brand: 'ArcadeWorks',
        categoryId: gaming.id,
        shortDescription: 'Wireless gamepad with responsive controls and a comfortable grip.',
        description:
          'Play across compatible PC and mobile devices with dual analog sticks, programmable buttons, vibration feedback, and a rechargeable battery.',
        specifications: {
          Connectivity: 'Bluetooth and USB-C',
          Compatibility: 'Windows PC and supported mobile devices',
          Battery: 'Up to 16 hours',
          Features: 'Dual vibration motors',
        },
        mrp: 3299,
        sellingPrice: 2399,
        costPrice: 1350,
        weightGrams: 280,
        imageUrl: 'https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=900',
        keywords: ['gaming controller', 'gamepad', 'gaming', 'wireless'],
        variantName: 'Midnight Black',
        color: 'Black',
        quantity: 22,
        isFeatured: true,
        isSpecialOffer: true,
        salesCount: 20,
      }),
      sampleCatalogProduct({
        sku: 'QSH-GAM-502',
        name: 'NightStrike Surround Gaming Headset',
        slug: 'nightstrike-surround-gaming-headset',
        brand: 'ArcadeWorks',
        categoryId: gaming.id,
        shortDescription: 'Comfort-fit gaming headset with a detachable microphone.',
        description:
          'Hear clear in-game audio through cushioned over-ear cups with a flexible detachable microphone, inline controls, and a durable braided cable.',
        specifications: {
          Drivers: '50mm',
          Connectivity: '3.5mm wired',
          Microphone: 'Detachable noise-reducing boom',
          Compatibility: 'PC and compatible consoles',
        },
        mrp: 2799,
        sellingPrice: 1999,
        costPrice: 1080,
        weightGrams: 410,
        imageUrl: 'https://images.unsplash.com/photo-1599669454699-248893623440?w=900',
        keywords: ['gaming headset', 'headphones', 'microphone', 'gaming'],
        variantName: 'Black / Blue',
        color: 'Black',
        quantity: 18,
        isFeatured: true,
        salesCount: 15,
      }),
      sampleCatalogProduct({
        sku: 'QSH-GAM-503',
        name: 'Glide RGB Extended Gaming Mouse Pad',
        slug: 'glide-rgb-extended-gaming-mouse-pad',
        brand: 'ArcadeWorks',
        categoryId: gaming.id,
        shortDescription: 'Extended low-friction mouse surface with a subtle RGB edge.',
        description:
          'Create a consistent desk surface for keyboard and mouse with stitched edges, a non-slip rubber base, USB-powered lighting, and onboard light modes.',
        specifications: {
          Size: '800 x 300mm',
          Surface: 'Micro-textured fabric',
          Base: 'Non-slip rubber',
          Lighting: 'USB-powered RGB edge',
        },
        mrp: 1799,
        sellingPrice: 1299,
        costPrice: 670,
        weightGrams: 620,
        imageUrl: 'https://images.unsplash.com/photo-1593640408182-31c70c8268f5?w=900',
        keywords: ['gaming mouse pad', 'rgb', 'gaming accessories', 'desk'],
        variantName: 'Black',
        color: 'Black',
        quantity: 27,
        isSpecialOffer: true,
        salesCount: 21,
      }),
      sampleCatalogProduct({
        sku: 'QSH-SMH-601',
        name: 'BrightNest Wi-Fi Smart Bulb 2-Pack',
        slug: 'brightnest-wifi-smart-bulb-2-pack',
        brand: 'BrightNest',
        categoryId: smartHome.id,
        shortDescription: 'App-controlled smart bulbs with dimming and tunable white light.',
        description:
          'Set schedules and adjust brightness from a compatible app over Wi-Fi. These smart bulbs fit standard sockets and do not require a separate hub.',
        specifications: {
          Pack: 'Two bulbs',
          Base: 'E27',
          Control: 'Wi-Fi app control',
          Features: 'Dimming, schedules, tunable white',
        },
        mrp: 1899,
        sellingPrice: 1399,
        costPrice: 760,
        weightGrams: 180,
        imageUrl: 'https://images.unsplash.com/photo-1558002038-1055907df827?w=900',
        keywords: ['smart bulb', 'smart lighting', 'wifi', 'smart home'],
        variantName: 'Warm-to-Cool White',
        color: 'White',
        quantity: 25,
        isFeatured: true,
        isSpecialOffer: true,
        salesCount: 18,
      }),
      sampleCatalogProduct({
        sku: 'QSH-SMH-602',
        name: 'HomeLink Mini Smart Plug 2-Pack',
        slug: 'homelink-mini-smart-plug-2-pack',
        brand: 'BrightNest',
        categoryId: smartHome.id,
        shortDescription: 'Schedule compatible appliances using an app or voice assistant.',
        description:
          'Add convenient app-based on/off schedules to compatible appliances with compact plugs featuring overload protection and no hub requirement.',
        specifications: {
          Pack: 'Two plugs',
          Connectivity: '2.4GHz Wi-Fi',
          Features: 'Schedules, timers, energy monitoring',
          Protection: 'Overload protection',
        },
        mrp: 2199,
        sellingPrice: 1599,
        costPrice: 870,
        weightGrams: 260,
        imageUrl: 'https://images.unsplash.com/photo-1558002038-1055907df827?w=900',
        keywords: ['smart plug', 'wifi plug', 'smart home', 'automation'],
        variantName: 'White 2-Pack',
        color: 'White',
        quantity: 21,
        salesCount: 13,
      }),
      sampleCatalogProduct({
        sku: 'QSH-SMH-603',
        name: 'SafeNest Indoor Wi-Fi Security Camera',
        slug: 'safenest-indoor-wifi-security-camera',
        brand: 'BrightNest',
        categoryId: smartHome.id,
        shortDescription: 'Indoor camera with motion alerts and two-way audio.',
        description:
          'Check in from a compatible app with a wide-angle indoor camera offering clear day and night views, motion notifications, and two-way talk.',
        specifications: {
          Resolution: '1080p Full HD',
          View: 'Wide-angle lens',
          NightVision: 'Infrared night mode',
          Storage: 'Local microSD and optional cloud service',
        },
        mrp: 3499,
        sellingPrice: 2599,
        costPrice: 1650,
        weightGrams: 290,
        imageUrl: 'https://images.unsplash.com/photo-1558002038-1055907df827?w=900',
        keywords: ['security camera', 'indoor camera', 'smart home', 'wifi'],
        variantName: 'White',
        color: 'White',
        quantity: 13,
        isFeatured: true,
        salesCount: 9,
      }),
      sampleCatalogProduct({
        sku: 'QSH-CAM-701',
        name: 'CreatorOne Compact Mirrorless Camera',
        slug: 'creatorone-compact-mirrorless-camera',
        brand: 'FrameWorks',
        categoryId: cameras.id,
        shortDescription: 'Compact interchangeable-lens camera for everyday creators.',
        description:
          'Capture stills and video with a compact mirrorless body, a high-resolution sensor, a tilting screen, and built-in wireless sharing tools.',
        specifications: {
          Sensor: '24MP APS-C',
          Video: '4K at up to 30fps',
          Display: 'Tilting LCD',
          Connectivity: 'Wi-Fi and Bluetooth',
        },
        mrp: 54999,
        sellingPrice: 49999,
        costPrice: 43000,
        weightGrams: 430,
        imageUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=900',
        keywords: ['camera', 'mirrorless', 'photography', 'creator'],
        variantName: 'Body Only / Black',
        color: 'Black',
        quantity: 5,
        isFeatured: true,
        salesCount: 4,
      }),
      sampleCatalogProduct({
        sku: 'QSH-CAM-702',
        name: 'FlexPod 170cm Travel Tripod',
        slug: 'flexpod-170cm-travel-tripod',
        brand: 'FrameWorks',
        categoryId: cameras.id,
        shortDescription: 'Lightweight foldable tripod with a quick-release plate.',
        description:
          'Set up stable camera or phone shots with an adjustable aluminum tripod, a compact folded profile, a bubble level, and a quick-release mounting plate.',
        specifications: {
          Height: 'Up to 170cm',
          Material: 'Aluminum alloy',
          LoadCapacity: 'Up to 4kg',
          Mount: 'Standard quick-release plate',
        },
        mrp: 3999,
        sellingPrice: 2899,
        costPrice: 1590,
        weightGrams: 1280,
        imageUrl: 'https://images.unsplash.com/photo-1519183071298-a2962be90b8e?w=900',
        keywords: ['tripod', 'camera accessories', 'photography', 'travel'],
        variantName: 'Black',
        color: 'Black',
        quantity: 16,
        isSpecialOffer: true,
        salesCount: 12,
      }),
      sampleCatalogProduct({
        sku: 'QSH-CAM-703',
        name: 'StudioGlow Dimmable Ring Light Kit',
        slug: 'studioglow-dimmable-ring-light-kit',
        brand: 'FrameWorks',
        categoryId: cameras.id,
        shortDescription: 'Adjustable ring light kit for video calls and content creation.',
        description:
          'Light a desk or home studio with adjustable brightness and color temperature, a phone holder, USB power, and a compact tabletop stand.',
        specifications: {
          Diameter: '10 inches',
          Brightness: 'Ten levels',
          Temperature: 'Warm, neutral, and cool',
          Included: 'Light, phone holder, tabletop stand',
        },
        mrp: 2499,
        sellingPrice: 1799,
        costPrice: 960,
        weightGrams: 720,
        imageUrl: 'https://images.unsplash.com/photo-1606983340126-99ab4feaa64a?w=900',
        keywords: ['ring light', 'photography lighting', 'video', 'creator'],
        variantName: 'Black / 10-inch',
        color: 'Black',
        quantity: 20,
        salesCount: 15,
      }),
      sampleCatalogProduct({
        sku: 'QSH-FIT-801',
        name: 'AlignGrip Non-Slip Yoga Mat',
        slug: 'aligngrip-non-slip-yoga-mat',
        brand: 'MoveWell',
        categoryId: fitness.id,
        shortDescription: 'Cushioned yoga mat with textured grip on both sides.',
        description:
          'Practice at home or in class on a comfortable, easy-to-clean mat with a stable textured surface and a carry strap for storage and travel.',
        specifications: {
          Size: '183 x 61cm',
          Thickness: '6mm',
          Material: 'TPE foam',
          Included: 'Carry strap',
        },
        mrp: 1999,
        sellingPrice: 1399,
        costPrice: 740,
        weightGrams: 980,
        imageUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=900',
        keywords: ['yoga mat', 'fitness', 'exercise', 'wellness'],
        variantName: 'Sage Green',
        color: 'Green',
        quantity: 28,
        isFeatured: true,
        isSpecialOffer: true,
        salesCount: 25,
      }),
      sampleCatalogProduct({
        sku: 'QSH-FIT-802',
        name: 'FlexRoll Textured Recovery Foam Roller',
        slug: 'flexroll-textured-recovery-foam-roller',
        brand: 'MoveWell',
        categoryId: fitness.id,
        shortDescription: 'Firm textured roller for post-workout mobility routines.',
        description:
          'A durable foam roller with varied surface zones designed for controlled self-massage and stretching as part of a regular recovery routine.',
        specifications: {
          Length: '33cm',
          Core: 'High-density molded foam',
          Surface: 'Textured zones',
          Care: 'Wipe clean',
        },
        mrp: 1499,
        sellingPrice: 999,
        costPrice: 510,
        weightGrams: 640,
        imageUrl: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=900',
        keywords: ['foam roller', 'recovery', 'fitness', 'mobility'],
        variantName: 'Charcoal',
        color: 'Charcoal',
        quantity: 22,
        salesCount: 13,
      }),
      sampleCatalogProduct({
        sku: 'QSH-FIT-803',
        name: 'MoveFit Resistance Band Set',
        slug: 'movefit-resistance-band-set',
        brand: 'MoveWell',
        categoryId: fitness.id,
        shortDescription: 'Five resistance levels with a storage pouch and guide.',
        description:
          'Build a portable workout kit with five color-coded resistance bands, a fabric carry pouch, and a printed guide for varied home exercise routines.',
        specifications: {
          Set: 'Five resistance levels',
          Material: 'Natural latex',
          Included: 'Bands, carry pouch, exercise guide',
          Storage: 'Drawstring pouch',
        },
        mrp: 1299,
        sellingPrice: 899,
        costPrice: 430,
        weightGrams: 390,
        imageUrl: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=900',
        keywords: ['resistance bands', 'fitness', 'exercise', 'home workout'],
        variantName: 'Multicolor Set',
        color: 'Multicolor',
        quantity: 32,
        isFeatured: true,
        salesCount: 20,
      }),
      sampleCatalogProduct({
        sku: 'QSH-HOM-901',
        name: 'BlendEase 600W Countertop Blender',
        slug: 'blendease-600w-countertop-blender',
        brand: 'HomeKind',
        categoryId: homeKitchen.id,
        shortDescription: 'Everyday blender with a multi-speed dial and easy-clean jar.',
        description:
          'Blend smoothies and everyday ingredients with a 600W motor, stainless-steel blades, a shatter-resistant jar, and simple pulse and speed controls.',
        specifications: {
          Power: '600W',
          Jar: '1.5L shatter-resistant jar',
          Speeds: 'Three speeds plus pulse',
          Cleaning: 'Detachable blade assembly',
        },
        mrp: 3999,
        sellingPrice: 2999,
        costPrice: 1900,
        weightGrams: 2150,
        imageUrl: 'https://images.unsplash.com/photo-1570222094114-d054a817e56b?w=900',
        keywords: ['blender', 'kitchen appliance', 'home', 'smoothie'],
        variantName: 'White',
        color: 'White',
        quantity: 11,
        isFeatured: true,
        isSpecialOffer: true,
        salesCount: 12,
      }),
      sampleCatalogProduct({
        sku: 'QSH-HOM-902',
        name: 'QuickBoil 1.5L Electric Kettle',
        slug: 'quickboil-15l-electric-kettle',
        brand: 'HomeKind',
        categoryId: homeKitchen.id,
        shortDescription: 'Fast-boil stainless-steel kettle with automatic shut-off.',
        description:
          'Prepare hot drinks with a 1.5L electric kettle featuring a concealed heating element, removable filter, boil-dry protection, and a cool-touch handle.',
        specifications: {
          Capacity: '1.5 Liters',
          Power: '1500W',
          Material: 'Food-grade stainless steel',
          Safety: 'Automatic shut-off and boil-dry protection',
        },
        mrp: 2299,
        sellingPrice: 1699,
        costPrice: 930,
        weightGrams: 1050,
        imageUrl: 'https://images.unsplash.com/photo-1608482791594-6f1910e4cbe8?w=900',
        keywords: ['electric kettle', 'kitchen', 'home appliance', 'beverage'],
        variantName: 'Brushed Steel',
        color: 'Silver',
        quantity: 17,
        isSpecialOffer: true,
        salesCount: 15,
      }),
      sampleCatalogProduct({
        sku: 'QSH-HOM-903',
        name: 'StoneCraft Nonstick Cookware Set',
        slug: 'stonecraft-nonstick-cookware-set',
        brand: 'HomeKind',
        categoryId: homeKitchen.id,
        shortDescription: 'Three-piece everyday cookware set with easy-clean interiors.',
        description:
          'A practical cookware set with a nonstick interior, sturdy handles, and compatible lids for preparing everyday meals with simple cleanup.',
        specifications: {
          Pieces: 'Frying pan, saucepan, and cooking pot',
          Coating: 'PFOA-free nonstick interior',
          Compatibility: 'Gas and electric cooktops',
          Care: 'Hand wash recommended',
        },
        mrp: 5499,
        sellingPrice: 4199,
        costPrice: 2850,
        weightGrams: 2700,
        imageUrl: 'https://images.unsplash.com/photo-1556911220-bff31c812dba?w=900',
        keywords: ['cookware', 'nonstick', 'kitchen', 'home essentials'],
        variantName: 'Slate Grey Set',
        color: 'Grey',
        quantity: 9,
        salesCount: 8,
      }),
      sampleCatalogProduct({
        sku: 'QSH-BEA-1001',
        name: 'PureGlow Daily Skincare Starter Kit',
        slug: 'pureglow-daily-skincare-starter-kit',
        brand: 'PureGlow',
        categoryId: beauty.id,
        shortDescription: 'Simple daily skincare set with cleanser, moisturizer, and serum.',
        description:
          'A convenient starter set with a gentle cleanser, lightweight moisturizer, and hydrating serum. Review ingredients and perform a patch test before use.',
        specifications: {
          Included: 'Cleanser, moisturizer, hydrating serum',
          SkinType: 'Designed for normal to combination skin',
          Use: 'External use only',
          Packaging: 'Three travel-friendly bottles',
        },
        mrp: 1999,
        sellingPrice: 1499,
        costPrice: 820,
        weightGrams: 360,
        imageUrl: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=900',
        keywords: ['skincare', 'beauty', 'cleanser', 'moisturizer'],
        variantName: 'Daily Essentials Set',
        color: 'White',
        quantity: 24,
        isFeatured: true,
        isSpecialOffer: true,
        salesCount: 17,
      }),
      sampleCatalogProduct({
        sku: 'QSH-BEA-1002',
        name: 'TrimPro Rechargeable Grooming Kit',
        slug: 'trimpro-rechargeable-grooming-kit',
        brand: 'TrimPro',
        categoryId: beauty.id,
        shortDescription: 'Cordless personal trimmer with washable attachments.',
        description:
          'Maintain a simple grooming routine with a rechargeable trimmer, multiple guide combs, a precision head, and washable attachments for easy cleaning.',
        specifications: {
          Runtime: 'Up to 90 minutes',
          Charging: 'USB-C',
          Attachments: 'Four guide combs and precision head',
          Cleaning: 'Washable attachments',
        },
        mrp: 2499,
        sellingPrice: 1799,
        costPrice: 980,
        weightGrams: 280,
        imageUrl: 'https://images.unsplash.com/photo-1621607512214-68297480165e?w=900',
        keywords: ['grooming', 'trimmer', 'personal care', 'beauty'],
        variantName: 'Graphite',
        color: 'Graphite',
        quantity: 19,
        salesCount: 12,
      }),
      sampleCatalogProduct({
        sku: 'QSH-BEA-1003',
        name: 'SatinAir Ionic Hair Dryer',
        slug: 'satinair-ionic-hair-dryer',
        brand: 'PureGlow',
        categoryId: beauty.id,
        shortDescription: 'Compact hair dryer with multiple heat and airflow settings.',
        description:
          'Dry and style with adjustable heat and airflow, a removable filter for cleaning, a concentrator nozzle, and a foldable handle for storage.',
        specifications: {
          Power: '1600W',
          Settings: 'Two speeds and three heat levels',
          Included: 'Concentrator nozzle',
          Storage: 'Foldable handle',
        },
        mrp: 2999,
        sellingPrice: 2199,
        costPrice: 1250,
        weightGrams: 620,
        imageUrl: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=900',
        keywords: ['hair dryer', 'beauty', 'personal care', 'styling'],
        variantName: 'Blush Rose',
        color: 'Rose',
        quantity: 14,
        isFeatured: true,
        salesCount: 10,
      }),
      sampleCatalogProduct({
        sku: 'QSH-GRO-1101',
        name: 'Highland Arabica Coffee Beans 500g',
        slug: 'highland-arabica-coffee-beans-500g',
        brand: 'Highland Pantry',
        categoryId: grocery.id,
        shortDescription: 'Medium-roast whole coffee beans with a balanced flavor profile.',
        description:
          'A 500g pack of roasted Arabica coffee beans suited to home grinding and a range of brewing methods. Store in a cool, dry place after opening.',
        specifications: {
          NetWeight: '500g',
          Roast: 'Medium',
          Form: 'Whole beans',
          Storage: 'Keep sealed in a cool, dry place',
        },
        mrp: 799,
        sellingPrice: 649,
        costPrice: 420,
        weightGrams: 540,
        imageUrl: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=900',
        keywords: ['coffee', 'arabica', 'grocery', 'beverage'],
        variantName: 'Medium Roast / 500g',
        color: 'Brown',
        quantity: 30,
        isFeatured: true,
        isSpecialOffer: true,
        salesCount: 27,
      }),
      sampleCatalogProduct({
        sku: 'QSH-GRO-1102',
        name: 'Meadow Herbal Tea Variety Pack',
        slug: 'meadow-herbal-tea-variety-pack',
        brand: 'Highland Pantry',
        categoryId: grocery.id,
        shortDescription: 'Assorted caffeine-free herbal tea bags in individually sealed sachets.',
        description:
          'Explore a variety of herbal infusions in a convenient assortment pack. Check the ingredient and allergen information on the package before use.',
        specifications: {
          Pack: '30 individually wrapped tea bags',
          Varieties: 'Six herbal blends',
          Caffeine: 'Caffeine-free varieties',
          Storage: 'Store in a cool, dry place',
        },
        mrp: 599,
        sellingPrice: 449,
        costPrice: 280,
        weightGrams: 180,
        imageUrl: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=900',
        keywords: ['herbal tea', 'tea', 'grocery', 'beverage'],
        variantName: 'Variety Pack',
        color: 'Assorted',
        quantity: 36,
        salesCount: 20,
      }),
      sampleCatalogProduct({
        sku: 'QSH-GRO-1103',
        name: 'HomeCare Surface Cleaning Starter Set',
        slug: 'homecare-surface-cleaning-starter-set',
        brand: 'HomeCare',
        categoryId: grocery.id,
        shortDescription: 'Everyday home-cleaning set with reusable cloths and surface cleaner.',
        description:
          'A practical household essentials set with a multi-surface cleaner and reusable microfiber cloths. Follow product-label directions and keep cleaning products away from children.',
        specifications: {
          Included: '1 surface cleaner and 4 microfiber cloths',
          CleanerVolume: '500ml',
          Use: 'Common washable household surfaces',
          Storage: 'Store upright and follow label directions',
        },
        mrp: 499,
        sellingPrice: 379,
        costPrice: 210,
        weightGrams: 780,
        imageUrl: 'https://images.unsplash.com/photo-1585421514284-efb74c2b69ba?w=900',
        keywords: ['cleaning essentials', 'home care', 'grocery', 'household'],
        variantName: 'Starter Set',
        color: 'Assorted',
        quantity: 29,
        isSpecialOffer: true,
        salesCount: 16,
      }),
      sampleCatalogProduct({
        sku: 'QSH-BND-1201',
        name: 'Workday Essentials Desk Bundle',
        slug: 'workday-essentials-desk-bundle',
        brand: 'QSH Select',
        categoryId: bundles.id,
        shortDescription: 'Curated keyboard, mouse, and desk accessory set for a home office.',
        description:
          'A coordinated starter bundle for a tidy work setup, combining a compact wireless keyboard, ergonomic mouse, and a reusable desk organizer.',
        specifications: {
          Included: 'Keyboard, wireless mouse, desk organizer',
          Connectivity: 'Wireless keyboard and mouse',
          Use: 'Home office and study desks',
          Packaging: 'Gift-ready carton',
        },
        mrp: 7999,
        sellingPrice: 6499,
        costPrice: 4450,
        weightGrams: 1680,
        imageUrl: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=900',
        keywords: ['bundle', 'workspace', 'home office', 'gift set'],
        variantName: 'Graphite Bundle',
        color: 'Graphite',
        quantity: 7,
        isFeatured: true,
        isSpecialOffer: true,
        salesCount: 6,
      }),
      sampleCatalogProduct({
        sku: 'QSH-BND-1202',
        name: 'Weekend Travel Gift Set',
        slug: 'weekend-travel-gift-set',
        brand: 'QSH Select',
        categoryId: bundles.id,
        shortDescription: 'Travel-ready gift set with packing organizers and a bottle.',
        description:
          'A useful travel gift set pairing a compact bottle with a coordinated set of packing organizers, presented in a reusable storage pouch.',
        specifications: {
          Included: 'Insulated bottle, four packing organizers, storage pouch',
          BottleCapacity: '600ml',
          Material: 'Stainless steel and recycled fabric',
          Packaging: 'Gift-ready carton',
        },
        mrp: 3499,
        sellingPrice: 2799,
        costPrice: 1720,
        weightGrams: 980,
        imageUrl: 'https://images.unsplash.com/photo-1513201099705-a9746e1e201f?w=900',
        keywords: ['travel bundle', 'gift set', 'travel accessories', 'bundle'],
        variantName: 'Sage Travel Set',
        color: 'Sage',
        quantity: 11,
        isSpecialOffer: true,
        salesCount: 9,
      }),
      sampleCatalogProduct({
        sku: 'QSH-BND-1203',
        name: 'Sound & Chill Audio Gift Box',
        slug: 'sound-chill-audio-gift-box',
        brand: 'QSH Select',
        categoryId: bundles.id,
        shortDescription: 'Gift box pairing portable audio with everyday listening accessories.',
        description:
          'A curated audio gift set with a compact Bluetooth speaker, a protective carry pouch, and a USB-C charging cable for convenient listening on the go.',
        specifications: {
          Included: 'Portable speaker, carry pouch, USB-C cable',
          Connectivity: 'Bluetooth',
          Playback: 'Up to 10 hours',
          Packaging: 'Gift-ready carton',
        },
        mrp: 5999,
        sellingPrice: 4699,
        costPrice: 3100,
        weightGrams: 940,
        imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=900',
        keywords: ['audio bundle', 'gift box', 'speaker', 'bundle'],
        variantName: 'Ocean Blue Set',
        color: 'Blue',
        quantity: 8,
        isFeatured: true,
        salesCount: 5,
      }),
    ],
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

  const imageCorrections = [
    {
      invalidUrl: 'https://images.unsplash.com/photo-1586816879360-004f5b0c51e7?w=900',
      workingUrl: 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=900',
    },
    {
      invalidUrl: 'https://images.unsplash.com/photo-1616628182506-8a1f0a3b4e67?w=900',
      workingUrl: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=900',
    },
    {
      invalidUrl: 'https://images.unsplash.com/photo-1553531384-411a247ecd73?w=900',
      workingUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=900',
    },
  ];

  for (const image of imageCorrections) {
    await prisma.productImage.updateMany({
      where: { url: image.invalidUrl },
      data: { url: image.workingUrl },
    });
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
