import pg from "pg";
const { Client } = pg;

async function main() {
  const client = new Client({
    host: "db.uqrahukjxbugcokxmkfm.supabase.co",
    port: 5432,
    database: "postgres",
    user: "postgres",
    password: "K.p4105019928",
    ssl: { rejectUnauthorized: false }
  });

  console.log("Connecting to Postgres database directly...");
  try {
    await client.connect();
    console.log("Success! Connected to database.");
    const res = await client.query("SELECT version();");
    console.log("Version:", res.rows[0]);
    await client.end();
  } catch (err) {
    console.error("Connection failed:", err.message, err);
  }
}

main().catch(console.error);
