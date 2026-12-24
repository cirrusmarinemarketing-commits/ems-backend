import { MigrationInterface, QueryRunner } from 'typeorm';

// Cost Control (one per Work Order / Job Code): saved edits that sit on top of
// the live system data (technician reports / work sessions, quotations, job
// parts, requisitions, POs). Phase 1 = schema + location master seed + RBAC.
//
// Money columns are NUMERIC(14,2) (qty NUMERIC(12,3)); the application rounds to
// 2 decimals at every step. Source rows are never modified: items pulled from
// the system carry source_ref_id and are hidden with is_excluded = true, so a
// later Sync does not bring them back.
//
// core.permissions has UNIQUE(module_id, action), so the four permission codes
// use four distinct existing enum values (read/update/approve/create); `code`,
// not `action`, is what the guard checks. No new enum value is added.
export class CostControl1796216000000 implements MigrationInterface {
  name = 'CostControl1796216000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
CREATE TABLE operations.cost_control_locations (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name               text NOT NULL,
    aliases            text[] NOT NULL DEFAULT '{}',
    default_is_far     boolean NOT NULL DEFAULT false,
    default_fuel_cost  numeric(14,2) NOT NULL DEFAULT 0 CHECK (default_fuel_cost >= 0),
    is_active          boolean NOT NULL DEFAULT true,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_cost_control_locations_name ON operations.cost_control_locations (lower(name));
CREATE TRIGGER trg_cost_control_locations_set_updated_at BEFORE UPDATE ON operations.cost_control_locations
    FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

INSERT INTO operations.cost_control_locations (name, aliases, default_is_far, default_fuel_cost) VALUES
  ('Boat Lagoon',            '{}',                       false,    0),
  ('Royal Phuket Marina',    '{}',                       false,    0),
  ('Ratsada',                '{}',                       true,   300),
  ('Ao Yon',                 '{}',                       true,   400),
  ('Nai Harn',               '{}',                       true,   400),
  ('Patong',                 '{}',                       true,   400),
  ('Ao Po Grand Marina',     '{"Ao Po"}',                true,   500),
  ('Chalong',                '{}',                       true,   500),
  ('Laem Sai Pier',          '{}',                       true,   500),
  ('Rattanachai',            '{}',                       true,   500),
  ('Premier Shipyard',       '{"Premiere"}',             true,   600),
  ('Yacht Haven',            '{}',                       true,   600),
  ('Ocean Marina Pattaya',   '{}',                       true,  7000);

CREATE TABLE operations.cost_controls (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    work_order_id    uuid NOT NULL UNIQUE REFERENCES operations.work_orders(id) ON DELETE CASCADE,
    status           text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved')),
    submitted_at     timestamptz,
    submitted_by     uuid,
    approved_at      timestamptz,
    approved_by      uuid,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    created_by       uuid NOT NULL
);
CREATE TRIGGER trg_cost_controls_set_updated_at BEFORE UPDATE ON operations.cost_controls
    FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- Global hourly rate per technician for this Cost Control (user override).
CREATE TABLE operations.cost_control_technicians (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cost_control_id  uuid NOT NULL REFERENCES operations.cost_controls(id) ON DELETE CASCADE,
    technician_id    uuid NOT NULL,
    hourly_rate      numeric(14,2) NOT NULL CHECK (hourly_rate >= 0),
    is_overridden    boolean NOT NULL DEFAULT false,
    UNIQUE (cost_control_id, technician_id)
);

-- One row per technician per work date. source = which system row it came from.
CREATE TABLE operations.cost_control_labor_entries (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cost_control_id  uuid NOT NULL REFERENCES operations.cost_controls(id) ON DELETE CASCADE,
    work_date        date NOT NULL,
    technician_id    uuid NOT NULL,
    hours            numeric(6,2) NOT NULL CHECK (hours >= 0),
    description      text,
    source           text NOT NULL CHECK (source IN ('report','session','manual')),
    source_ref_id    uuid,
    is_excluded      boolean NOT NULL DEFAULT false,
    UNIQUE (cost_control_id, work_date, technician_id)
);

CREATE TABLE operations.cost_control_days (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cost_control_id  uuid NOT NULL REFERENCES operations.cost_controls(id) ON DELETE CASCADE,
    work_date        date NOT NULL,
    vehicle_used     boolean NOT NULL DEFAULT false,
    UNIQUE (cost_control_id, work_date)
);

CREATE TABLE operations.cost_control_vehicles (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cost_control_day_id uuid NOT NULL REFERENCES operations.cost_control_days(id) ON DELETE CASCADE,
    location_id      uuid REFERENCES operations.cost_control_locations(id),
    location_name    text,
    is_far           boolean NOT NULL DEFAULT false,
    fuel_cost        numeric(14,2) NOT NULL DEFAULT 0 CHECK (fuel_cost >= 0),
    sort_order       integer NOT NULL DEFAULT 0
);

CREATE TABLE operations.cost_control_vehicle_technicians (
    vehicle_id       uuid NOT NULL REFERENCES operations.cost_control_vehicles(id) ON DELETE CASCADE,
    technician_id    uuid NOT NULL,
    PRIMARY KEY (vehicle_id, technician_id)
);

-- Parts from the 3 sources. source_ref_id = quotation_lines.id / job_parts.id / purchase_order_lines.id.
CREATE TABLE operations.cost_control_part_items (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cost_control_id  uuid NOT NULL REFERENCES operations.cost_controls(id) ON DELETE CASCADE,
    source           text NOT NULL CHECK (source IN ('quotation','requisition','external')),
    quotation_id     uuid REFERENCES sales.quotations(id),
    source_ref_id    uuid,
    work_date        date,
    item_name        text NOT NULL,
    quantity         numeric(12,3) NOT NULL CHECK (quantity >= 0),
    unit             text,
    unit_cost        numeric(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
    unit_sell_price  numeric(14,2) NOT NULL DEFAULT 0 CHECK (unit_sell_price >= 0),
    is_excluded      boolean NOT NULL DEFAULT false,
    is_user_edited   boolean NOT NULL DEFAULT false,
    is_user_added    boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX uq_cost_control_part_items_source_ref
    ON operations.cost_control_part_items (cost_control_id, source, source_ref_id) WHERE source_ref_id IS NOT NULL;

-- Permissions: one module, four codes.
INSERT INTO core.modules (id, code, name, description, sort_order)
SELECT gen_random_uuid(), 'cost_control', 'Cost Control',
       'Per-Work-Order cost control sheet (labor, travel, parts, VAT) and the location fuel master',
       (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM core.modules)
WHERE NOT EXISTS (SELECT 1 FROM core.modules WHERE code = 'cost_control');

INSERT INTO core.permissions (id, module_id, action, code, description, domain)
SELECT gen_random_uuid(), m.id, a.action::core.permission_action, 'cost_control.' || a.code,
       a.descr || ' — Cost Control', 'office'::core.permission_domain
FROM core.modules m
CROSS JOIN (VALUES ('read','read','View'), ('write','update','Edit / Sync / Submit'),
                   ('approve','approve','Approve / Reopen'), ('settings','create','Fuel master settings'))
     AS a(code, action, descr)
WHERE m.code = 'cost_control'
ON CONFLICT (code) DO NOTHING;

-- read: Owner/Admin/Manager/Accountant; write: Owner/Admin/Manager; approve+settings: Owner/Admin/Manager.
INSERT INTO core.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM core.roles r CROSS JOIN core.permissions p
WHERE p.code IN ('cost_control.read','cost_control.write','cost_control.approve','cost_control.settings')
  AND ((r.name IN ('Owner','Admin','Manager'))
       OR (r.name = 'Accountant' AND p.code = 'cost_control.read'))
ON CONFLICT DO NOTHING;
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DELETE FROM core.role_permissions WHERE permission_id IN (
    SELECT id FROM core.permissions WHERE code LIKE 'cost_control.%');
DELETE FROM core.permissions WHERE code LIKE 'cost_control.%';
DELETE FROM core.modules WHERE code = 'cost_control';
DROP TABLE operations.cost_control_part_items;
DROP TABLE operations.cost_control_vehicle_technicians;
DROP TABLE operations.cost_control_vehicles;
DROP TABLE operations.cost_control_days;
DROP TABLE operations.cost_control_labor_entries;
DROP TABLE operations.cost_control_technicians;
DROP TABLE operations.cost_controls;
DROP TABLE operations.cost_control_locations;
`);
  }
}
