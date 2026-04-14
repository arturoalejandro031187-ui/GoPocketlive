/**
 * Sets POCKETCASH_SUPABASE_URL and POCKETCASH_SERVICE_ROLE_KEY
 * in both gopocket-live and pocketcash Vercel projects via Vercel REST API.
 *
 * Usage: node set_ledger_envs.mjs <VERCEL_TOKEN>
 * Get token from: https://vercel.com/account/tokens
 */

const LEDGER_URL   = 'https://xrvdhczenmpkypolcrwq.supabase.co';
const LEDGER_KEY   = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdWJhc2UiLCJyZWYiOiJ4cnZkaGN6ZW5tcGt5cG9sY3J3cSIsInJvbGUiOiJzZXJ2aWNlX3JvbGUiLCJpYXQiOjE3NzI1NjYzODgsImV4cCI6MjA4ODE0MjM4OH0.PFyiuSYdbhf7z8cjcse8l0cV9o9I8pERJHv1kPOujog';
const TEAM_ID      = 'team_GmZDGyqFohFnSAWucwqkp5o8';

// Projects: gopocket-live + pocketcash
const PROJECTS = [
  { id: 'prj_0h8s1yKkSfjdBe0uJovUyeyh783P', name: 'gopocket-live' },
  { id: 'prj_mwedv56QWnRZPGNA29gkBkVKPxEy', name: 'pocketcash' },
];

const ENV_VARS = [
  { key: 'POCKETCASH_SUPABASE_URL',   value: LEDGER_URL,  type: 'plain'     },
  { key: 'POCKETCASH_SERVICE_ROLE_KEY', value: LEDGER_KEY, type: 'sensitive' },
];

const ENVIRONMENTS = ['production', 'preview', 'development'];
const TOKEN = process.argv[2];

if (!TOKEN) {
  console.error('Usage: node set_ledger_envs.mjs <VERCEL_TOKEN>');
  process.exit(1);
}

async function upsertEnvVars(projectId, projectName) {
  console.log(`\n🚀 Configuring project: ${projectName} (${projectId})`);

  // 1. Get existing env vars to find IDs for deletion
  const listRes = await fetch(
    `https://api.vercel.com/v9/projects/${projectId}/env?teamId=${TEAM_ID}`,
    { headers: { Authorization: `Bearer ${TOKEN}` } }
  );
  const { envs = [] } = await listRes.json();

  for (const envVar of ENV_VARS) {
    // Delete ALL existing entries for this key (all environments)
    const existing = envs.filter(e => e.key === envVar.key);
    for (const e of existing) {
      const delRes = await fetch(
        `https://api.vercel.com/v9/projects/${projectId}/env/${e.id}?teamId=${TEAM_ID}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${TOKEN}` } }
      );
      if (delRes.ok) {
        console.log(`  🗑️  Deleted old ${envVar.key} (env: ${e.target?.join(',')})`);
      }
    }

    // Create new entry for all environments at once
    const createRes = await fetch(
      `https://api.vercel.com/v10/projects/${projectId}/env?teamId=${TEAM_ID}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          key: envVar.key,
          value: envVar.value,
          type: envVar.type,
          target: ENVIRONMENTS,
        }),
      }
    );
    const result = await createRes.json();
    if (createRes.ok) {
      console.log(`  ✅ Set ${envVar.key} for all environments`);
    } else {
      console.error(`  ❌ Failed to set ${envVar.key}:`, result.error?.message || JSON.stringify(result));
    }
  }

  // 2. Trigger redeploy
  const depRes = await fetch(
    `https://api.vercel.com/v13/deployments?teamId=${TEAM_ID}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: projectName,
        project: projectId,
        target: 'production',
        source: 'cli',
      }),
    }
  );
  const dep = await depRes.json();
  if (depRes.ok) {
    console.log(`  🔄 Redeploy triggered: ${dep.url || dep.id}`);
  } else {
    console.warn(`  ⚠️  Redeploy API returned: ${dep.error?.message || JSON.stringify(dep).slice(0, 100)}`);
  }
}

(async () => {
  for (const project of PROJECTS) {
    await upsertEnvVars(project.id, project.name);
  }
  console.log('\n✨ Done. Wait ~90s for deployments to go live.');
})();
