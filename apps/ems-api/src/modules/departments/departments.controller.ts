
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  NotFoundException,
  UseGuards,
  Request,
} from '@nestjs/common';

import { DepartmentsService } from './departments.service';

import { CreateDepartmentDto } from './dto/create-department.dto';
import {
  UpdateDepartmentDto,
  UpdateDepartmentStatusDto,
} from './dto/update-department.dto';

import { TransferUserDepartmentDto } from './dto/transfer-user-department.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionGuard } from '../auth/guards/permission.guard';
import { RequirePermission } from '../auth/decorators/require-permission.decorator';

// [HR module creation flows, claude_prompt.txt] "Add authentication and
// permission guards to all routes of the departments controller that
// currently have none, following the convention used in
// user-access.controller (read permission for GET routes, create/update/
// delete for writes, using the existing user_access.* keys)." Before this
// round, only POST /departments/transfer had any guard at all -- every
// other route here was fully unauthenticated.
@Controller('departments')
export class DepartmentsController {
  constructor(
    private readonly departmentsService: DepartmentsService,
  ) {}

  // GET /departments
  // GET /departments?activeOnly=true
  // GET /departments?companyId=...
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.read')
  @Get()
  findAll(
    @Query('activeOnly') activeOnly?: string,
    @Query('companyId') companyId?: string,
  ) {
    return this.departmentsService.findAll(
      activeOnly === 'true',
      companyId,
    );
  }

  // GET /departments/:id
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.read')
  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const department = await this.departmentsService.findOne(id);

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    return department;
  }

  // POST /departments
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.create')
  @Post()
  create(
    @Body() dto: CreateDepartmentDto,
  ) {
    return this.departmentsService.create(dto);
  }

  // POST /departments/transfer
  @Post('transfer')
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.update')
  transferUserDepartment(
    @Body() dto: TransferUserDepartmentDto,
    @Request() req,
  ) {
    return this.departmentsService.transferUserDepartment(
      dto,
      req.user.id,
    );
  }

  // PATCH /departments/:id
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.update')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departmentsService.update(id, dto);
  }

  // PATCH /departments/:id/status
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.update')
  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentStatusDto,
  ) {
    return this.departmentsService.updateStatus(
      id,
      dto.isActive,
    );
  }

  // DELETE /departments/:id
  @UseGuards(JwtAuthGuard, PermissionGuard)
  @RequirePermission('user_access.delete')
  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.departmentsService.remove(id);
  }
}
