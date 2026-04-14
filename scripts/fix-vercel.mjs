import fs from 'fs';
import path from 'path';

// This script surgically patches Vercel Env variables
async function fixVercelEnv(projectName, targetEnv) {
  const token = "vca_1Zm2EOe1cCAwFirt4xM7BySOn1vP6W9JhpQfdXHuG57uAwbXaD2PPsgr";
  const teamId = "team_GmZDGxqFohFnSAWucwqkp5o8";
  
  // Cleaned variables
  const vars = {
    "BRIDGE_SECRET": "e73b4d8a1c9f2e56e0d3cb18f59a42167d8f92ce3b105d4a6f8b91c2e43f5a7d",
    "NEXT_PUBLIC_SUPABASE_URL": "https://xlnxdzocwgrzqoznmarc.supabase.co",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsbnhkem9jd2dyenFvem5tYXJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg3ODIzNjcsImV4cCI6MjA4NDM1ODM2N30.QUlvSqTyrF3xSsDvuU95WT0_t3DU8vaG-cQG2l1yAdg",
    "SUPABASE_SERVICE_ROLE_KEY": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhsbnhkem9jd2dyenFvem5tYXJjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2ODc4MjM2NywiZXhwIjoyMDg0MzU4MzY3fQ.ZJA4T-u9SaSFwgLwHOYXyravjB-lkhTIX2zwi17ahxY",
    "POCKETCASH_API_URL": "https://www.pocketcash.com.mx",
    "NEXT_PUBLIC_SUPABASE_URL_LIVE": "https://uswmgucdgmdvpyxowjwk.supabase.co",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY_LIVE": "sb_publishable_c3xarq2lgDACVcOlF9iKKw_0qQJGxNv",
    "SUPABASE_SERVICE_ROLE_KEY_LIVE": "sb_secret_VAqcIZVmznSNrvraQUUZ9Q_XiDEbe3x"
  };

  if (projectName === 'pocketcash') {
    // PocketCash only needs BRIDGE_SECRET repaired to match Live
    delete vars.NEXT_PUBLIC_SUPABASE_URL_LIVE;
    delete vars.NEXT_PUBLIC_SUPABASE_ANON_KEY_LIVE;
    delete vars.SUPABASE_SERVICE_ROLE_KEY_LIVE;
    delete vars.POCKETCASH_API_URL;
  }

  const url = `https://api.vercel.com/v9/projects/${projectName}/env?teamId=${teamId}`;
  
  // 1. Fetch current env vars to find IDs of conflicting ones
  const getRes = await fetch(url, { headers: { "Authorization": `Bearer ${token}` } });
  const getData = await getRes.json();
  const currentEnv = getData.envs || [];

  // 2. Delete existing corrupted keys
  for (const key of Object.keys(vars)) {
    const existing = currentEnv.filter(e => e.key === key && e.target.includes(targetEnv));
    for (const e of existing) {
      console.log(`[${projectName}] Deleting corrupted key: ${key} (id: ${e.id})`);
      await fetch(`https://api.vercel.com/v9/projects/${projectName}/env/${e.id}?teamId=${teamId}`, {
        method: 'DELETE',
        headers: { "Authorization": `Bearer ${token}` }
      });
    }
  }

  // 3. Insert clean keys
  for (const [key, value] of Object.entries(vars)) {
    console.log(`[${projectName}] Inserting clean key: ${key}`);
    const postRes = await fetch(url, {
      method: 'POST',
      headers: { 
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        key,
        value,
        target: [targetEnv],
        type: "encrypted" // or plain, Vercel auto-encrypts based on rules, plain is fine for POST
      })
    });
    if (!postRes.ok) {
        console.error(`Failed to insert ${key}:`, await postRes.text());
    }
  }
}

async function run() {
  await fixVercelEnv('gopocket-live', 'production');
  await fixVercelEnv('pocketcash', 'production');
  console.log("Vercel envs surgically replaced via REST API.");
}

run();
