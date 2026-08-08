import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://uqrahukjxbugcokxmkfm.supabase.co";
const supabaseKey = "sb_publishable_V7BcTpYua9y7w5nLkhROzQ_84P4v74S";

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  console.log("Checking client_requests table...");
  try {
    const { data, error } = await supabase
      .from("client_requests")
      .select("*")
      .limit(1);

    if (error) {
      console.log("client_requests query failed:", error.message, error);
    } else {
      console.log("client_requests query success! Sample row:", data);
    }
  } catch (err) {
    console.error("Unexpected error:", err);
  }
}

main();
