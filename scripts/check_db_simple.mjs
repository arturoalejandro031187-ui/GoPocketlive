
import { createClient } from '@supabase/supabase-js';

// No dotenv, assuming env vars are in the environment when running through a wrapper or already loaded
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase URL or Anon Key");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkColumns() {
  const { data, error } = await supabase
    .from('live_sessions')
    .select('beneficencia_cause_text, beneficencia_goal_mxn, beneficencia_show_goal_bar')
    .limit(1);

  if (error) {
    console.error("Error checking columns:", error.message);
  } else {
    console.log("RESULT: Columns exist and are accessible.");
  }
}

checkColumns();
