import { PrismaClient } from '@prisma/client';

export * from '@prisma/client';

/**
 * Tenant-scoped Prisma client.
 *
 * In production, the API creates one of these per request and sets the
 * current store id via `SET LOCAL` inside a transaction. RLS policies
 * defined in 0001_rls then enforce isolation at the DB layer.
 */
export function createPrismaClient() {
  const prisma = new PrismaClient({
    log: process.env.NODE_ENV === 'production' ? ['error', 'warn'] : ['error', 'warn'],
  });
  return prisma;
}

/**
 * Run `fn` in a transaction where the given store id is the current tenant.
 * RLS will scope every query inside `fn` to that tenant.
 */
export async function withTenant<T>(
  prisma: PrismaClient,
  storeId: string,
  fn: (tx: Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL app.current_store_id = '${storeId}'`);
    return fn(tx);
  });
}

let _singleton: PrismaClient | undefined;
export function prismaSingleton(): PrismaClient {
  if (!_singleton) _singleton = createPrismaClient();
  return _singleton;
}
