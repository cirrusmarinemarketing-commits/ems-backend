import { Controller, ForbiddenException, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { CertificationService } from './certifications.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';
import { PermissionsService } from '../../auth/permissions.service';

@Controller('training/certifications')
export class CertificationController {
  constructor(
    private readonly service: CertificationService,
    private readonly permissionsService: PermissionsService,
  ) {}

  // [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
  // Finding 4] Before this round, findAll()/findOne() had no ownership
  // check -- any training.read holder, including Staff, could see every
  // employee's certification record (memberId, documentUrl, expiryDate).
  // Same role boundary as Finding 3 / v224's team-members fix.
  private async isSelfServiceScoped(userId: string): Promise<boolean> {
    const [isTechnician, isStaff, permissionCodes] = await Promise.all([
      this.permissionsService.isTechnician(userId),
      this.permissionsService.isStaff(userId),
      this.permissionsService.getPermissionCodesForUser(userId),
    ]);
    if (!isTechnician && !isStaff) return false;
    if (!permissionCodes.has('training.update')) return true;

    try {
      await this.permissionsService.assertPermission(userId, 'training.update');
      return false;
    } catch (error) {
      if (error instanceof ForbiddenException) return true;
      throw error;
    }
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('training.read')
  @Get()
  async findAll(@CurrentUser() user: User) {
    if (await this.isSelfServiceScoped(user.id)) {
      return this.service.findAllForMember(user.id);
    }
    return this.service.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('training.read')
  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`Certification ${id} not found`);
    if (record.memberId !== user.id && (await this.isSelfServiceScoped(user.id))) {
      throw new ForbiddenException('You can only view your own certifications');
    }
    return record;
  }
}
