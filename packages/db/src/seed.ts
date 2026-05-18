/**
 * Seed script — creates one demo store ("Green Mart") with sample catalog,
 * one owner user, a few delivery slots, and a published storefront layout.
 *
 * Run with: pnpm db:seed
 */
import { PrismaClient, StoreRole, ProductStatus, SlotType, UnitOfMeasure } from '@prisma/client';
import { randomUUID } from 'crypto';
import { createHash } from 'crypto';

const prisma = new PrismaClient();

// In real auth code we use bcrypt — for seeding we use a deterministic hash.
function seedHash(pw: string) {
  return 'seed$' + createHash('sha256').update(pw).digest('hex');
}

async function main() {
  console.log('🌱  Seeding GroceryOS demo data...');

  // ---- Owner user --------------------------------------------------------
  const owner = await prisma.user.upsert({
    where: { email: 'owner@greenmart.test' },
    update: {},
    create: {
      email: 'owner@greenmart.test',
      passwordHash: seedHash('password123'),
      name: 'Sam Owner',
      emailVerifiedAt: new Date(),
    },
  });

  // ---- Store --------------------------------------------------------------
  const store = await prisma.store.upsert({
    where: { slug: 'greenmart' },
    update: {},
    create: {
      slug: 'greenmart',
      name: 'Green Mart',
      plan: 'growth',
      status: 'active',
      brandingJson: {
        colors: {
          primary: '64 122 81',      // deep green
          primaryFg: '255 255 255',
          accent: '212 134 56',      // amber
          accentFg: '255 255 255',
          surface: '252 250 245',
          surfaceFg: '32 28 24',
          surfaceMuted: '240 235 225',
          border: '220 213 200',
        },
        fonts: { display: 'Fraunces', sans: 'Inter' },
        radius: '0.5rem',
        heroStyle: 'editorial',
        logoUrl: '/demo/greenmart-logo.svg',
      },
      domains: {
        create: [
          { domain: 'greenmart.localhost:3000', isPrimary: true, sslStatus: 'local' },
        ],
      },
      modules: {
        create: [
          { moduleKey: 'inventory-pos-sync', enabled: true, enabledAt: new Date() },
          { moduleKey: 'delivery-pickup', enabled: true, enabledAt: new Date() },
        ],
      },
      memberships: {
        create: [{ userId: owner.id, role: StoreRole.owner }],
      },
    },
  });

  console.log(`   ✓ Store: ${store.name} (${store.id})`);

  // ---- Categories ---------------------------------------------------------
  const categoryDefs = [
    { slug: 'produce', name: 'Produce', position: 1 },
    { slug: 'bakery', name: 'Bakery', position: 2 },
    { slug: 'meat-seafood', name: 'Meat & Seafood', position: 3 },
    { slug: 'dairy-eggs', name: 'Dairy & Eggs', position: 4 },
    { slug: 'pantry', name: 'Pantry', position: 5 },
    { slug: 'frozen', name: 'Frozen', position: 6 },
    { slug: 'beverages', name: 'Beverages', position: 7 },
    { slug: 'prepared-foods', name: 'Prepared Foods', position: 8 },
  ];

  const categories = await Promise.all(
    categoryDefs.map((c) =>
      prisma.category.upsert({
        where: { storeId_slug: { storeId: store.id, slug: c.slug } },
        update: {},
        create: { ...c, storeId: store.id },
      }),
    ),
  );
  const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));

  // ---- Products -----------------------------------------------------------
  const productDefs: Array<{
    category: string;
    sku: string;
    slug: string;
    name: string;
    description: string;
    brand?: string;
    unit: UnitOfMeasure;
    priceCents: number;
    salePriceCents?: number;
    stock: number;
    tags?: string[];
  }> = [
    { category: 'produce', sku: 'AVOCADO-HASS', slug: 'organic-hass-avocado', name: 'Organic Hass Avocado', description: 'Hand-picked, ripe and ready to eat. Sourced from California growers.', unit: 'each', priceCents: 199, stock: 80, tags: ['organic'] },
    { category: 'produce', sku: 'STRAW-ORG-1LB', slug: 'organic-strawberries-1lb', name: 'Organic Strawberries, 1 lb', description: 'Sweet, juicy strawberries — peak season pick.', unit: 'each', priceCents: 599, salePriceCents: 449, stock: 35, tags: ['organic', 'sale'] },
    { category: 'produce', sku: 'BAN-BUNCH', slug: 'bananas-bunch', name: 'Bananas, Bunch', description: 'Fair-trade bananas, sold by the bunch.', unit: 'lb', priceCents: 69, stock: 200 },
    { category: 'bakery', sku: 'SDOUGH-LOAF', slug: 'sourdough-loaf', name: 'Country Sourdough Loaf', description: 'Hand-shaped and baked fresh in-store every morning.', brand: 'Green Mart Bakery', unit: 'each', priceCents: 799, stock: 24 },
    { category: 'bakery', sku: 'CROISS-BUTTER', slug: 'butter-croissant', name: 'Butter Croissant', description: 'Laminated all-butter croissant. Best within 24 hours.', brand: 'Green Mart Bakery', unit: 'each', priceCents: 449, stock: 36 },
    { category: 'meat-seafood', sku: 'SALMON-FILLET', slug: 'wild-salmon-fillet', name: 'Wild Sockeye Salmon Fillet', description: 'Sustainably caught Alaskan sockeye. Skin on, pin-boned.', unit: 'lb', priceCents: 2899, stock: 14, tags: ['wild-caught'] },
    { category: 'meat-seafood', sku: 'CHICKEN-BREAST', slug: 'organic-chicken-breast', name: 'Organic Chicken Breast', description: 'Air-chilled, boneless skinless. Pasture-raised.', unit: 'lb', priceCents: 999, stock: 28, tags: ['organic'] },
    { category: 'dairy-eggs', sku: 'EGGS-PASTURE-12', slug: 'pasture-raised-eggs-12ct', name: 'Pasture-Raised Eggs, 12 ct', description: 'From a family farm 90 miles away. Brown, mixed sizes.', brand: 'Sunnyfield Farm', unit: 'each', priceCents: 749, stock: 60, tags: ['local'] },
    { category: 'dairy-eggs', sku: 'MILK-WHOLE-HG', slug: 'whole-milk-half-gallon', name: 'Whole Milk, ½ Gallon', description: 'Non-homogenized, glass bottle.', brand: 'Sunnyfield Farm', unit: 'each', priceCents: 599, stock: 40, tags: ['local'] },
    { category: 'pantry', sku: 'OLIVE-OIL-EVOO', slug: 'extra-virgin-olive-oil-500ml', name: 'Extra Virgin Olive Oil, 500ml', description: 'Single-estate, cold-pressed. From the Sicilian coast.', brand: 'Casa Rossi', unit: 'each', priceCents: 1899, stock: 22 },
    { category: 'pantry', sku: 'PASTA-RIGATONI', slug: 'bronze-die-rigatoni', name: 'Bronze-Die Rigatoni, 500g', description: 'Bronze die-cut pasta with a rough surface that holds sauce.', brand: 'Casa Rossi', unit: 'each', priceCents: 499, stock: 50 },
    { category: 'frozen', sku: 'PIZZA-MARG', slug: 'frozen-margherita-pizza', name: 'Frozen Margherita Pizza', description: 'Wood-fired then frozen. Ready in 10 minutes.', unit: 'each', priceCents: 999, stock: 30 },
    { category: 'beverages', sku: 'COFFEE-WBEAN', slug: 'whole-bean-coffee-12oz', name: 'Whole Bean Coffee, 12 oz', description: 'Medium roast, single origin Ethiopia. Roasted in-house weekly.', brand: 'Green Mart Roastery', unit: 'each', priceCents: 1599, stock: 25, tags: ['local'] },
    { category: 'beverages', sku: 'KOMB-GINGER', slug: 'ginger-kombucha-16oz', name: 'Ginger Kombucha, 16 oz', description: 'Raw, unpasteurized, brewed locally.', unit: 'each', priceCents: 449, stock: 40, tags: ['local'] },
    { category: 'prepared-foods', sku: 'SOUP-TOMATO-Q', slug: 'tomato-basil-soup-quart', name: 'Tomato Basil Soup, Quart', description: 'House-made in our kitchen. Heat and serve.', brand: 'Green Mart Kitchen', unit: 'each', priceCents: 899, stock: 18 },
  ];

  for (const p of productDefs) {
    const product = await prisma.product.upsert({
      where: { storeId_slug: { storeId: store.id, slug: p.slug } },
      update: {},
      create: {
        storeId: store.id,
        categoryId: catBySlug[p.category]!.id,
        sku: p.sku,
        slug: p.slug,
        name: p.name,
        description: p.description,
        brand: p.brand,
        unitOfMeasure: p.unit,
        status: ProductStatus.active,
        tags: p.tags ?? [],
        imageUrls: [`/demo/products/${p.slug}.jpg`],
      },
    });

    const variant = await prisma.productVariant.upsert({
      where: { storeId_sku: { storeId: store.id, sku: p.sku } },
      update: {},
      create: {
        productId: product.id,
        storeId: store.id,
        name: 'Default',
        sku: p.sku,
        priceCents: p.salePriceCents ?? p.priceCents,
        compareAtPriceCents: p.salePriceCents ? p.priceCents : null,
        isDefault: true,
      },
    });

    await prisma.inventoryLevel.upsert({
      where: { variantId_locationId: { variantId: variant.id, locationId: 'main' } },
      update: {},
      create: {
        storeId: store.id,
        variantId: variant.id,
        locationId: 'main',
        quantityOnHand: p.stock,
      },
    });
  }
  console.log(`   ✓ Products: ${productDefs.length}`);

  // ---- Delivery slots (next 3 days) --------------------------------------
  const slotDefs: Array<{ daysOut: number; startHour: number; endHour: number; type: SlotType }> = [];
  for (let d = 1; d <= 3; d++) {
    for (const [s, e] of [[10, 12], [12, 14], [14, 16], [16, 18]] as [number, number][]) {
      slotDefs.push({ daysOut: d, startHour: s, endHour: e, type: SlotType.delivery });
      slotDefs.push({ daysOut: d, startHour: s, endHour: e, type: SlotType.pickup });
    }
  }
  for (const s of slotDefs) {
    const starts = new Date();
    starts.setDate(starts.getDate() + s.daysOut);
    starts.setHours(s.startHour, 0, 0, 0);
    const ends = new Date(starts);
    ends.setHours(s.endHour);
    await prisma.deliverySlot.create({
      data: { storeId: store.id, type: s.type, startsAt: starts, endsAt: ends, capacity: 12 },
    });
  }
  console.log(`   ✓ Delivery & pickup slots: ${slotDefs.length}`);

  // ---- Storefront layout --------------------------------------------------
  await prisma.storefrontBlock.deleteMany({ where: { storeId: store.id } });
  await prisma.storefrontBlock.createMany({
    data: [
      {
        storeId: store.id,
        kind: 'hero',
        position: 1,
        publishedAt: new Date(),
        contentJson: {
          headline: 'Real food. From your neighborhood.',
          subhead: 'Local farms, fresh-baked bread, and pickup or delivery in under two hours.',
          ctaLabel: 'Shop produce',
          ctaHref: '/c/produce',
          imageUrl: '/demo/hero-produce.jpg',
        },
      },
      {
        storeId: store.id,
        kind: 'category_tiles',
        position: 2,
        publishedAt: new Date(),
        contentJson: { categorySlugs: ['produce', 'bakery', 'meat-seafood', 'dairy-eggs', 'pantry', 'beverages'] },
      },
      {
        storeId: store.id,
        kind: 'featured_collection',
        position: 3,
        publishedAt: new Date(),
        contentJson: {
          title: 'On sale this week',
          productSlugs: ['organic-strawberries-1lb'],
        },
      },
      {
        storeId: store.id,
        kind: 'editorial',
        position: 4,
        publishedAt: new Date(),
        contentJson: {
          title: 'In the kitchen',
          items: [
            { title: 'Three sourdough sandwich ideas', imageUrl: '/demo/editorial-sourdough.jpg', href: '#' },
            { title: 'A spring strawberry shortcake', imageUrl: '/demo/editorial-strawberry.jpg', href: '#' },
            { title: 'Meet our pastured-egg farmer', imageUrl: '/demo/editorial-farmer.jpg', href: '#' },
          ],
        },
      },
    ],
  });
  console.log('   ✓ Storefront layout published');

  console.log('\n✅ Seed complete.');
  console.log('   Storefront:  http://greenmart.localhost:3000');
  console.log('   Admin login: owner@greenmart.test / password123 @ http://admin.localhost:3001\n');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
