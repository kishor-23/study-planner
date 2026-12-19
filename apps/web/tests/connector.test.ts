import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { parseInterviewPlan, planRecords } from '../shared/interviewPlan'
import { schemas } from '../shared/sync'
import { connectorRoutes, dispatchConnector, registerConnectorTools, type ConnectorBindings } from '../worker/connector'
import type { authentication } from '../worker/account'

const input = {
  workspace: { kind: 'new', name: 'Java full stack interview' },
  topics: [{ key: 'java', name: 'Java' }],
  notes: [{ title: 'Collections', topic: 'java', markdown: '# Maps' }],
  materials: [{ title: 'Java Learn', url: 'https://dev.java/learn/' }],
  tasks: [{ title: 'Practise hashing' }],
  events: [{ title: 'Mock interview', date: '2027-01-15' }],
  todoCards: [{ title: 'Exercises', items: ['Implement a cache'] }],
  quizzes: [{ title: 'Java quiz', questions: [{ prompt: 'Find an interface', options: ['Map', 'String', 'Integer', 'ArrayList'], answer: 0, explanation: 'Map defines a contract for key-value pairs.' }] }],
  decks: [{ title: 'Collections cards', cards: [{ front: 'HashMap', back: 'A hash table implementation of Map' }] }],
}

function database() {
  const sql = new DatabaseSync(':memory:')
  for (const file of ['0001_accounts_and_sync.sql', '0003_interview_drafts.sql']) {
    sql.exec(readFileSync('worker/migrations/' + file, 'utf8'))
  }
  sql.exec(`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
    VALUES ('owner', 'Owner', 'owner@example.org', 1, 1, 1);
    INSERT INTO mcp_grants (id, owner, created_at) VALUES ('grant', 'owner', 1)`)
  sql.exec(readFileSync('worker/migrations/0004_all_workspace_grants.sql', 'utf8'))
  const DB = {
    prepare(query: string) {
      return { bind(...values: Parameters<ReturnType<DatabaseSync['prepare']>['run']>) {
        return {
          first: async () => sql.prepare(query).get(...values) ?? null,
          all: async () => ({ results: sql.prepare(query).all(...values) }),
          run: async () => ({ meta: { changes: Number(sql.prepare(query).run(...values).changes) } }),
        }
      } }
    },
  } as unknown as D1Database
  const env: ConnectorBindings = {
    DB, APP_ORIGIN: 'https://study.example.org', MCP_ENABLED: 'true',
    MCP_AUTH: { validateToken: async () => null } as ConnectorBindings['MCP_AUTH'],
  }
  return { sql, env }
}

test('validates the linked plan, uses stable IDs and keeps notes separate from synced records', () => {
  const id = crypto.randomUUID()
  const plan = parseInterviewPlan(input)
  const rows = planRecords(plan, id, '2026-12-14T00:00:00.000Z')
  assert.equal(rows.notes[0].subjectId, rows.topics[0].id)
  assert.equal(rows.tasks[0].due, '')
  assert.equal(rows.events[0].allDay, true)
  assert.equal(rows.todoCards[0].items[0].title, 'Implement a cache')
  assert.deepEqual(rows, planRecords(plan, id, '2026-12-14T00:00:00.000Z'))
  const quiz = schemas.quizzes.parse(JSON.parse(JSON.stringify(rows.quizzes[0])))
  assert.equal(quiz.questions[0].explanation, 'Map defines a contract for key-value pairs.')
  const { explanation, ...legacyQuestion } = quiz.questions[0]
  assert.equal(schemas.quizzes.parse({ ...quiz, questions: [legacyQuestion] }).questions[0].explanation, undefined)
  assert.throws(() => parseInterviewPlan({ ...input, notes: [{ ...input.notes[0], topic: 'unknown' }] }))
  assert.throws(() => parseInterviewPlan({ ...input, materials: [{ title: 'Bad', url: 'javascript:alert(1)' }] }))
  assert.throws(() => parseInterviewPlan({ ...input, events: [{ title: 'Bad date', date: '2027-02-30' }] }))
  assert.throws(() => parseInterviewPlan({ ...input, jobDescription: 'Do not store the source job post' }))
})

test('MCP stages an idempotent draft without writing study records, and local-review APIs enforce ownership', async () => {
  const { sql, env } = database()
  assert.equal(sql.prepare("SELECT all_workspaces FROM mcp_grants WHERE id = 'grant'").get()?.all_workspaces, 0)
  const server = registerConnectorTools(env, { owner: 'owner', grantId: 'grant' }, { workspace_id: null, all_workspaces: 0 })
  const client = new Client({ name: 'connector-contract-test', version: '1.0.0' })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  try {
    assert.ok((await client.listTools()).tools.some(tool => tool.name === 'submit_interview_plan_draft'))
    const requestId = crypto.randomUUID()
    const submit = (plan: unknown) => client.callTool({ name: 'submit_interview_plan_draft', arguments: { requestId, plan } })
    assert.equal((await submit(input)).isError, false)
    assert.equal((await submit(input)).isError, false)
    assert.equal((await submit({ ...input, workspace: { kind: 'existing', id: 'ungranted' } })).isError, true)
    assert.equal(sql.prepare('SELECT count(*) as n FROM interview_drafts').get()?.n, 1)
    assert.equal(sql.prepare('SELECT count(*) as n FROM sync_records').get()?.n, 0)

    const fakeAuth = (() => ({ api: { getSession: async ({ headers }: { headers: Headers }) =>
      headers.get('Cookie') === 'other' ? { user: { id: 'other' } } : { user: { id: 'owner' } },
    } })) as unknown as typeof authentication
    const routes = connectorRoutes(fakeAuth)
    function request(path: string, account = 'owner', body?: unknown, origin = env.APP_ORIGIN) {
      return routes.request('https://study.example.org' + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'X-StudyPilot-Account': account, Cookie: account, Origin: origin, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body) || undefined,
      }, env)
    }
    assert.equal((await request('/' + requestId, 'other')).status, 404)
    assert.equal((await request('/' + requestId)).status, 200)
    const device = crypto.randomUUID()
    assert.equal((await request('/' + requestId + '/claim', 'owner', { device }, 'https://other.example.org')).status, 403)
    assert.equal((await request('/' + requestId + '/claim', 'owner', { device })).status, 204)
    assert.equal((await request('/' + requestId + '/claim', 'owner', { device: crypto.randomUUID() })).status, 409)
    assert.equal((await request('/' + requestId + '/finish', 'owner', { device })).status, 204)
    assert.equal((await request('/' + requestId + '/finish', 'owner', { device })).status, 204)
    assert.equal(sql.prepare('SELECT payload FROM interview_drafts').get()?.payload, null)
  } finally {
    await client.close()
    await server.close()
    sql.close()
  }
})

test('protects Streamable HTTP and advertises RFC 9728 metadata', async () => {
  const { env, sql } = database()
  const ctx = {} as ExecutionContext
  try {
    const path = env.APP_ORIGIN + '/api/mcp'
    const unauthorized = await dispatchConnector(new Request(path), env, ctx)
    assert.equal(unauthorized?.status, 401)
    assert.match(unauthorized?.headers.get('WWW-Authenticate') ?? '', /oauth-protected-resource/)
    const meta = await dispatchConnector(new Request(env.APP_ORIGIN + '/.well-known/oauth-protected-resource/api/mcp'), env, ctx)
    assert.equal((await meta?.json() as { resource: string }).resource, path)
    assert.equal((await dispatchConnector(new Request(path), { ...env, MCP_ENABLED: 'false' }, ctx))?.status, 503)

    const authenticated = {
      ...env,
      MCP_AUTH: { validateToken: async (resource: string, token: string) => token === 'test-token' ? {
        props: { owner: 'owner', grantId: 'grant' }, audience: resource,
        expiresAt: Math.floor(Date.now() / 1000) + 60, scope: ['study:propose'], userId: 'owner', clientId: 'test',
      } : null } as ConnectorBindings['MCP_AUTH'],
    }
    const list = () => dispatchConnector(new Request(path, {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token', Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    }), authenticated, ctx)
    const listed = await list()
    assert.equal(listed?.status, 200)
    const payload = await listed?.json() as { result: { tools: { name: string }[] } }
    assert.ok(payload.result.tools.some(tool => tool.name === 'submit_interview_plan_draft'))
    sql.exec("UPDATE mcp_grants SET revoked_at = 1 WHERE id = 'grant'")
    assert.equal((await list())?.status, 401)
  } finally { sql.close() }
})
