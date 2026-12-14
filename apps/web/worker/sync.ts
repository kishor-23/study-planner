import type { CloudRecord, Mutation, PushResult, RecordData } from '../shared/sync'

interface Row {
  kind: CloudRecord['kind']
  id: string
  revision: number
  value: string | null
  seq: number
}
function unpack(row: Row): CloudRecord {
  return { kind: row.kind, id: row.id, revision: row.revision, value: row.value === null ? null : JSON.parse(row.value) as RecordData }
}

export async function pull(database: D1Database, owner: string, cursor: number, todoVersion?: string) {
  const todoFilter = todoVersion === '2' ? '' : todoVersion === '1'
    ? "AND kind <> 'todoCards'" : "AND kind NOT IN ('todos', 'todoCards')"
  const { results } = await database.prepare(
    `SELECT kind, id, revision, value, seq FROM sync_records WHERE owner = ? AND seq > ?
      ${todoFilter} ORDER BY seq LIMIT 21`,
  ).bind(owner, cursor).all<Row>()
  const page: Row[] = []
  let bytes = 0
  for (const row of results.slice(0, 20)) {
    bytes += row.value ? new TextEncoder().encode(row.value).length : 0
    if (page.length && bytes > 900_000) break
    page.push(row)
  }
  return { records: page.map(unpack), cursor: page.at(-1)?.seq ?? cursor, hasMore: results.length > page.length }
}

function statement(database: D1Database, owner: string, mutation: Mutation) {
  const { kind, id, value, base, mutationId } = mutation
  const conditions: string[] = []
  const argumentsForChecks: string[] = []
  function requireRecord(parent: string, parentId: unknown, workspace?: unknown) {
    if (typeof parentId !== 'string' || !parentId) return
    const inWorkspace = typeof workspace === 'string'
    conditions.push("EXISTS (SELECT 1 FROM sync_records WHERE owner = ? AND kind = ? AND id = ? AND value IS NOT NULL" +
      (inWorkspace ? " AND json_extract(value, '$.workspaceId') = ?" : '') + ')')
    argumentsForChecks.push(owner, parent, parentId)
    if (inWorkspace) argumentsForChecks.push(workspace)
  }
  function excludeChildren(child: string, relation: 'deckId' | 'quizId' | 'materialId' | 'workspaceId' | 'subjectId') {
    conditions.push(`NOT EXISTS (SELECT 1 FROM sync_records WHERE owner = ? AND kind = ? AND value IS NOT NULL AND json_extract(value, '$.${relation}') = ?)`)
    argumentsForChecks.push(owner, child, id)
  }
  if (value) {
    requireRecord('workspaces', value.workspaceId)
    requireRecord('subjects', value.subjectId, value.workspaceId)
    requireRecord('materials', value.materialId, value.workspaceId)
    requireRecord('decks', value.deckId)
    requireRecord('quizzes', value.quizId)
    // Parent identities are stable. Moving a parent could invalidate existing children.
    for (const field of ['workspaceId', 'deckId', 'quizId'] as const) {
      if (typeof value[field] !== 'string') continue
      conditions.push(`NOT EXISTS (SELECT 1 FROM sync_records WHERE owner = ? AND kind = ? AND id = ?
        AND value IS NOT NULL AND json_extract(value, '$.${field}') <> ?)`)
      argumentsForChecks.push(owner, kind, id, value[field])
    }
  } else {
    if (kind === 'decks') excludeChildren('flashcards', 'deckId')
    if (kind === 'quizzes') excludeChildren('attempts', 'quizId')
    if (kind === 'materials') excludeChildren('quizzes', 'materialId')
    if (kind === 'workspaces') {
      for (const child of ['subjects', 'materials', 'tasks', 'todos', 'todoCards', 'events', 'quizzes', 'decks']) excludeChildren(child, 'workspaceId')
    }
    if (kind === 'subjects') {
      for (const child of ['materials', 'tasks', 'events', 'quizzes', 'decks']) excludeChildren(child, 'subjectId')
    }
  }
  return database.prepare(`
    INSERT INTO sync_records (owner, kind, id, revision, mutation_id, value)
    SELECT ?, ?, ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM sync_receipts WHERE owner = ? AND mutation_id = ?)
      AND COALESCE((SELECT revision FROM sync_records WHERE owner = ? AND kind = ? AND id = ?), 0) = ?
      ${conditions.length ? 'AND ' + conditions.join(' AND ') : ''}
    ON CONFLICT(owner, kind, id) DO UPDATE SET
      revision = excluded.revision, mutation_id = excluded.mutation_id, value = excluded.value
  `).bind(owner, kind, id, base + 1, mutationId, value === null ? null : JSON.stringify(value),
    owner, mutationId, owner, kind, id, base, ...argumentsForChecks)
}

function workspaceDependents(database: D1Database, owner: string, mutation: Mutation) {
  // D1 runs these updates and the parent deletion in the same batch.
  const guard = `AND EXISTS (SELECT 1 FROM sync_records
    WHERE owner = ? AND kind = 'workspaces' AND id = ? AND revision = ? AND value IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM sync_receipts WHERE owner = ? AND mutation_id = ?)`
  const parameters = [owner, mutation.id, mutation.base, owner, mutation.mutationId]
  const tombstone = `UPDATE sync_records SET value = NULL, revision = revision + 1,
    mutation_id = 'cascade:' || lower(hex(randomblob(16)))
    WHERE owner = ? AND value IS NOT NULL`

  const nested = database.prepare(`${tombstone} AND (
    (kind = 'flashcards' AND json_extract(value, '$.deckId') IN
      (SELECT id FROM sync_records WHERE owner = ? AND kind = 'decks'
        AND json_extract(value, '$.workspaceId') = ?))
    OR (kind = 'attempts' AND json_extract(value, '$.quizId') IN
      (SELECT id FROM sync_records WHERE owner = ? AND kind = 'quizzes'
        AND json_extract(value, '$.workspaceId') = ?))
    ) ${guard}`).bind(owner, owner, mutation.id, owner, mutation.id, ...parameters)
  const direct = database.prepare(`${tombstone} AND kind IN ('subjects', 'materials', 'tasks', 'todos', 'todoCards', 'events', 'quizzes', 'decks')
    AND json_extract(value, '$.workspaceId') = ? ${guard}`).bind(owner, mutation.id, ...parameters)
  return [nested, direct]
}

export async function push(database: D1Database, owner: string, mutations: Mutation[]): Promise<PushResult[]> {
  const writes = mutations.flatMap(mutation => [
    ...(mutation.kind === 'workspaces' && mutation.value === null ? workspaceDependents(database, owner, mutation) : []),
    statement(database, owner, mutation),
  ])
  const receiptIds = mutations.map(mutation => mutation.mutationId)
  const lookup = database.prepare(
    'SELECT mutation_id, revision FROM sync_receipts WHERE owner = ? AND mutation_id IN (' + receiptIds.map(() => '?').join(',') + ')',
  ).bind(owner, ...receiptIds)
  const phase = await database.batch<{ mutation_id: string; revision: number }>([...writes, lookup])
  const receipts = new Map(phase.at(-1)!.results.map(row => [row.mutation_id as string, row.revision as number]))
  const missing = mutations.filter(mutation => !receipts.has(mutation.mutationId))
  const missingRows = missing.length ? await database.batch<Row>(missing.map(({ kind, id }) => database.prepare(
    'SELECT kind, id, revision, value, seq FROM sync_records WHERE owner = ? AND kind = ? AND id = ?',
  ).bind(owner, kind, id))) : []
  let missingIndex = 0
  return mutations.map(mutation => {
    const { mutationId, kind, id, base } = mutation
    const revision = receipts.get(mutationId)
    if (revision !== undefined) return { mutationId, status: 'saved', revision }
    const row = missingRows[missingIndex++].results[0]
    const record = row ? unpack(row) : { kind, id, revision: 0, value: null }
    return { mutationId, status: record.revision === base ? 'dependency' : 'conflict', record }
  })
}
