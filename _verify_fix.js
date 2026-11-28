require("dotenv").config();
const { Client } = require("pg");
const client = new Client({
  host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE,
});
(async () => {
  await client.connect();

  console.log("=== fresh re-read of the fixed row (not the write's own echo) ===");
  const r1 = await client.query(`SELECT * FROM inventory.stock_balances WHERE id = '7e2f44fa-4bc4-4871-8021-7ad2da32dd49'`);
  console.log(JSON.stringify(r1.rows, null, 2));

  console.log("=== unrelated lots' stock_balances, re-checked post-fix (expect unchanged from before: 13.000/0, 5.000/0, 65.000/0) ===");
  const r2 = await client.query(`SELECT id, lot_id, quantity_on_hand, quantity_reserved FROM inventory.stock_balances WHERE lot_id IN ('af51a37d-386f-42b5-a912-5f99d4e27906','cd6fba43-ff3b-43f4-bbe8-7fa1b42cbd16','be6fedf7-28c7-4c32-8c1a-3a97057e32a0')`);
  console.log(JSON.stringify(r2.rows, null, 2));

  console.log("=== total stock_balances row count unchanged (confirm no row added/removed, only the one value changed) ===");
  const n = await client.query(`SELECT count(*) FROM inventory.stock_balances`);
  console.log(n.rows[0].count);

  await client.end();
})();
