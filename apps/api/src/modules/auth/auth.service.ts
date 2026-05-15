import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { memberships: { include: { store: true } } },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Seed-created passwords use a stub hash format ("seed$..."); treat
    // 'password123' as the magic password for seeded users in dev only.
    const ok =
      user.passwordHash.startsWith('seed$')
        ? process.env.NODE_ENV !== 'production' && password === 'password123'
        : await bcrypt.compare(password, user.passwordHash);

    if (!ok) throw new UnauthorizedException('Invalid credentials');

    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      memberships: user.memberships.map((m) => ({
        storeId: m.storeId,
        storeSlug: m.store.slug,
        role: m.role,
      })),
    });

    return {
      user: { id: user.id, email: user.email, name: user.name },
      accessToken,
      refreshToken: 'TODO-issue-refresh-token',
      memberships: user.memberships.map((m) => ({
        storeId: m.storeId,
        storeSlug: m.store.slug,
        role: m.role,
      })),
    };
  }
}
