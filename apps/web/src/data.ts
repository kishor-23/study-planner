import Dexie, { type EntityTable } from 'dexie'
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
  file?: File
}

export interface Question {
  prompt: string
  options: string[]
  answer: number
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

export const sampleWorkspaceId = 'sample-mca-semester-1'
export const defaultWorkspace: Workspace = { id: 'personal', name: 'Personal study', category: '' }

export const db = new Dexie('StudyPilot') as Dexie & {
  workspaces: EntityTable<Workspace, 'id'>
  decks: EntityTable<Deck, 'id'>
  flashcards: EntityTable<Flashcard, 'id'>
  materials: EntityTable<Material, 'id'>
  quizzes: EntityTable<Quiz, 'id'>
  attempts: EntityTable<Attempt, 'id'>
  subjects: EntityTable<Subject, 'id'>
  tasks: EntityTable<Task, 'id'>
  events: EntityTable<StudyEvent, 'id'>
}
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
db.on('populate', () => db.workspaces.add(defaultWorkspace))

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
