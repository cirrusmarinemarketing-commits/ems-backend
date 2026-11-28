"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DepartmentsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const department_entity_1 = require("./entities/department.entity");
const user_entity_1 = require("../user-access/entities/user.entity");
let DepartmentsService = class DepartmentsService {
    constructor(departmentRepository, userRepository, dataSource) {
        this.departmentRepository = departmentRepository;
        this.userRepository = userRepository;
        this.dataSource = dataSource;
    }
    buildDepartmentQuery() {
        return this.departmentRepository
            .createQueryBuilder('department')
            .addSelect((subQuery) => subQuery
            .select('COUNT(*)::int')
            .from(user_entity_1.User, 'user')
            .where('user.departmentId = department.id'), 'userCount')
            .addSelect((subQuery) => subQuery
            .select('COUNT(*)::int')
            .from('core.employees', 'employee')
            .innerJoin(user_entity_1.User, 'employeeUser', 'employeeUser.id = employee.user_id')
            .where('employeeUser.departmentId = department.id'), 'employeeCount');
    }
    async mapDepartmentCounts(entities, raw) {
        return entities.map((department, index) => ({
            ...department,
            userCount: Number(raw[index]?.userCount ?? 0),
            employeeCount: Number(raw[index]?.employeeCount ?? 0),
        }));
    }
    async findAll(activeOnly = false, 
    // [Companies -> core migration, claude_prompt.txt] "GET /departments
    // accepts an optional companyId filter."
    companyId) {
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
    async findOne(id) {
        const { entities, raw } = await this.buildDepartmentQuery()
            .where('department.id = :id', { id })
            .getRawAndEntities();
        if (!entities.length) {
            return null;
        }
        const results = await this.mapDepartmentCounts(entities, raw);
        return results[0];
    }
    async create(dto) {
        const code = dto.code.trim();
        const name = dto.name.trim();
        const existingCode = await this.departmentRepository.findOne({
            where: { code },
        });
        if (existingCode) {
            throw new common_1.ConflictException('Department code already exists');
        }
        const existingName = await this.departmentRepository.findOne({
            where: { name },
        });
        if (existingName) {
            throw new common_1.ConflictException('Department name already exists');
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
    async updateStatus(id, isActive) {
        const department = await this.findOne(id);
        if (!department) {
            throw new common_1.NotFoundException('Department not found');
        }
        department.isActive = isActive;
        return this.departmentRepository.save(department);
    }
    async update(id, dto) {
        const department = await this.departmentRepository.findOne({
            where: { id },
        });
        if (!department) {
            throw new common_1.NotFoundException('Department not found');
        }
        const code = dto.code?.trim();
        const name = dto.name?.trim();
        if (code && code !== department.code) {
            const existingCode = await this.departmentRepository.findOne({
                where: { code, id: (0, typeorm_2.Not)(id) },
            });
            if (existingCode) {
                throw new common_1.ConflictException('Department code already exists');
            }
            department.code = code;
        }
        if (name && name !== department.name) {
            const existingName = await this.departmentRepository.findOne({
                where: { name, id: (0, typeorm_2.Not)(id) },
            });
            if (existingName) {
                throw new common_1.ConflictException('Department name already exists');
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
    async remove(id) {
        const department = await this.departmentRepository.findOne({
            where: { id },
        });
        if (!department) {
            throw new common_1.NotFoundException('Department not found');
        }
        const userCount = await this.userRepository.count({
            where: { departmentId: id },
        });
        if (userCount > 0) {
            throw new common_1.ConflictException(`Cannot delete department. ${userCount} user(s) are assigned to this department.`);
        }
        await this.departmentRepository.remove(department);
        return {
            message: 'Department deleted successfully',
        };
    }
    async transferUserDepartment(dto, assignedBy) {
        await this.dataSource.query(`
      SELECT core.transfer_user_department(
        $1::uuid,
        $2::uuid,
        $3::uuid[],
        $4::uuid,
        $5::text
      )
      `, [
            dto.userId,
            dto.newDepartmentId,
            dto.newRoleIds ?? [],
            assignedBy,
            dto.note ?? null,
        ]);
        return {
            message: 'User department transferred successfully',
        };
    }
};
exports.DepartmentsService = DepartmentsService;
exports.DepartmentsService = DepartmentsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(department_entity_1.Department)),
    __param(1, (0, typeorm_1.InjectRepository)(user_entity_1.User)),
    __param(2, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.DataSource])
], DepartmentsService);
