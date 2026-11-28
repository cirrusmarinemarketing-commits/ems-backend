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
exports.ProjectsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const project_entity_1 = require("./entities/project.entity");
const db_error_util_1 = require("../../common/db-error.util");
let ProjectsService = class ProjectsService {
    constructor(projectsRepository, dataSource) {
        this.projectsRepository = projectsRepository;
        this.dataSource = dataSource;
    }
    // [Selection lists -- item 5] `excludeCompleted` is opt-in (default
    // false), so the plain `GET /projects` every existing caller already
    // uses (the Projects list/management page, other pickers) keeps seeing
    // every Project unchanged -- only callers that explicitly want "only
    // records that are NOT completed" (e.g. the Technician Report form's
    // Project select) pass it.
    //
    // [Phase 1 quotations parity] `clientName` added -- purely additive, no
    // existing field renamed/removed/retyped. The reference app's own
    // projects picker (`quotations/backend`, GET /quotations/projects)
    // needs `{id,name,clientId,clientName}`; since this route is otherwise
    // already a superset of that shape with the same field names
    // (`id`/`name`/`clientId` all match), adding the one missing field here
    // was the smaller change versus a dedicated picker route. Looked up in
    // one extra query (not N+1) and merged onto the entity results by
    // clientId, so the main `find()` path and its ordering/filtering are
    // completely unchanged.
    async findAll(excludeCompleted = false) {
        const projects = await this.projectsRepository.find({
            where: excludeCompleted ? { status: (0, typeorm_2.Not)('completed') } : {},
            order: { createdAt: 'DESC' },
        });
        const clientIds = [...new Set(projects.map((p) => p.clientId).filter((id) => id != null))];
        const clientNameById = new Map();
        if (clientIds.length) {
            const rows = await this.dataSource.query(`SELECT id, name FROM crm.clients WHERE id = ANY($1::uuid[])`, [clientIds]);
            for (const row of rows)
                clientNameById.set(row.id, row.name);
        }
        return projects.map((p) => ({ ...p, clientName: p.clientId ? (clientNameById.get(p.clientId) ?? null) : null }));
    }
    findOne(id) {
        return this.projectsRepository.findOne({ where: { id } });
    }
    // claude_prompt.txt ("Backend phase 2 of the ship-repair project
    // system"), Part 2, item 1: "GET (list the vessel's projects)." New,
    // additive method -- findAll() above is intentionally untouched. Same
    // clientName enrichment as findAll(), for consistency with its sibling.
    async findAllByVesselId(vesselId) {
        const projects = await this.projectsRepository.find({
            where: { vesselId },
            order: { createdAt: 'DESC' },
        });
        const clientIds = [...new Set(projects.map((p) => p.clientId).filter((id) => id != null))];
        const clientNameById = new Map();
        if (clientIds.length) {
            const rows = await this.dataSource.query(`SELECT id, name FROM crm.clients WHERE id = ANY($1::uuid[])`, [clientIds]);
            for (const row of rows)
                clientNameById.set(row.id, row.name);
        }
        return projects.map((p) => ({ ...p, clientName: p.clientId ? (clientNameById.get(p.clientId) ?? null) : null }));
    }
    async create(dto) {
        try {
            const entity = this.projectsRepository.create({
                ...dto,
                budget: dto.budget?.toString(),
            });
            return await this.projectsRepository.save(entity);
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
    async update(id, dto) {
        try {
            await this.projectsRepository.update({ id }, {
                ...dto,
                budget: dto.budget?.toString(),
            });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
        return this.findOne(id);
    }
    // operations.work_orders.project_id, operations.scheduled_jobs.project_id,
    // sales.invoices.project_id, etc. are all ON DELETE SET NULL -- deleting a
    // project never orphans those rows, it just clears the reference.
    // projects.tasks.project_id is ON DELETE CASCADE -- its tasks go with it.
    async remove(id) {
        try {
            await this.projectsRepository.delete({ id });
        }
        catch (err) {
            (0, db_error_util_1.rethrowDbError)(err);
        }
    }
};
exports.ProjectsService = ProjectsService;
exports.ProjectsService = ProjectsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(project_entity_1.Project)),
    __param(1, (0, typeorm_1.InjectDataSource)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.DataSource])
], ProjectsService);
