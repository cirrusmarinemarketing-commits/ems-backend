
import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, Not, DataSource } from 'typeorm';

import { Department } from './entities/department.entity';
import { User } from '../user-access/entities/user.entity';

import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { TransferUserDepartmentDto } from './dto/transfer-user-department.dto';

export type DepartmentWithCounts = Department & {
  userCount: number;
  employeeCount: number;
};

@Injectable()
export class DepartmentsService {
  constructor(
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  private buildDepartmentQuery() {
    return this.departmentRepository
      .createQueryBuilder('department')
      .addSelect(
        (subQuery) =>
          subQuery
            .select('COUNT(*)::int')
            .from(User, 'user')
            .where('user.departmentId = department.id'),
        'userCount',
      )
      .addSelect(
        (subQuery) =>
          subQuery
            .select('COUNT(*)::int')
            .from('core.employees', 'employee')
            .innerJoin(
              User,
              'employeeUser',
              'employeeUser.id = employee.user_id',
            )
            .where('employeeUser.departmentId = department.id'),
        'employeeCount',
      );
  }

  private async mapDepartmentCounts(
    entities: Department[],
    raw: Record<string, number>[],
  ): Promise<DepartmentWithCounts[]> {
    return entities.map((department, index) => ({
      ...department,
      userCount: Number(raw[index]?.userCount ?? 0),
      employeeCount: Number(raw[index]?.employeeCount ?? 0),
    }));
  }

  async findAll(
    activeOnly = false,
    // [Companies -> core migration, claude_prompt.txt] "GET /departments
    // accepts an optional companyId filter."
    companyId?: string,
  ): Promise<DepartmentWithCounts[]> {
    const query = this.buildDepartmentQuery()
      .orderBy('department.name', 'ASC');

    if (activeOnly) {
      query.andWhere('department.isActive = :isActive', {
        isActive: true,
      });
    }

    if (companyId) {
      query.andWhere('department.companyId = :companyId', { companyId });
    }

    const { entities, raw } = await query.getRawAndEntities();

    return this.mapDepartmentCounts(entities, raw);
  }

  async findOne(
    id: string,
  ): Promise<DepartmentWithCounts | null> {
    const { entities, raw } = await this.buildDepartmentQuery()
      .where('department.id = :id', { id })
      .getRawAndEntities();

    if (!entities.length) {
      return null;
    }

    const results = await this.mapDepartmentCounts(entities, raw);

    return results[0];
  }

  async create(dto: CreateDepartmentDto): Promise<Department> {
    const code = dto.code.trim();
    const name = dto.name.trim();

    const existingCode = await this.departmentRepository.findOne({
      where: { code },
    });

    if (existingCode) {
      throw new ConflictException('Department code already exists');
    }

    const existingName = await this.departmentRepository.findOne({
      where: { name },
    });

    if (existingName) {
      throw new ConflictException('Department name already exists');
    }

    const department = this.departmentRepository.create({
      companyId: dto.companyId,
      code,
      name,
      description: dto.description?.trim() || null,
      isActive: dto.isActive ?? true,
    });

    return this.departmentRepository.save(department);
  }

  async updateStatus(
    id: string,
    isActive: boolean,
  ): Promise<Department> {
    const department = await this.findOne(id);

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    department.isActive = isActive;

    return this.departmentRepository.save(department);
  }

  async update(
    id: string,
    dto: UpdateDepartmentDto,
  ): Promise<Department> {
    const department = await this.departmentRepository.findOne({
      where: { id },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    const code = dto.code?.trim();
    const name = dto.name?.trim();

    if (code && code !== department.code) {
      const existingCode = await this.departmentRepository.findOne({
        where: { code, id: Not(id) },
      });

      if (existingCode) {
        throw new ConflictException('Department code already exists');
      }

      department.code = code;
    }

    if (name && name !== department.name) {
      const existingName = await this.departmentRepository.findOne({
        where: { name, id: Not(id) },
      });

      if (existingName) {
        throw new ConflictException('Department name already exists');
      }

      department.name = name;
    }

    if (dto.description !== undefined) {
      department.description = dto.description?.trim() || null;
    }

    if (dto.isActive !== undefined) {
      department.isActive = dto.isActive;
    }

    if (dto.companyId !== undefined) {
      department.companyId = dto.companyId;
    }

    return this.departmentRepository.save(department);
  }

  async remove(id: string): Promise<{ message: string }> {
    const department = await this.departmentRepository.findOne({
      where: { id },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    const userCount = await this.userRepository.count({
      where: { departmentId: id },
    });

    if (userCount > 0) {
      throw new ConflictException(
        `Cannot delete department. ${userCount} user(s) are assigned to this department.`,
      );
    }

    await this.departmentRepository.remove(department);

    return {
      message: 'Department deleted successfully',
    };
  }

  async transferUserDepartment(
    dto: TransferUserDepartmentDto,
    assignedBy: string,
  ): Promise<{ message: string }> {
    // [Company/department/role rules, claude_prompt.txt] Rule 3: "reject
    // a transfer with an empty role list." core.transfer_user_department
    // itself does not enforce a minimum, per the task's own stated fact.
    if (!dto.newRoleIds || dto.newRoleIds.length === 0) {
      throw new BadRequestException(
        'A transfer must assign at least one role',
      );
    }

    await this.dataSource.query(
      `
      SELECT core.transfer_user_department(
        $1::uuid,
        $2::uuid,
        $3::uuid[],
        $4::uuid,
        $5::text
      )
      `,
      [
        dto.userId,
        dto.newDepartmentId,
        dto.newRoleIds ?? [],
        assignedBy,
        dto.note ?? null,
      ],
    );

    return {
      message: 'User department transferred successfully',
    };
  }
}
