import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://uqrahukjxbugcokxmkfm.supabase.co";
const supabaseKey = "sb_publishable_V7BcTpYua9y7w5nLkhROzQ_84P4v74S";

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  console.log("Checking Supabase connection and schema using anon client...");

  try {
    // 1. Try to query a row from user_invoice_templates
    console.log("Querying user_invoice_templates...");
    const { data: templateData, error: templateError } = await supabase
      .from("user_invoice_templates")
      .select("*")
      .limit(1);

    if (templateError) {
      console.log("user_invoice_templates query failed:", templateError.message, templateError);
    } else {
      console.log("user_invoice_templates query success! Sample row:", templateData);
    }

    // 2. Try to query a row from erp_invoices
    console.log("Querying erp_invoices...");
    const { data: invoiceData, error: invoiceError } = await supabase
      .from("erp_invoices")
      .select("*")
      .limit(1);

    if (invoiceError) {
      console.log("erp_invoices query failed:", invoiceError.message, invoiceError);
    } else {
      console.log("erp_invoices query success! Sample row:", invoiceData);
    }

    // 3. Try to query a row from profiles
    console.log("Querying profiles...");
    const { data: profilesData, error: profilesError } = await supabase
      .from("profiles")
      .select("*")
      .limit(1);

    if (profilesError) {
      console.log("profiles query failed:", profilesError.message, profilesError);
    } else {
      console.log("profiles query success! Sample row:", profilesData);
    }
  } catch (err) {
    console.error("Unexpected error running queries:", err);
  }
}

main();
