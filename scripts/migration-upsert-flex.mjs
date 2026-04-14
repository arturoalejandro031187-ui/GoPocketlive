/**
 * Upsert con reintentos: si PostgREST dice que falta una columna en el destino,
 * se elimina ese campo de todas las filas y se vuelve a intentar.
 *
 * Mensaje típico: Could not find the 'access_code' column of 'live_sessions' in the schema cache
 */
export function omitColumnFromRows(rows, col) {
  return rows.map((r) => {
    const copy = { ...r };
    delete copy[col];
    return copy;
  });
}

export async function upsertFlexible(target, table, rows, options = {}) {
  const maxIterations = options.maxIterations ?? 60;
  const hintPath = options.hintSqlPath ?? 'scripts/sql/live_all_common_columns.sql';

  if (!rows?.length) return { dropped: [], rows: [] };

  let current = rows;
  const dropped = [];

  for (let i = 0; i < maxIterations; i++) {
    const { error } = await target.from(table).upsert(current);
    if (!error) {
      if (dropped.length > 0) {
        console.warn(
          `\n⚠️  Tabla "${table}": se omitieron columnas inexistentes en LIVE: ${[...new Set(dropped)].join(', ')}`
        );
        console.warn(
          `    Para alinear el esquema y volver a migrar con todos los campos, ejecuta en Supabase LIVE:\n` +
            `    ${hintPath}\n`
        );
      }
      return { dropped, rows: current };
    }

    const msg = String(error.message);
    const m = msg.match(/Could not find the '([^']+)' column/);
    if (!m) {
      throw error;
    }
    const col = m[1];
    dropped.push(col);
    current = omitColumnFromRows(current, col);
  }

  throw new Error(
    `Tabla "${table}": demasiados reintentos por columnas faltantes. Último error tras omitir: ${dropped.slice(-5).join(', ')}`
  );
}
