import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryUploadsController } from './uploads.controller';
import { StorageModule } from '../../storage/storage.module';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';

// claude_prompt.txt ("Round 7"), Task 6: only depends on StorageModule
// (already exports StorageService) and AuthModule, plus the same
// TypeOrmModule.forFeature([User]) StorageModule's own module registers
// alongside AuthModule -- JwtAuthGuard needs the User repository bound
// directly in this module's graph, not only reachable through
// AuthModule. No PermissionGuard/PermissionsService -- "protect it only
// with the existing authentication."
@Module({
  imports: [TypeOrmModule.forFeature([User]), StorageModule, AuthModule],
  controllers: [InventoryUploadsController],
})
export class InventoryUploadsModule {}
