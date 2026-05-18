import { Injectable, NestMiddleware, NotFoundException } from '@nestjs/common';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { PrismaService } from '../prisma/prisma.service';
import { TenantContextService } from './tenant.context';

/**
 * Resolves the tenant for the incoming request and attaches the context
 * via AsyncLocalStorage so downstream services see it without param passing.
 *
 * Resolution order:
 *   1. X-Store-Slug header (used by the admin app once the user picks a store)
 *   2. Host header subdomain (used by the storefront via subdomain routing)
 *   3. None → for unscoped endpoints like /v1/auth/login, /v1/health
 */
@Injectable()
export class TenantMiddleware implements NestMiddleware {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
  ) {}

  async use(req: FastifyRequest['raw'], _res: FastifyReply['raw'], next: () => void) {
    const slug = this.resolveSlug(req);

    if (!slug) {
      // Unscoped — let it through; route guards will reject anything tenant-scoped.
      return next();
    }

    const store = await this.prisma.store.findUnique({
      where: { slug },
      include: { modules: true },
    });

    if (!store || store.status === 'cancelled') {
      throw new NotFoundException(`Store '${slug}' not found`);
    }

    const enabledModules = store.modules.filter((m) => m.enabled).map((m) => m.moduleKey);

    return this.tenant.run(
      { storeId: store.id, storeSlug: store.slug, enabledModules },
      () => next(),
    );
  }

  private resolveSlug(req: FastifyRequest['raw']): string | undefined {
    const explicit = req.headers['x-store-slug'];
    if (typeof explicit === 'string' && explicit) return explicit;

    const host = (req.headers['host'] ?? '').toString().split(':')[0];
    if (!host) return undefined;

    // dev:   greenmart.api.localhost  → "greenmart"
    // prod:  api.groceryos.app  → no subdomain → undefined (this is the platform host)
    //        greenmart.groceryos.app → "greenmart" (storefront calls API via proxy)
    const parts = host.split('.');
    if (parts.length < 2) return undefined;
    const first = parts[0];
    if (!first || first === 'api' || first === 'admin' || first === 'platform') return undefined;
    return first;
  }
}
