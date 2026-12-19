import { z } from 'zod'
import { materialUrl, schemas, todoColors, todoTags } from './sync'

const title = z.string().trim().min(1).max(120)
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,32}$/)
const id = z.string().regex(/^[a-zA-Z0-9:_-]{1,128}$/)
const named = { title, topic: key.optional() }
const date = z.iso.date()
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)

export const planSections = ['topics', 'notes', 'materials', 'tasks', 'events', 'todoCards', 'quizzes', 'decks'] as const
export const interviewPlan = z.strictObject({
  workspace: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('new'), name: title }),
    z.strictObject({ kind: z.literal('existing'), id }),
  ]),
  topics: z.array(z.strictObject({ key, name: title })).max(10).default([]),
  notes: z.array(z.strictObject({ ...named, markdown: z.string().trim().min(1).max(12000) })).max(12).default([]),
  materials: z.array(z.strictObject({ ...named, url: materialUrl })).max(24).default([]),
  tasks: z.array(z.strictObject({ ...named, due: date.optional() })).max(30).default([]),
  events: z.array(z.strictObject({ ...named, date, start: time.optional(), end: time.optional() }).refine(event =>
    (!event.start && !event.end) || Boolean(event.start && event.end && event.start < event.end),
  'Provide both times, with the end after the start.')).max(12).default([]),
  todoCards: z.array(z.strictObject({
    title, items: z.array(title).min(1).max(20), color: z.enum(todoColors).default('lavender'),
    tag: z.enum(todoTags).default('Study'),
  })).max(8).default([]),
  quizzes: z.array(z.strictObject({
    ...named, questions: z.array(z.strictObject({
      prompt: z.string().trim().min(1).max(800),
      options: z.array(z.string().trim().min(1).max(240)).length(4)
        .refine(options => new Set(options.map(option => option.toLowerCase())).size === 4),
      answer: z.number().int().min(0).max(3),
      explanation: z.string().trim().min(1).max(1200).optional(),
    })).min(1).max(15),
  })).max(8).default([]),
  decks: z.array(z.strictObject({
    ...named, cards: z.array(z.strictObject({
      front: z.string().trim().min(1).max(800), back: z.string().trim().min(1).max(1200),
    })).min(1).max(24),
  })).max(8).default([]),
}).superRefine((plan, context) => {
  const keys = new Set(plan.topics.map(topic => topic.key))
  if (keys.size !== plan.topics.length) context.addIssue({ code: 'custom', path: ['topics'], message: 'Topic keys must be unique.' })
  if (!planSections.some(section => plan[section].length)) context.addIssue({ code: 'custom', message: 'Add at least one study record.' })
  for (const section of ['notes', 'materials', 'tasks', 'events', 'quizzes', 'decks'] as const) {
    plan[section].forEach((row, index) => {
      if (row.topic && !keys.has(row.topic)) context.addIssue({
        code: 'custom', path: [section, index, 'topic'], message: 'Reference a topic key declared in this draft.',
      })
    })
  }
})

export type InterviewPlan = z.infer<typeof interviewPlan>
export const draftId = z.uuid()
export const draftLimit = 96_000
export function parseInterviewPlan(input: unknown): InterviewPlan {
  const plan = interviewPlan.parse(input)
  if (new TextEncoder().encode(JSON.stringify(plan)).byteLength > draftLimit) throw new Error('The plan is too large. Split it into smaller drafts.')
  return plan
}

export function planRecords(plan: InterviewPlan, draft: string, stamp: string) {
  const stampId = (section: string, index: number) => `${draft}:${section}:${index}`
  const workspaceId = plan.workspace.kind === 'existing' ? plan.workspace.id : stampId('workspace', 0)
  const workspace = plan.workspace.kind === 'new' ? schemas.workspaces.parse({
    id: workspaceId, name: plan.workspace.name, category: 'Interview preparation',
  }) : undefined
  const topics = plan.topics.map(({ name }, index) => ({
    id: stampId('topic', index), workspaceId, name, color: '#7055db',
  }))
  const scope = (key?: string) => ({
    workspaceId, subjectId: key ? topics[plan.topics.findIndex(topic => topic.key === key)].id : '',
  })
  return {
    workspaceId, workspace, topics,
    notes: plan.notes.map((row, i) => ({
      ...scope(row.topic), id: stampId('note', i), title: row.title, body: row.markdown,
      tags: [], pinned: false, createdAt: stamp, updatedAt: stamp,
    })),
    materials: plan.materials.map((row, i) => schemas.materials.parse({
      ...scope(row.topic), id: stampId('material', i), title: row.title, text: '', url: row.url, updatedAt: stamp,
    })),
    tasks: plan.tasks.map((row, i) => schemas.tasks.parse({
      ...scope(row.topic), id: stampId('task', i), title: row.title, due: row.due ?? '',
    })),
    events: plan.events.map((row, i) => schemas.events.parse({
      ...scope(row.topic), id: stampId('event', i), title: row.title, allDay: !row.start,
      start: row.start ? row.date + 'T' + row.start : row.date,
      end: row.end ? row.date + 'T' + row.end : row.date,
    })),
    todoCards: plan.todoCards.map((row, i) => schemas.todoCards.parse({
      id: stampId('todo', i), workspaceId, title: row.title, tag: row.tag, color: row.color,
      items: row.items.map((title, j) => ({ id: stampId('item-' + i, j), title })),
    })),
    quizzes: plan.quizzes.map((row, i) => schemas.quizzes.parse({
      ...scope(row.topic), id: stampId('quiz', i), title: row.title, materialId: '', questions: row.questions,
    })),
    decks: plan.decks.map((row, i) => ({
      deck: schemas.decks.parse({ ...scope(row.topic), id: stampId('deck', i), title: row.title }),
      cards: row.cards.map((card, j) => ({ ...card, id: stampId('card-' + i, j), deckId: stampId('deck', i) })),
    })),
  }
}
