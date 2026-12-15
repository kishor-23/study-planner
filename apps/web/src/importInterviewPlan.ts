import { createEmptyCard } from 'ts-fsrs'
import { planRecords, type InterviewPlan } from '../shared/interviewPlan'
import { write, type StudyDb } from './data'

export function draftDevice(db: StudyDb) {
  return db.transaction('rw', db.syncMeta, async () => {
    const key = 'interview-draft-device'
    const existing = await db.syncMeta.get(key)
    if (typeof existing?.value === 'string') return existing.value
    const device = crypto.randomUUID()
    await db.syncMeta.add({ key, value: device })
    return device
  })
}

export function importInterviewPlan(db: StudyDb, id: string, plan: InterviewPlan) {
  const createdAt = new Date()
  const records = planRecords(plan, id, createdAt.toISOString())
  return write(db, ['workspaces', 'subjects', 'notes', 'materials', 'tasks', 'events', 'todoCards', 'quizzes', 'decks', 'flashcards', 'syncMeta'], async () => {
    const receipt = 'interview-draft:' + id
    const previous = await db.syncMeta.get(receipt)
    if (typeof previous?.value === 'string') return previous.value
    if (records.workspace) await db.workspaces.add(records.workspace)
    else if (!await db.workspaces.get(records.workspaceId)) throw new Error('Sync the target workspace before applying this draft.')
    await db.subjects.bulkAdd(records.topics)
    await db.notes.bulkAdd(records.notes)
    await db.materials.bulkAdd(records.materials)
    await db.tasks.bulkAdd(records.tasks)
    await db.events.bulkAdd(records.events)
    await db.todoCards.bulkAdd(records.todoCards)
    await db.quizzes.bulkAdd(records.quizzes)
    await db.decks.bulkAdd(records.decks.map(row => row.deck))
    await db.flashcards.bulkAdd(records.decks.flatMap(row => row.cards.map(card => ({
      ...card, schedule: createEmptyCard(createdAt),
    }))))
    await db.syncMeta.add({ key: receipt, value: records.workspaceId })
    return records.workspaceId
  })
}
