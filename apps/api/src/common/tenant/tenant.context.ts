import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';

export interface TenantContext {
  storeId: string;
  storeSlug: string;
  enabledModules: string[];
}

/**
 * Per-request tenant context. Backed by AsyncLocalStorage so any service
 * deep in the call tree can read `current()` without prop drilling.
 */
@Injectable()
export class TenantContextService {
  private static readonly als = new AsyncLocalStorage<TenantContext>();

  run<T>(ctx: TenantContext, fn: () => T): T {
    return TenantContextService.als.run(ctx, fn);
  }

  current(): TenantContext | undefined {
    return TenantContextService.als.getStore();
  }

  require(): TenantContext {
    const ctx = this.current();
    if (!ctx) throw new Error('Tenant context not set for this request');
    return ctx;
  }
}
