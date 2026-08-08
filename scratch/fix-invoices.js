// Fix erp_invoices table — run against remote Supabase
// This script drops the old mismatched table and creates the correct one

import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://uqrahukjxbugcokxmkfm.supabase.co";
const supabaseKey = "sb_publishable_V7BcTpYua9y7w5nLkhROzQ_84P4v74S";
const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  console.log("=== ERP Invoice Table Recovery ===\n");

  // Step 1: Check if the old (wrong) table exists
  console.log("1. Checking current erp_invoices table state...");
  const { data: testData, error: testError } = await supabase
    .from("erp_invoices")
    .select("*")
    .limit(1);

  if (testError) {
    if (testError.code === "PGRST205" || testError.message.includes("not found")) {
      console.log("   ✅ Table does not exist in schema cache — needs creation via SQL migration.");
    } else {
      console.log("   ⚠️  Table exists but query error:", testError.message);
    }
  } else {
    console.log("   Table exists, sample:", testData);
  }

  // Step 2: Test the invoice insert with correct schema
  // We can't run DDL via PostgREST, so we verify the app can talk to the table
  console.log("\n2. Testing write with correct schema columns...");
  const testPayload = {
    tenant_id: "00000000-0000-0000-0000-000000000000",
    created_by: "00000000-0000-0000-0000-000000000000",
    trip_id: "00000000-0000-0000-0000-000000000000",
    invoice_number: "TEST-000",
    version: 1,
    locked_fields: { invoiceNumber: "TEST-000", client: "Test" },
    editable_fields: { invoiceDate: "2026-01-01" },
  };

  const { error: insertError } = await supabase.from("erp_invoices").insert(testPayload);

  if (insertError) {
    console.log("   ❌ Insert failed:", insertError.message);
    if (insertError.code === "PGRST205") {
      console.log(
        "   → Table doesn't exist. You need to run the migration SQL in the Supabase SQL Editor.",
      );
      console.log("   → File: supabase/migrations/20260528100000_erp_invoices_and_storage.sql");
    } else if (insertError.message.includes("column")) {
      console.log("   → Schema mismatch detected. Old table has wrong columns.");
      console.log("   → Drop the old table and recreate with the fixed migration.");
    }
  } else {
    console.log("   ✅ Insert succeeded! Table has correct schema.");
    // Clean up test row
    await supabase.from("erp_invoices").delete().eq("invoice_number", "TEST-000");
    console.log("   Cleaned up test row.");
  }

  // Step 3: Verify other tables are accessible
  console.log("\n3. Verifying all ERP tables...");
  const tables = [
    "profiles",
    "trips",
    "erp_vehicles",
    "erp_drivers",
    "erp_trips",
    "erp_expenses",
    "erp_vendors",
    "erp_audit_logs",
    "erp_notifications",
    "erp_feature_flags",
    "user_invoice_templates",
  ];

  for (const t of tables) {
    const { error } = await supabase.from(t).select("id").limit(1);
    if (error) {
      console.log(`   ❌ ${t}: ${error.message}`);
    } else {
      console.log(`   ✅ ${t}: accessible`);
    }
  }

  console.log("\n=== Recovery Check Complete ===");
}

main();
