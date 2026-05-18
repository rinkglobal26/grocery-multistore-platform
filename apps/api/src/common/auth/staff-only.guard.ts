import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  applyDecorators,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { FastifyRequest } from 'fastify';

/**
 * Verifies the bearer token is a valid JWT issued by AuthService and stashes
 * the decoded payload on the request as `req.user`. Used by admin write
 * endpoints to keep the public API from accepting catalog mutations.
 *
 * Note: role-based access (owner vs picker etc.) is not enforced here yet —
 * that's the next layer once we have more sensitive operations.
 */
@Injectable()
export class StaffOnlyGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<FastifyRequest>();
    const auth = req.headers['authorization'];
    if (typeof auth !== 'string' || !auth.toLowerCase().startsWith('bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }
    const token = auth.slice(7).trim();
    try {
      const payload = await this.jwt.verifyAsync(token);
      (req as any).user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}

export function StaffOnly() {
  return applyDecorators(UseGuards(StaffOnlyGuard));
}
