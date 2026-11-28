require("dotenv").config();
const { Client } = require("pg");
const client = new Client({
  host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE,
});
(async () => {
  await client.connect();

  console.log("=== does inventory.item_lots have a quantity_reserved column at all? ===");
  const c = await client.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='inventory' AND table_name='item_lots' ORDER BY ordinal_position`);
  console.log(JSON.stringify(c.rows.map(r => r.column_name)));

  console.log("=== the real item_lots row for lot 9e29c6b8 ===");
  const lot = await client.query(`SELECT * FROM inventory.item_lots WHERE id = '9e29c6b8-3c5a-4c0b-9d1c-2cbc45169b88'`);
  console.log(JSON.stringify(lot.rows, null, 2));

  console.log("=== the real stock_balances row(s) for this lot_id ===");
  const sb = await client.query(`SELECT * FROM inventory.stock_balances WHERE lot_id = '9e29c6b8-3c5a-4c0b-9d1c-2cbc45169b88'`);
  console.log(JSON.stringify(sb.rows, null, 2));

  console.log("=== re-confirm independently: zero stock_reservations rows reference this lot in any active-holding status ===");
  const sr = await client.query(`SELECT id, status, quantity, reference_type, reference_id FROM inventory.stock_reservations WHERE lot_id = '9e29c6b8-3c5a-4c0b-9d1c-2cbc45169b88'`);
  console.log(JSON.stringify(sr.rows, null, 2));

  console.log("=== also check without lot_id filter, by item_id, to be thorough (any reservation on this item at all that might indirectly apply) ===");
  const sr2 = await client.query(`SELECT id, lot_id, status, quantity, reference_type, reference_id FROM inventory.stock_reservations WHERE item_id = '61fab3d6-82aa-4b88-a20f-6fb04ffbb0b9'`);
  console.log(JSON.stringify(sr2.rows, null, 2));

  console.log("=== stock_reservations status enum values (confirm which are 'active-holding' vs released/consumed/cancelled) ===");
  const e = await client.query(`SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON e.enumtypid=t.oid WHERE t.typname = (SELECT udt_name FROM information_schema.columns WHERE table_schema='inventory' AND table_name='stock_reservations' AND column_name='status')`);
  console.log(JSON.stringify(e.rows));

  console.log("=== a couple of unrelated lots' stock_balances, for before/after spot-check ===");
  const other = await client.query(`SELECT id, lot_id, quantity_on_hand, quantity_reserved FROM inventory.stock_balances WHERE lot_id IS NOT NULL AND lot_id != '9e29c6b8-3c5a-4c0b-9d1c-2cbc45169b88' LIMIT 3`);
  console.log(JSON.stringify(other.rows, null, 2));

  await client.end();
})();
