/**
 * @deprecated Usa el SQL en supabase/live_stability_columns.sql desde el SQL Editor.
 * Si necesitas ejecutar por Node, define DATABASE_URL (cadena postgres del proyecto).
 */
const { Client } = require('pg');

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('Define DATABASE_URL (Supabase → Settings → Database → URI) y vuelve a ejecutar.');
    process.exit(1);
  }

  const client = new Client({ connectionString });

  try {
    await client.connect();
    const sql = require('fs').readFileSync(
      require('path').join(__dirname, 'live_stability_columns.sql'),
      'utf8'
    );
    await client.query(sql);
    console.log('OK: columnas de estabilidad aplicadas.');
  } catch (err) {
    console.error('ERROR:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
