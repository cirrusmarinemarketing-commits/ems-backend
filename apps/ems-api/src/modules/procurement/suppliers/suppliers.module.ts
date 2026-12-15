import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Supplier } from './entities/supplier.entity';
import { SupplierBankAccount } from './entities/supplier-bank-account.entity';
import { SupplierBrand } from './entities/supplier-brand.entity';
import { SupplierController } from './suppliers.controller';
import { SupplierService } from './suppliers.service';
import { AuthModule } from '../../auth/auth.module';
import { User } from '../../user-access/entities/user.entity';
import { Brand } from '../../inventory/brands/entities/brand.entity';

// claude_prompt.txt ("Implement Supplier Create and Update APIs"): Brand is
// registered here too even though SupplierService never injects it via
// @InjectRepository -- it only reaches Brand through
// `manager.getRepository(Brand)` inside an active transaction (to validate
// submitted brandIds against inventory.brands), which works against any
// entity TypeORM's DataSource knows about regardless of this list. Listed
// anyway for the same documentation reason device-scans.module.ts keeps an
// otherwise-unused entity in its own forFeature array.
@Module({
  imports: [TypeOrmModule.forFeature([Supplier, SupplierBankAccount, SupplierBrand, Brand, User]), AuthModule],
  controllers: [SupplierController],
  providers: [SupplierService],
  exports: [SupplierService],
})
export class SupplierModule {}
