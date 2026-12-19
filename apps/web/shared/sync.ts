import { z } from 'zod'

export const kinds = ['workspaces', 'subjects', 'materials', 'tasks', 'todos', 'todoCards', 'events', 'quizzes', 'decks', 'flashcards', 'attempts'] as const
export type Kind = typeof kinds[number]
const id = z.string().regex(/^[a-zA-Z0-9:_-]{1,128}$/)
const optionalId = id.or(z.literal(''))
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const stamp = z.iso.datetime()
const wallTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
const label = z.string().min(1).max(120)
const text = z.string().max(200_000)
export const materialUrl = z.string().max(2048).url({ protocol: /^https?$/ })
const question = z.strictObject({
  prompt: text.min(1),
  options: z.array(text.min(1)).length(4),
  answer: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(1).max(1200).optional(),
})
const inWorkspace = { id, workspaceId: id, subjectId: optionalId }
export const todoColors = ['pink', 'blue', 'peach', 'mint', 'lavender', 'yellow'] as const
export const todoTags = ['Study', 'Revision', 'Health', 'Work', 'Ideas', 'General'] as const
export const todoItemLimit = 40
const todoItem = z.strictObject({ id, title: label, completedAt: stamp.optional() })
const todoCard = z.strictObject({
  id, workspaceId: id, title: label, color: z.enum(todoColors), tag: z.enum(todoTags),
  items: z.array(todoItem).max(todoItemLimit)
    .refine(items => new Set(items.map(item => item.id)).size === items.length),
})
export type TodoCard = z.infer<typeof todoCard>
export type TodoItem = z.infer<typeof todoItem>
export const schemas = {
  workspaces: z.strictObject({ id, name: label, category: z.string().max(80) }),
  subjects: z.strictObject({ id, workspaceId: id, name: label, color: z.string().regex(/^#[\da-fA-F]{6}$/) }),
  materials: z.strictObject({ ...inWorkspace, title: label, text, url: materialUrl.optional(), updatedAt: stamp }),
  tasks: z.strictObject({ ...inWorkspace, title: label, due: date.or(z.literal('')), completedAt: stamp.optional() }),
  todoCards: todoCard,
  todos: z.strictObject({ id, workspaceId: id, title: label, completedAt: stamp.optional() }),
  events: z.strictObject({ ...inWorkspace, title: label, start: date.or(wallTime), end: date.or(wallTime), allDay: z.boolean() })
    .refine(value => value.allDay ? date.safeParse(value.start).success && date.safeParse(value.end).success && value.end >= value.start
      : wallTime.safeParse(value.start).success && wallTime.safeParse(value.end).success && value.end > value.start),
  quizzes: z.strictObject({ ...inWorkspace, title: label, materialId: optionalId, questions: z.array(question).min(1).max(200) }),
  decks: z.strictObject({ ...inWorkspace, title: label }),
  flashcards: z.strictObject({ id, deckId: id, front: text.min(1), back: text.min(1), schedule: z.strictObject({
    due: stamp, stability: z.number(), difficulty: z.number(), elapsed_days: z.number().optional(), scheduled_days: z.number(),
    learning_steps: z.number().optional(), reps: z.number(), lapses: z.number(), state: z.number().int().min(0).max(3),
    last_review: stamp.optional(),
  }) }),
  attempts: z.strictObject({ id, quizId: id, completedAt: stamp, score: z.number().int().nonnegative(),
    total: z.number().int().positive() }).refine(value => value.score <= value.total),
}
const record = z.record(z.string(), z.unknown())
export type RecordData = z.infer<typeof record>
export const mutationBatch = z.strictObject({
  mutations: z.array(z.strictObject({
    mutationId: z.uuid(), kind: z.enum(kinds), id, base: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    value: record.nullable(),
  }).superRefine((mutation, context) => {
    if (mutation.value === null) return
    if (mutation.value.id !== mutation.id || !schemas[mutation.kind].safeParse(mutation.value).success ||
      new TextEncoder().encode(JSON.stringify(mutation.value)).length > 400_000) {
      context.addIssue({ code: 'custom', message: 'Invalid or oversized study record' })
    }
  })).min(1).max(20),
})
export type Mutation = z.infer<typeof mutationBatch>['mutations'][number]
export interface CloudRecord {
  kind: Kind
  id: string
  revision: number
  value: RecordData | null
}
export type PushResult =
  | { mutationId: string; status: 'saved'; revision: number }
  | { mutationId: string; status: 'conflict' | 'dependency'; record: CloudRecord }

export function recordKey(kind: Kind, id: string) {
  return kind + '/' + id
}
