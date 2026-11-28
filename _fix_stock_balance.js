require("dotenv").config();
const { Client } = require("pg");
const client = new Client({
  host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE,
});
(async () => {
  await client.connect();
  const r = await client.query(`
    UPDATE inventory.stock_balances
    SET quantity_reserved = quantity_reserved - 2.000
    WHERE id = $1
      AND lot_id = $2
      AND quantity_reserved = 2.000
    RETURNING id, item_id, warehouse_id, lot_id, quantity_on_hand, quantity_reserved, last_updated;
  `, ["7e2f44fa-4bc4-4871-8021-7ad2da32dd49", "9e29c6b8-3c5a-4c0b-9d1c-2cbc45169b88"]);
  console.log("Updated row:", JSON.stringify(r.rows, null, 2));
  await client.end();
})();
