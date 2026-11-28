import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from './entities/company.entity';
import { CompanyBankAccount } from './entities/company-bank-account.entity';
import { User } from '../user-access/entities/user.entity';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { AuthModule } from '../auth/auth.module';

// [Companies -> core migration, claude_prompt.txt] Registered directly in
// AppModule (not nested under InventoryModule) -- company data is a
// cross-cutting core concern read by HR, inventory, and sales alike, the
// same registration pattern already used for departments/roles/
// user-access.
//
// User is registered here (unused by this module's own service) because
// JwtAuthGuard on CompaniesController needs it injected -- same pattern
// as DepartmentsModule, which registers User for the same reason.
@Module({
  imports: [TypeOrmModule.forFeature([Company, CompanyBankAccount, User]), AuthModule],
  controllers: [CompaniesController],
  providers: [CompaniesService],
  exports: [CompaniesService],
})
export class CompaniesModule {}
