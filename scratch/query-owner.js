import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://uqrahukjxbugcokxmkfm.supabase.co";
const supabaseKey = "sb_publishable_V7BcTpYua9y7w5nLkhROzQ_84P4v74S";

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  console.log("Signing in with owner credentials...");
  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email: "20240802346@dypiu.ac.in",
    password: "K.p4105019928"
  });

  if (authError) {
    console.error("Sign-in failed:", authError.message, authError);
    return;
  }

  const user = authData.user;
  console.log("Sign-in success! User ID:", user.id);
  console.log("User email:", user.email);
  console.log("User Metadata:", user.user_metadata);

  console.log("Fetching profile from profiles table...");
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Failed to fetch profile:", profileError.message, profileError);
  } else {
    console.log("Profile details:", profile);
  }
}

main();
