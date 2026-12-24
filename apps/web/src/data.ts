import Dexie, { type EntityTable, type Transaction } from 'dexie'
import { kinds, recordKey, type CloudRecord, type Kind, type Mutation, type TodoCard } from '../shared/sync'
import type { Card } from 'ts-fsrs'

export interface Subject {
  workspaceId: string
  id: string
  name: string
  color: string
}
export interface Task {
  workspaceId: string
  id: string
  title: string
  subjectId: string
  due: string
  completedAt?: string
}
export interface Todo {
  id: string
  workspaceId: string
  title: string
  completedAt?: string
}
export interface StudyEvent {
  workspaceId: string
  id: string
  title: string
  subjectId: string
  start: string
  end: string
  allDay: boolean
}

export interface Material {
  workspaceId: string
  id: string
  title: string
  subjectId: string
  text: string
  updatedAt: string
  url?: string
  file?: File
}

export interface Question {
  prompt: string
  options: string[]
  answer: number
  explanation?: string
}

export interface Quiz {
  workspaceId: string
  id: string
  title: string
  subjectId: string
  materialId: string
  questions: Question[]
}

export interface Attempt {
  id: string
  quizId: string
  completedAt: string
  score: number
  total: number
}

export interface Deck {
  workspaceId: string
  id: string
  title: string
  subjectId: string
}

export interface Flashcard {
  id: string
  deckId: string
  front: string
  back: string
  schedule: Card
}

export interface Workspace {
  id: string
  name: string
  category: string
}

export const legacyMcaWorkspaceId = 'sample-mca-semester-1'
export const sampleWorkspaceId = 'sample-cs-starter'
export const defaultWorkspace: Workspace = { id: 'personal', name: 'Personal study', category: '' }

export interface Note {
  id: string
  workspaceId: string
  subjectId: string
  title: string
  body: string
  tags: string[]
  pinned: boolean
  createdAt: string
  updatedAt: string
  materialIds?: string[]
  taskIds?: string[]
}

export interface PendingChange {
  key: string
  kind: Kind
  id: string
  token: string
  flight?: Mutation
  conflict?: CloudRecord
  blocked?: boolean
}

export type StudyDb = Dexie & {
  pending: EntityTable<PendingChange, 'key'>
  revisions: EntityTable<{ key: string; revision: number }, 'key'>
  syncMeta: EntityTable<{ key: string; value: number | boolean | string }, 'key'>
  workspaces: EntityTable<Workspace, 'id'>
  decks: EntityTable<Deck, 'id'>
  flashcards: EntityTable<Flashcard, 'id'>
  materials: EntityTable<Material, 'id'>
  notes: EntityTable<Note, 'id'>
  quizzes: EntityTable<Quiz, 'id'>
  attempts: EntityTable<Attempt, 'id'>
  subjects: EntityTable<Subject, 'id'>
  tasks: EntityTable<Task, 'id'>
  todos: EntityTable<Todo, 'id'>
  todoCards: EntityTable<TodoCard, 'id'>
  events: EntityTable<StudyEvent, 'id'>
}
const tracked = new WeakSet<Transaction>()

function queue(transaction: Transaction, kind: Kind, rawId: unknown) {
  if (!tracked.has(transaction) || typeof rawId !== 'string') return
  const id = rawId
  const key = recordKey(kind, id)
  const pending = transaction.table<PendingChange, string>('pending')
  void pending.get(key).then(previous => pending.put({
    ...previous, key, kind, id, token: crypto.randomUUID(), blocked: false,
  })).catch(() => transaction.abort())
}

export function openStudyDb(name: string): StudyDb {
  const db = new Dexie(name) as StudyDb
  db.version(1).stores({ subjects: 'id', tasks: 'id', events: 'id' })

  db.version(2).stores({ materials: 'id', quizzes: 'id', attempts: 'id, quizId' })

  db.version(3).stores({ decks: 'id', flashcards: 'id, deckId' })

  const scopedTables = ['subjects', 'tasks', 'events', 'materials', 'quizzes', 'decks'] as const
  db.version(4).stores({
    workspaces: 'id',
    subjects: 'id, workspaceId', tasks: 'id, workspaceId', events: 'id, workspaceId',
    materials: 'id, workspaceId', quizzes: 'id, workspaceId', decks: 'id, workspaceId',
  }).upgrade(async transaction => {
    await transaction.table('workspaces').add(defaultWorkspace)
    for (const table of scopedTables) {
      await transaction.table(table).toCollection().modify({ workspaceId: defaultWorkspace.id })
    }
  })
  db.version(5).stores({ pending: 'key', revisions: 'key', syncMeta: 'key' })
  db.version(6).stores({ notes: 'id, workspaceId' })
  db.version(7).stores({ todos: 'id, workspaceId' }).upgrade(async transaction => {
    // Earlier clients skipped to-do records. Replay cloud changes after upgrading.
    await transaction.table('syncMeta').delete('cursor')
  })
  db.version(8).stores({ todoCards: 'id, workspaceId' }).upgrade(async transaction => {
    await transaction.table('syncMeta').delete('cursor')
  })
  if (name === 'StudyPilot') db.on('populate', () => db.workspaces.add(defaultWorkspace))
  else {
    for (const kind of kinds) {
      const table = db.table(kind)
      table.hook('creating', (id, _, transaction) => queue(transaction, kind, id))
      table.hook('updating', (_, id, __, transaction) => queue(transaction, kind, id))
      table.hook('deleting', (id, _, transaction) => queue(transaction, kind, id))
    }
  }
  return db
}

export const guestDb = openStudyDb('StudyPilot')

export function write<T>(db: StudyDb, tables: (Kind | 'notes' | 'syncMeta')[], action: () => Promise<T>): Promise<T> {
  return db.transaction('rw', [...tables.map(table => db.table(table)), db.pending], transaction => {
    tracked.add(transaction)
    return action()
  })
}

export function deleteWorkspace(db: StudyDb, id: string) {
  return write(db, [...kinds, 'notes'], async () => {
    const next = await db.workspaces.where('id').notEqual(id).first()
    if (!next) return undefined

    const deckIds = await db.decks.where('workspaceId').equals(id).primaryKeys()
    const quizIds = await db.quizzes.where('workspaceId').equals(id).primaryKeys()
    if (deckIds.length) await db.flashcards.where('deckId').anyOf(deckIds).delete()
    if (quizIds.length) await db.attempts.where('quizId').anyOf(quizIds).delete()
    await db.decks.where('workspaceId').equals(id).delete()
    await db.quizzes.where('workspaceId').equals(id).delete()
    await db.materials.where('workspaceId').equals(id).delete()
    await db.tasks.where('workspaceId').equals(id).delete()
    await db.todos.where('workspaceId').equals(id).delete()
    await db.todoCards.where('workspaceId').equals(id).delete()
    await db.events.where('workspaceId').equals(id).delete()
    await db.subjects.where('workspaceId').equals(id).delete()
    await db.notes.where('workspaceId').equals(id).delete()
    await db.workspaces.delete(id)
    return next.id
  })
}

export const colors = ['#7055db', '#14816b', '#bc5b26', '#3269ba', '#c33b79']

export function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-')
}

export function shiftDate(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export function shortDate(value: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(value.length === 10 ? value + 'T00:00' : value))
}
