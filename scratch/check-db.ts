import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";

// Manually parse .env file
const envPath = path.join(process.cwd(), ".env");
const envContent = fs.readFileSync(envPath, "utf-8");
const env: Record<string, string> = {};
envContent.split("\n").forEach((line) => {
  const parts = line.split("=");
  if (parts.length >= 2) {
    const key = parts[0].trim().replace(/^export\s+/, "");
    const value = parts.slice(1).join("=").trim().replace(/^['"]|['"]$/g, "");
    env[key] = value;
  }
});

const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL || "";
const key = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

console.log("Supabase URL:", url);
console.log("Supabase Key length:", key.length);

const supabase = createClient(url, key);

async function check() {
  const { data, error } = await supabase.from("profiles").select("*").limit(1);
  console.log("Profiles check:", { data, error });

  const { data: usersData, error: usersError } = await supabase.from("users").select("*").limit(1);
  console.log("Users table check:", { data: usersData, error: usersError });
}

check();
