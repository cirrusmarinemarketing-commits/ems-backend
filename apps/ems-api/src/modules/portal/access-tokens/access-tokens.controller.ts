import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ClientAccessTokenService } from './access-tokens.service';
import { ClientAccessToken } from './entities/client-access-token.entity';
import { CreateClientAccessTokenDto } from './dto/create-client-access-token.dto';
import { UpdateClientAccessTokenDto } from './dto/update-client-access-token.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../../auth/guards/permission.guard';
import { RequirePermission } from '../../auth/decorators/require-permission.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { User } from '../../user-access/entities/user.entity';
import { PermissionsService } from '../../auth/permissions.service';

const UUID_PARAM = ':id';
const REDACTED_TOKEN = '[redacted]';

@Controller('portal/access-tokens')
export class ClientAccessTokenController {
  constructor(
    private readonly service: ClientAccessTokenService,
    private readonly permissionsService: PermissionsService,
  ) {}

  // [Complete EMS Backend Security Audit, claude_prompt.txt v225 --
  // Finding 2, HIGH] `token` is the entire client-portal authentication
  // mechanism (no client login exists on this platform -- see the
  // entity's own comment) -- whoever holds it can impersonate that
  // client. `portal.read` is held by Staff/Viewer/Technician/Stock-Store
  // in addition to the administrative roles, so list/detail were leaking
  // every live, unexpired client token to accounts with no legitimate
  // need to see one again after it was generated and shared. Gated on
  // the existing `portal.update` code -- the one portal.* permission
  // that cleanly separates Owner/Admin/Manager/Accountant from everyone
  // else. `create`'s response is deliberately left unredacted: it is the
  // intended one-time reveal for whoever generates the link (Staff holds
  // `portal.create` and needs the real value to hand to the client), not
  // a list/detail browse.
  private async canViewTokenSecret(userId: string): Promise<boolean> {
    const codes = await this.permissionsService.getPermissionCodesForUser(userId);
    if (!codes.has('portal.update')) return false;

    // A raw role-permission row is not necessarily an effective permission:
    // PermissionGuard also checks the permission domain against access_scope.
    // Same pattern as the other self-scoping checks in this round/v224.
    try {
      await this.permissionsService.assertPermission(userId, 'portal.update');
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) return false;
      throw error;
    }
  }

  private redact(record: ClientAccessToken, canViewSecret: boolean): ClientAccessToken {
    if (canViewSecret) return record;
    return { ...record, token: REDACTED_TOKEN };
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.read')
  @Get()
  async findAll(@CurrentUser() user: User) {
    const [records, canViewSecret] = await Promise.all([
      this.service.findAll(),
      this.canViewTokenSecret(user.id),
    ]);
    return records.map((r) => this.redact(r, canViewSecret));
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.read')
  @Get(UUID_PARAM)
  async findOne(@Param('id') id: string, @CurrentUser() user: User) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(`ClientAccessToken ${id} not found`);
    return this.redact(record, await this.canViewTokenSecret(user.id));
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.create')
  @Post()
  create(@Body() dto: CreateClientAccessTokenDto) {
    return this.service.create(dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.update')
  @Patch(UUID_PARAM)
  async update(@Param('id') id: string, @Body() dto: UpdateClientAccessTokenDto) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`ClientAccessToken ${id} not found`);
    return this.service.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('portal.delete')
  @Delete(UUID_PARAM)
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    const existing = await this.service.findOne(id);
    if (!existing) throw new NotFoundException(`ClientAccessToken ${id} not found`);
    await this.service.remove(id);
  }
}
