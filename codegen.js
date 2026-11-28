// One-off code generator: reads database/schema.sql (source of truth) and
// generates TypeORM entity + service + controller + module files following
// the exact pattern hand-written in modules/projects. Not part of the runtime
// app — run once via `node codegen.js`, inspect the output, then it can be
// deleted. Every generated resource gets the same two endpoints as Projects:
// GET (list) and GET /:id.

const fs = require('fs');
const path = require('path');

const SCHEMA_SQL = path.join(__dirname, '..', 'database', 'schema.sql');
const MODULES_ROOT = path.join(__dirname, 'apps', 'ems-api', 'src', 'modules');

const sql = fs.readFileSync(SCHEMA_SQL, 'utf8');
const lines = sql.split(/\r?\n/);

function extractTableBody(schemaName, tableName) {
  const startRe = new RegExp(`^CREATE TABLE ${schemaName}\\.${tableName} \\($`);
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (startRe.test(lines[i].trim())) { start = i; break; }
  }
  if (start === -1) throw new Error(`Table not found in schema.sql: ${schemaName}.${tableName}`);
  let end = -1;
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].trim() === ');') { end = i; break; }
  }
  if (end === -1) throw new Error(`Closing ");" not found for ${schemaName}.${tableName}`);
  return mergeMultilineGeneratedColumns(lines.slice(start + 1, end));
}

// Some GENERATED ALWAYS AS (...) STORED column definitions in schema.sql
// span multiple lines (the formula is long enough to wrap). The line-by-line
// column parser below expects one logical column per line, so merge any
// "GENERATED ALWAYS AS (" that isn't closed with ") STORED" on the same line
// back into a single line before parsing.
function mergeMultilineGeneratedColumns(bodyLines) {
  const merged = [];
  let i = 0;
  while (i < bodyLines.length) {
    let line = bodyLines[i];
    if (/GENERATED ALWAYS AS \(/.test(line) && !/\)\s*STORED/.test(line)) {
      let combined = line;
      i++;
      while (i < bodyLines.length && !/\)\s*STORED/.test(bodyLines[i])) {
        combined += ' ' + bodyLines[i].trim();
        i++;
      }
      if (i < bodyLines.length) {
        combined += ' ' + bodyLines[i].trim();
        i++;
      }
      merged.push(combined);
    } else {
      merged.push(line);
      i++;
    }
  }
  return merged;
}

function toCamel(s) {
  return s.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}
function toPascal(s) {
  const c = toCamel(s);
  return c.charAt(0).toUpperCase() + c.slice(1);
}

function mapType(rawToken) {
  const token = rawToken.toLowerCase();
  if (token === 'uuid') return { type: 'uuid' };
  if (token === 'uuid[]') return { type: 'uuid', array: true };
  if (token === 'text') return { type: 'text' };
  if (token === 'text[]') return { type: 'text', array: true };
  if (token === 'boolean') return { type: 'boolean' };
  if (token === 'integer') return { type: 'int' };
  if (token === 'smallint') return { type: 'smallint' };
  if (token === 'date') return { type: 'date' };
  if (token === 'time') return { type: 'time' };
  if (token === 'timestamptz') return { type: 'timestamptz' };
  if (token === 'jsonb') return { type: 'jsonb' };
  let m = token.match(/^numeric\((\d+),(\d+)\)$/);
  if (m) return { type: 'numeric', precision: +m[1], scale: +m[2] };
  m = token.match(/^char\((\d+)\)$/);
  if (m) return { type: 'varchar', length: +m[1] };
  m = token.match(/^varchar(\((\d+)\))?$/);
  if (m) return { type: 'varchar', length: m[2] ? +m[2] : undefined };
  // schema-qualified or bare enum types (e.g. crm.client_status, priority_level)
  // are mapped to varchar client-side; Postgres enforces the real constraint.
  return { type: 'varchar' };
}

function tsTypeFor(mapped) {
  switch (mapped.type) {
    case 'boolean': return 'boolean';
    case 'int':
    case 'smallint': return 'number';
    case 'jsonb': return 'unknown';
    case 'timestamptz': return 'Date';
    default: return mapped.array ? 'string[]' : 'string';
  }
}

function parseColumns(bodyLines) {
  const cols = [];
  for (let raw of bodyLines) {
    let line = raw.trim();
    if (!line || line.startsWith('--')) continue;
    // table-level CONSTRAINT (CHECK/UNIQUE/...) lines are not columns
    if (/^CONSTRAINT\s/i.test(line)) continue;
    // strip trailing inline comment
    const commentIdx = line.indexOf('--');
    if (commentIdx !== -1) line = line.slice(0, commentIdx).trim();
    // strip trailing comma
    if (line.endsWith(',')) line = line.slice(0, -1).trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    let colName = parts[0].replace(/^"|"$/g, '');
    const rest = parts.slice(1);
    const typeToken = rest[0];
    const notNull = /NOT NULL/.test(line);
    cols.push({ name: colName, typeToken, notNull, fullLine: line });
  }
  return cols;
}

function buildColumnDecorator(col) {
  const mapped = mapType(col.typeToken);
  const opts = [`name: '${col.name}'`, `type: '${mapped.type}'`];
  if (mapped.precision !== undefined) opts.push(`precision: ${mapped.precision}`, `scale: ${mapped.scale}`);
  if (mapped.length !== undefined) opts.push(`length: ${mapped.length}`);
  if (mapped.array) opts.push('array: true');
  if (!col.notNull) opts.push('nullable: true');
  const tsType = tsTypeFor(mapped);
  const propName = toCamel(col.name);
  const optional = !col.notNull ? ' | null' : '';
  return `  @Column({ ${opts.join(', ')} })\n  ${propName}: ${tsType}${optional};`;
}

function generateEntity({ schemaName, tableName, className, isChild }) {
  const body = extractTableBody(schemaName, tableName);
  const cols = parseColumns(body);
  const middle = cols.filter(c => !['id', 'created_at', 'updated_at', 'created_by'].includes(c.name));
  const hasCreatedBy = cols.some(c => c.name === 'created_by');
  // Append-only log tables (core.audit_logs, core.activity_log) genuinely
  // have no updated_at column -- rows are never mutated after insert. Don't
  // assume every table has one.
  const hasUpdatedAt = cols.some(c => c.name === 'updated_at');

  const decorators = middle.map(buildColumnDecorator).join('\n\n');

  let footer = `
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;`;

  if (hasUpdatedAt) {
    footer += `

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;`;
  }

  if (hasCreatedBy) {
    footer += `

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;`;
  }

  const typeormImports = ['Column', 'CreateDateColumn', 'Entity', 'PrimaryGeneratedColumn'];
  if (hasUpdatedAt) typeormImports.push('UpdateDateColumn');

  return `import { ${typeormImports.join(', ')} } from 'typeorm';

// Maps to ${schemaName}.${tableName} in database/schema.sql.${isChild ? ' Child table with an independent lifecycle (no created_by column).' : ''}${!hasUpdatedAt ? ' Append-only: no updated_at column (rows are never mutated after insert).' : ''}
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: '${tableName}', schema: '${schemaName}' })
export class ${className} {
  @PrimaryGeneratedColumn('uuid')
  id: string;

${decorators}
${footer}
}
`;
}

function generateService(className, varName, fileBase) {
  return `import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ${className} } from './entities/${toKebabFromClass(className)}.entity';

@Injectable()
export class ${className}Service {
  constructor(
    @InjectRepository(${className})
    private readonly ${varName}Repository: Repository<${className}>,
  ) {}

  findAll(): Promise<${className}[]> {
    return this.${varName}Repository.find({ order: { createdAt: 'DESC' } });
  }

  findOne(id: string): Promise<${className} | null> {
    return this.${varName}Repository.findOne({ where: { id } });
  }
}
`;
}

// Constrains :id to an actual UUID shape so it can never greedily swallow a
// sibling static route (e.g. GET /fleet/logs being parsed as GET /fleet/:id
// with id="logs") regardless of module/controller registration order.
const UUID_PARAM = ":id([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})";

function generateController(className, routePath, fileBase) {
  return `import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ${className}Service } from './${fileBase}.service';

@Controller('${routePath}')
export class ${className}Controller {
  constructor(private readonly service: ${className}Service) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get('${UUID_PARAM}')
  async findOne(@Param('id') id: string) {
    const record = await this.service.findOne(id);
    if (!record) throw new NotFoundException(\`${className} \${id} not found\`);
    return record;
  }
}
`;
}

function generateModule(className, fileBase) {
  const kebab = toKebabFromClass(className);
  return `import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ${className} } from './entities/${kebab}.entity';
import { ${className}Controller } from './${fileBase}.controller';
import { ${className}Service } from './${fileBase}.service';

@Module({
  imports: [TypeOrmModule.forFeature([${className}])],
  controllers: [${className}Controller],
  providers: [${className}Service],
  exports: [${className}Service],
})
export class ${className}Module {}
`;
}

function toKebabFromClass(className) {
  return className.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

function kebabToCamel(s) {
  return s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
}

// ---------------------------------------------------------------------------
// Manifest: every real, single-table resource to generate.
// dir: folder under apps/ems-api/src/modules
// fileBase: file name prefix (matches the scaffolded placeholder file names)
// route: REST path segment
// ---------------------------------------------------------------------------
const RESOURCES = [
  { dir: 'overview/activity-feed', fileBase: 'activity-feed', route: 'overview/activity-feed', schemaName: 'core', tableName: 'activity_log', className: 'ActivityLogEntry' },
  { dir: 'overview/notifications', fileBase: 'notifications', route: 'overview/notifications', schemaName: 'core', tableName: 'notifications', className: 'Notification' },
  // [§22 review addendum] v1's overview/reminders was removed on the theory
  // that reminders folded into core.notifications -- DATABASE_V2.md §22
  // reversed that: notifications can't represent recurrence/snooze, so a
  // real, trimmed-down core.reminders table was reinstated instead.
  { dir: 'overview/reminders', fileBase: 'reminders', route: 'overview/reminders', schemaName: 'core', tableName: 'reminders', className: 'Reminder' },

  { dir: 'team-members', fileBase: 'team-members', route: 'team-members', schemaName: 'hr', tableName: 'team_members', className: 'TeamMember' },

  { dir: 'projects/tasks', fileBase: 'tasks', route: 'projects/tasks', schemaName: 'projects', tableName: 'tasks', className: 'Task', isChild: true },

  { dir: 'work-orders', fileBase: 'work-orders', route: 'work-orders', schemaName: 'operations', tableName: 'work_orders', className: 'WorkOrder', hasChildren: true },
  { dir: 'work-orders/scheduling', fileBase: 'scheduling', route: 'work-orders/scheduling', schemaName: 'operations', tableName: 'scheduled_jobs', className: 'ScheduledJob' },

  { dir: 'technician-reports', fileBase: 'technician-reports', route: 'technician-reports', schemaName: 'operations', tableName: 'technician_reports', className: 'TechnicianReport', hasChildren: true },

  // [Inventory addendum] work-orders/parts (work_order_parts) and
  // technician-reports/parts (technician_report_parts) are REMOVED -- both
  // tables were dropped in favor of operations.job_parts, the single source
  // of truth for service parts on both work orders and technician reports
  // (see INVENTORY_PARTS_PROPOSAL.md). job-parts is a flat top-level
  // resource (not nested under either parent) since one line can belong to
  // either or both; permission scope still lives under work_orders/
  // technician_reports per DATABASE_V2.md §7 (route != permission module).
  //
  // job-parts and inventory/items, inventory/stock-movements are NOT listed
  // here anymore -- all three now have a real, hand-written write layer
  // (POST/PATCH/DELETE + action endpoints, DTOs, DB-error translation --
  // DATABASE_V2.md §20) on top of the originally-generated entity/service/
  // controller files. Re-running this generator for any of them would
  // silently overwrite that by-hand code back to the GET-only stub (this
  // happened once, during the §22 schema pass -- restored from the
  // conversation history, not from source control, since there is none).
  // If any of these three tables ever needs a schema-driven column refresh
  // again, hand-edit the entity file directly; do not add the resource back
  // to this list.

  { dir: 'time-tracking', fileBase: 'time-tracking', route: 'time-tracking', schemaName: 'projects', tableName: 'time_entries', className: 'TimeEntry' },

  { dir: 'attendance', fileBase: 'attendance', route: 'attendance', schemaName: 'hr', tableName: 'attendance_records', className: 'AttendanceRecord', hasChildren: true },
  { dir: 'attendance/clock', fileBase: 'clock', route: 'attendance/clock', schemaName: 'hr', tableName: 'clock_attendance', className: 'ClockAttendance' },

  { dir: 'leave', fileBase: 'leave', route: 'leave', schemaName: 'hr', tableName: 'leave_requests', className: 'LeaveRequest', hasChildren: true },
  { dir: 'leave/balances', fileBase: 'balances', route: 'leave/balances', schemaName: 'hr', tableName: 'leave_balances', className: 'LeaveBalance' },
  { dir: 'leave/ledger', fileBase: 'ledger', route: 'leave/ledger', schemaName: 'hr', tableName: 'leave_balance_adjustments', className: 'LeaveBalanceAdjustment' },

  { dir: 'payroll', fileBase: 'payroll', route: 'payroll', schemaName: 'hr', tableName: 'payroll_records', className: 'PayrollRecord' },
  { dir: 'expense-claims', fileBase: 'expense-claims', route: 'expense-claims', schemaName: 'hr', tableName: 'expense_claims', className: 'ExpenseClaim' },

  { dir: 'finance/accounts', fileBase: 'accounts', route: 'finance/accounts', schemaName: 'accounting', tableName: 'accounts', className: 'Account' },
  { dir: 'finance/journal-entries', fileBase: 'journal-entries', route: 'finance/journal-entries', schemaName: 'accounting', tableName: 'journal_entries', className: 'JournalEntry' },
  { dir: 'finance/budgets', fileBase: 'budgets', route: 'finance/budgets', schemaName: 'accounting', tableName: 'budgets', className: 'Budget' },
  { dir: 'finance/petty-cash', fileBase: 'petty-cash', route: 'finance/petty-cash', schemaName: 'accounting', tableName: 'petty_cash', className: 'PettyCashEntry' },

  { dir: 'documents/contracts', fileBase: 'contracts', route: 'documents/contracts', schemaName: 'operations', tableName: 'contracts', className: 'Contract' },
  { dir: 'documents/shared-documents', fileBase: 'shared-documents', route: 'documents/shared-documents', schemaName: 'documents', tableName: 'shared_documents', className: 'SharedDocument' },
  { dir: 'documents/templates', fileBase: 'templates', route: 'documents/templates', schemaName: 'documents', tableName: 'doc_templates', className: 'DocTemplate' },

  { dir: 'assets', fileBase: 'assets', route: 'assets', schemaName: 'assets', tableName: 'assets', className: 'Asset', hasChildren: true },
  { dir: 'assets/tools', fileBase: 'tools', route: 'assets/tools', schemaName: 'assets', tableName: 'tools', className: 'Tool', hasChildren: true },
  { dir: 'assets/tools/checkouts', fileBase: 'checkouts', route: 'assets/tools/checkouts', schemaName: 'assets', tableName: 'tool_checkouts', className: 'ToolCheckout', isChild: true },
  { dir: 'assets/tools/maintenance', fileBase: 'maintenance', route: 'assets/tools/maintenance', schemaName: 'assets', tableName: 'tool_maintenance', className: 'ToolMaintenance', isChild: true },

  { dir: 'fleet', fileBase: 'fleet', route: 'fleet', schemaName: 'fleet', tableName: 'vehicles', className: 'Vehicle', hasChildren: true },
  { dir: 'fleet/logs', fileBase: 'logs', route: 'fleet/logs', schemaName: 'fleet', tableName: 'vehicle_logs', className: 'VehicleLog', isChild: true },

  { dir: 'maintenance', fileBase: 'maintenance', route: 'maintenance', schemaName: 'operations', tableName: 'maintenance_schedules', className: 'MaintenanceSchedule' },

  { dir: 'safety', fileBase: 'safety', route: 'safety', schemaName: 'operations', tableName: 'safety_incidents', className: 'SafetyIncident', hasChildren: true },
  { dir: 'safety/quality-control', fileBase: 'quality-control', route: 'safety/quality-control', schemaName: 'operations', tableName: 'qc_inspections', className: 'QcInspection' },

  { dir: 'training', fileBase: 'training', route: 'training', schemaName: 'hr', tableName: 'training_records', className: 'TrainingRecord', hasChildren: true },
  { dir: 'training/certifications', fileBase: 'certifications', route: 'training/certifications', schemaName: 'hr', tableName: 'certifications', className: 'Certification' },

  { dir: 'kpi', fileBase: 'kpi', route: 'kpi', schemaName: 'performance', tableName: 'kpi_goals', className: 'KpiGoal' },

  { dir: 'settings/organization', fileBase: 'organization', route: 'settings/organization', schemaName: 'core', tableName: 'organization', className: 'Organization' },
  { dir: 'settings/notification-preferences', fileBase: 'notification-preferences', route: 'settings/notification-preferences', schemaName: 'core', tableName: 'notification_preferences', className: 'NotificationPreference' },
  { dir: 'settings/workflow-rules', fileBase: 'workflow-rules', route: 'settings/workflow-rules', schemaName: 'automation', tableName: 'workflow_rules', className: 'WorkflowRule' },
  { dir: 'settings/audit-logs', fileBase: 'audit-logs', route: 'settings/audit-logs', schemaName: 'core', tableName: 'audit_logs', className: 'AuditLog' },
  { dir: 'settings/roles', fileBase: 'roles', route: 'settings/roles', schemaName: 'core', tableName: 'roles', className: 'Role' },
  { dir: 'settings/permissions', fileBase: 'permissions', route: 'settings/permissions', schemaName: 'core', tableName: 'permissions', className: 'Permission' },
  // className is SystemModule, not Module -- "Module" would collide with
  // NestJS's own @Module decorator import in the generated module.ts file.
  { dir: 'settings/modules', fileBase: 'modules', route: 'settings/modules', schemaName: 'core', tableName: 'modules', className: 'SystemModule' },

  { dir: 'user-access/invites', fileBase: 'invites', route: 'user-access/invites', schemaName: 'core', tableName: 'user_invites', className: 'UserInvite' },

  // core.role_permissions, core.user_roles, operations.scheduled_job_assignees
  // are intentionally NOT generated here: all three have composite primary
  // keys (no `id` column) rather than the single-uuid-PK shape this codegen
  // assumes, and none has independent lifecycle value as a standalone REST
  // resource (same policy as v1's true child tables, e.g. journal_entry_lines
  // — no codegen entry at all, not even entity-only).
];

for (const r of RESOURCES) {
  const dir = path.join(MODULES_ROOT, r.dir);
  const entitiesDir = path.join(dir, 'entities');
  fs.mkdirSync(entitiesDir, { recursive: true });

  const kebab = toKebabFromClass(r.className);
  const entityCode = generateEntity({ schemaName: r.schemaName, tableName: r.tableName, className: r.className, isChild: r.isChild });
  fs.writeFileSync(path.join(entitiesDir, `${kebab}.entity.ts`), entityCode);
  fs.writeFileSync(path.join(dir, `${r.fileBase}.service.ts`), generateService(r.className, kebabToCamel(kebab), r.fileBase));
  fs.writeFileSync(path.join(dir, `${r.fileBase}.controller.ts`), generateController(r.className, r.route, r.fileBase));
  const moduleFile = path.join(dir, `${r.fileBase}.module.ts`);
  if (r.hasChildren && fs.existsSync(moduleFile)) {
    console.log(`  (skipped module.ts for ${r.dir} - hand-maintained, imports child modules)`);
  } else {
    fs.writeFileSync(moduleFile, generateModule(r.className, r.fileBase));
  }

  console.log(`generated: ${r.dir} -> ${r.schemaName}.${r.tableName} (${r.className})`);
}

console.log(`\nDone. ${RESOURCES.length} resources generated.`);
