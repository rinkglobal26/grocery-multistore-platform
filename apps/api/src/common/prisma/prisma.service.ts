import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@groceryos/db';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Run `fn` inside a transaction with the given tenant set via
   * `SET LOCAL app.current_store_id`. RLS policies in the DB then
   * filter every query inside fn to that tenant.
   */
  async withTenant<T>(storeId: string, fn: (tx: PrismaClient) => Promise<T>): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL app.current_store_id = '${storeId}'`);
      return fn(tx as unknown as PrismaClient);
    });
  }
}
