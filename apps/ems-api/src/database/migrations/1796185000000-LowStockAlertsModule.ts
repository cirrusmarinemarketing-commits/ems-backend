import { MigrationInterface, QueryRunner } from 'typeorm';

// claude_prompt.txt ("v235 -- Low-Stock Email Alerts Implementation"),
// following the v235 Read-Only Backend Infrastructure Audit's own
// findings (PROGRESS_LOG v235 audit report): four new, standalone
// `inventory` schema tables plus this feature's own permission module --
// does not touch inventory.items, inventory.part_balances_available, or
// any other existing table/view (this task's own "do not modify existing
// low-stock business rules").
//
// --- Permission: 'inventory.alerts.manage' -----------------------------
// The task's own §2 "Permission" section specifies this EXACT code
// literally, three segments (module.resource.action), not this
// codebase's usual two-segment module.action convention (e.g.
// inventory.read, stock_adjustments.approve) -- followed literally as
// instructed, not "corrected" to fit the usual shape.
//
// core.permissions.action is a NOT NULL enum (core.permission_action:
// create/read/update/delete/approve/export/revise) with NO 'manage'
// value, and PermissionsService.assertPermission() / PermissionGuard
// both authorize purely by matching the free-text `code` column (not
// `action`) -- confirmed by reading permissions.service.ts directly
// before writing this. The `action` enum value is therefore DB-schema
// bookkeeping only, with zero runtime authorization effect; 'update' is
// used here as the closest existing semantic fit for "manage" (the same
// reasoning inventory.update already uses for full administrative item
// management), rather than altering the shared enum type for one new
// permission -- `ALTER TYPE ... ADD VALUE` is also unsafe to combine with
// using that same value later in the same migration transaction, which
// this migration would need to do.
//
// A NEW module ('low_stock_alerts', not a reuse of the existing
// 'inventory' module) is required regardless of which action value is
// chosen: core.permissions has a UNIQUE (module_id, action) index, and
// the 'inventory' module already holds both 'read' (inventory.read) and
// 'update' (inventory.update) rows -- a second 'update' row under that
// same module_id is impossible. Exact precedent:
// 1788513000000-DeviceScansFingerprintModule.ts's own comment states this
// same reasoning for its own new 'device_scans' module.
//
// domain = 'shared': this permission must work for whichever role(s) are
// later granted it regardless of office/field access_scope -- the exact
// bug 1796182000000-StockAdjustmentsPermissionModule.ts's own comment
// documents finding and fixing for a 'field'-domain permission that office-
// only accounts needed too. Alerts management is not inherently
// field-vs-office-specific.
//
// Per this task's own explicit instruction ("Do not automatically assign
// this permission to any role... Do not hardcode role-based access"),
// this migration inserts the module and the permission row ONLY -- no
// core.role_permissions rows at all. A human must grant this permission
// to whichever role(s) they choose, through the existing role-management
// UI/flow, after this migration runs.
export class LowStockAlertsModule1796185000000 implements MigrationInterface {
  name = 'LowStockAlertsModule1796185000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      -- --- A. low_stock_alert_recipients -------------------------------
      -- Case-insensitive duplicate prevention via a UNIQUE index on
      -- lower(email), not a plain UNIQUE(email) -- "Prevent duplicate
      -- addresses case-insensitively" is this task's own explicit wording.
      CREATE TABLE inventory.low_stock_alert_recipients (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email       text NOT NULL,
        is_active   boolean NOT NULL DEFAULT true,
        created_at  timestamptz NOT NULL DEFAULT now(),
        updated_at  timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_low_stock_alert_recipients_email_format
          CHECK (email ~ '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$')
      );
      CREATE UNIQUE INDEX idx_low_stock_alert_recipients_email_ci
        ON inventory.low_stock_alert_recipients (lower(email));
      CREATE INDEX idx_low_stock_alert_recipients_active
        ON inventory.low_stock_alert_recipients (is_active);
      CREATE TRIGGER trg_low_stock_alert_recipients_set_updated_at
        BEFORE UPDATE ON inventory.low_stock_alert_recipients
        FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

      -- --- B. low_stock_alert_settings ----------------------------------
      -- Singleton by convention, not by a hard schema constraint
      -- (matching this codebase's own light-touch style elsewhere --
      -- there is deliberately no POST endpoint for this table, only
      -- PATCH against the one row this migration seeds, so nothing in the
      -- application ever creates a second row). The one row is seeded
      -- with a fixed, well-known id so the application never needs a
      -- lookup query to find "the" settings row -- same established
      -- pattern as this codebase's own SYSTEM_ACTOR_ID constant
      -- (auto-close-sessions.task.ts).
      CREATE TABLE inventory.low_stock_alert_settings (
        id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        is_enabled      boolean NOT NULL DEFAULT false,
        interval_value  integer NOT NULL DEFAULT 1,
        interval_unit   text NOT NULL DEFAULT 'day',
        timezone        text NOT NULL DEFAULT 'Asia/Bangkok',
        last_run_at     timestamptz,
        next_run_at     timestamptz,
        updated_at      timestamptz NOT NULL DEFAULT now(),
        updated_by      uuid REFERENCES core.users(id) ON DELETE SET NULL,
        CONSTRAINT chk_low_stock_alert_settings_interval_value_positive
          CHECK (interval_value > 0),
        CONSTRAINT chk_low_stock_alert_settings_interval_unit
          CHECK (interval_unit IN ('minute', 'hour', 'day'))
      );
      CREATE TRIGGER trg_low_stock_alert_settings_set_updated_at
        BEFORE UPDATE ON inventory.low_stock_alert_settings
        FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

      -- Disabled by default (is_enabled = false) -- this task's own §13
      -- acceptance criteria require the feature to be fully functional,
      -- not that it must already be emailing anyone the moment this
      -- migration runs; a human enables it explicitly via PATCH /settings
      -- once recipients are configured, same spirit as "do not
      -- automatically assign this permission to any role" immediately
      -- above -- nothing in this feature activates itself.
      INSERT INTO inventory.low_stock_alert_settings
        (id, is_enabled, interval_value, interval_unit, timezone)
      VALUES
        ('00000000-0000-0000-0000-0000a2350001', false, 1, 'day', 'Asia/Bangkok');

      -- --- C. low_stock_alert_states --------------------------------------
      -- One row per item, tracking its current episode -- "Use an
      -- appropriate foreign key to inventory.items." ON DELETE CASCADE:
      -- if an item is ever hard-deleted (items.service.ts's own remove()),
      -- its alert-state history is meaningless without the item it
      -- describes, same reasoning stock_reservations/other per-item
      -- tracking tables in this schema already follow.
      CREATE TABLE inventory.low_stock_alert_states (
        item_id             uuid PRIMARY KEY REFERENCES inventory.items(id) ON DELETE CASCADE,
        is_low_stock        boolean NOT NULL DEFAULT false,
        episode_id          uuid,
        episode_started_at  timestamptz,
        recovered_at        timestamptz,
        updated_at          timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_low_stock_alert_states_is_low_stock
        ON inventory.low_stock_alert_states (is_low_stock);
      CREATE TRIGGER trg_low_stock_alert_states_set_updated_at
        BEFORE UPDATE ON inventory.low_stock_alert_states
        FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

      -- --- D. low_stock_alert_logs -----------------------------------------
      -- Append-only delivery-attempt history (own uuid PK, never updated
      -- in place) -- "Record every email delivery attempt." item_id/
      -- episode_id reference the specific item+episode this attempt's
      -- bundled report included; ON DELETE CASCADE on item_id matches
      -- low_stock_alert_states above (a deleted item's delivery history
      -- is meaningless without it); episode_id is NOT a foreign key (no
      -- separate "episodes" table exists -- an episode is identified only
      -- by this uuid value shared across low_stock_alert_states and this
      -- table, exactly as the task's own field list for both tables
      -- implies).
      --
      -- The partial unique index below is this task's own explicit "add
      -- appropriate constraints or idempotency mechanisms to prevent
      -- duplicate automatic delivery" / "ensure the schema supports
      -- retrying failed deliveries without resending successfully
      -- delivered automatic alerts" requirement, enforced at the database
      -- level, not only in application logic: at most ONE successful
      -- ('sent') AUTOMATIC log row can ever exist for a given
      -- (item, episode, recipient) triple. It deliberately does NOT
      -- constrain 'failed' rows (a real retry history, intentionally
      -- append-only) or 'manual'-type rows at all (manual sends are
      -- explicitly unlimited and independent of automatic state, per this
      -- task's own "manual sending may be repeated intentionally").
      CREATE TABLE inventory.low_stock_alert_logs (
        id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        item_id           uuid NOT NULL REFERENCES inventory.items(id) ON DELETE CASCADE,
        episode_id        uuid NOT NULL,
        recipient_email   text NOT NULL,
        alert_type        text NOT NULL,
        delivery_status   text NOT NULL,
        sent_at           timestamptz,
        error_message     text,
        created_at        timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_low_stock_alert_logs_alert_type
          CHECK (alert_type IN ('automatic', 'manual')),
        CONSTRAINT chk_low_stock_alert_logs_delivery_status
          CHECK (delivery_status IN ('pending', 'sent', 'failed'))
      );
      CREATE UNIQUE INDEX idx_low_stock_alert_logs_no_duplicate_auto_success
        ON inventory.low_stock_alert_logs (item_id, episode_id, recipient_email)
        WHERE alert_type = 'automatic' AND delivery_status = 'sent';
      CREATE INDEX idx_low_stock_alert_logs_item_episode
        ON inventory.low_stock_alert_logs (item_id, episode_id);
      CREATE INDEX idx_low_stock_alert_logs_created_at
        ON inventory.low_stock_alert_logs (created_at);
      CREATE INDEX idx_low_stock_alert_logs_recipient_email
        ON inventory.low_stock_alert_logs (recipient_email);
    `);

    await queryRunner.query(`
      INSERT INTO core.modules (id, code, name, description, sort_order)
      SELECT gen_random_uuid(), 'low_stock_alerts', 'Low-Stock Email Alerts',
             'Inventory low-stock email alert recipients, settings, and delivery logs (v235)',
             (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM core.modules)
      WHERE NOT EXISTS (SELECT 1 FROM core.modules WHERE code = 'low_stock_alerts');

      INSERT INTO core.permissions (id, module_id, action, code, description, domain)
      SELECT gen_random_uuid(), m.id, 'update'::core.permission_action,
             'inventory.alerts.manage',
             'Manage — Low-Stock Email Alerts',
             'shared'::core.permission_domain
      FROM core.modules m
      WHERE m.code = 'low_stock_alerts'
      ON CONFLICT (code) DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Deleting the 'low_stock_alerts' module cascades to its one
    // permission row (core.permissions.module_id ON DELETE CASCADE) and
    // from there to core.role_permissions (also ON DELETE CASCADE) -- same
    // precedent as 1788513000000-DeviceScansFingerprintModule.ts's own
    // down() -- though no role_permissions rows were ever inserted by
    // this migration's own up() to begin with.
    await queryRunner.query(`DELETE FROM core.modules WHERE code = 'low_stock_alerts';`);
    await queryRunner.query(`
      DROP TABLE IF EXISTS inventory.low_stock_alert_logs;
      DROP TABLE IF EXISTS inventory.low_stock_alert_states;
      DROP TABLE IF EXISTS inventory.low_stock_alert_settings;
      DROP TABLE IF EXISTS inventory.low_stock_alert_recipients;
    `);
  }
}
