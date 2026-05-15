import { CanActivate, ExecutionContext, Injectable, NotFoundException, SetMetadata, applyDecorators, UseGuards } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantContextService } from './tenant.context';
import type { ModuleKey } from '@groceryos/modules';

export const MODULE_KEY_META = 'groceryos:required-module';

@Injectable()
class RequiresModuleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenant: TenantContextService,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<ModuleKey>(MODULE_KEY_META, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required) return true;
    const tc = this.tenant.require();
    if (!tc.enabledModules.includes(required)) {
      // 404, not 403 — we don't acknowledge a disabled feature exists.
      throw new NotFoundException();
    }
    return true;
  }
}

export function RequiresModule(key: ModuleKey) {
  return applyDecorators(SetMetadata(MODULE_KEY_META, key), UseGuards(RequiresModuleGuard));
}
