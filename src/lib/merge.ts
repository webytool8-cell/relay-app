import { type Changes, type Db, TABLES, type TableName } from "./model";

/** Whether `incoming` should replace `current`: the newest edit wins. */
export const isNewer = (incoming: { updatedAt: string }, current: { updatedAt: string } | undefined) =>
  !current || incoming.updatedAt > current.updatedAt;

/**
 * Applies the sheet's rows to the device's copy. `pending` holds rows edited
 * on the device since the sync began; those are kept unless the sheet has a
 * later edit. For everything else the sheet is authoritative, so corrections
 * typed straight into it also arrive.
 */
export function applyRemote(db: Db, remote: Changes, pending: ReadonlySet<string>): Db {
  const next = { ...db };
  const apply = <T extends TableName>(table: T) => {
    const rows: Db[T] = { ...db[table] };
    for (const row of remote[table]) {
      const current = rows[row.id] as { updatedAt: string } | undefined;
      if (pending.has(pendingKey(table, row.id)) && !isNewer(row, current)) continue;
      (rows as Record<string, unknown>)[row.id] = row;
    }
    next[table] = rows;
  };
  TABLES.forEach(apply);
  return next;
}

export const pendingKey = (table: TableName, id: string) => `${table}/${id}`;
