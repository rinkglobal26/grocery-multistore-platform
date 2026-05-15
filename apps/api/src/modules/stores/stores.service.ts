import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { StoreDto, StoreBrandingDto } from '@groceryos/types';

const DEFAULT_BRANDING: StoreBrandingDto = {
  colors: {
    primary: '32 32 32',
    primaryFg: '255 255 255',
    accent: '212 134 56',
    accentFg: '255 255 255',
    surface: '255 255 255',
    surfaceFg: '32 32 32',
    surfaceMuted: '245 245 245',
    border: '220 220 220',
  },
  fonts: { display: 'Inter', sans: 'Inter' },
  radius: '0.5rem',
  heroStyle: 'minimal',
};

@Injectable()
export class StoresService {
  constructor(private readonly prisma: PrismaService) {}

  async getBySlug(slug: string): Promise<StoreDto> {
    const store = await this.prisma.store.findUnique({
      where: { slug },
      include: { modules: true },
    });
    if (!store) throw new NotFoundException();
    return this.toDto(store);
  }

  private toDto(store: any): StoreDto {
    const branding = { ...DEFAULT_BRANDING, ...(store.brandingJson ?? {}) } as StoreBrandingDto;
    return {
      id: store.id,
      slug: store.slug,
      name: store.name,
      timezone: store.timezone,
      currency: store.currency,
      branding,
      enabledModules: (store.modules ?? [])
        .filter((m: any) => m.enabled)
        .map((m: any) => m.moduleKey),
    };
  }
}
