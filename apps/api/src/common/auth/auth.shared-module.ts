import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { StaffOnlyGuard } from './staff-only.guard';

/**
 * Provides the JwtService + guards globally so any controller can use
 * @StaffOnly() without having to import a module per file.
 */
@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-secret-change-me',
    }),
  ],
  providers: [StaffOnlyGuard],
  exports: [JwtModule, StaffOnlyGuard],
})
export class SharedAuthModule {}
