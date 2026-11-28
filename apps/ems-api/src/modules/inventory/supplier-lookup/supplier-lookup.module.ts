import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SupplierLookupController } from './supplier-lookup.controller';
import { SupplierLookupService } from './supplier-lookup.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

// JwtAuthGuard needs the User repository bound directly in this module's
// graph (same convention uploads.module.ts already established in
// Round 7, after that exact gap was found by actually starting the
// server, not assumed).
@Module({
  imports: [TypeOrmModule.forFeature([User]), AuthModule],
  controllers: [SupplierLookupController],
  providers: [SupplierLookupService],
})
export class SupplierLookupModule {}
