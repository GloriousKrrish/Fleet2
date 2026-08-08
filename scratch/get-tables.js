async function main() {
  const SUPABASE_URL = "https://uqrahukjxbugcokxmkfm.supabase.co";
  const SUPABASE_KEY = "sb_publishable_V7BcTpYua9y7w5nLkhROzQ_84P4v74S";

  console.log("Fetching API schema info...");
  const response = await fetch(`${SUPABASE_URL}/rest/v1/`, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`
    }
  });

  if (!response.ok) {
    console.error("Failed to fetch schema:", response.status, await response.text());
    return;
  }

  const data = await response.json();
  console.log("Available paths/tables in the REST API:");
  const paths = Object.keys(data.paths || {});
  paths.forEach(p => console.log(" -", p));
}

main().catch(console.error);
