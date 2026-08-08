import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

const SUPABASE_URL = "https://uqrahukjxbugcokxmkfm.supabase.co";
const SUPABASE_KEY = "sb_publishable_V7BcTpYua9y7w5nLkhROzQ_84P4v74S";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function apply() {
  console.log("Reading migration SQL...");
  const sqlPath = "supabase/migrations/20260531120000_client_requests.sql";
  const sql = fs.readFileSync(sqlPath, "utf8");

  console.log("Calling RPC 'exec_sql'...");
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/exec_sql`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sql }),
  });

  if (!response.ok) {
    const text = await response.text();
    console.error("Failed to run migration via RPC exec_sql:", response.status, text);
  } else {
    const data = await response.json();
    console.log("Successfully ran migration via RPC!", data);
  }
}

apply().catch(console.error);
