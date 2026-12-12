import { createEmptyCard } from 'ts-fsrs'
import { colors, write, sampleWorkspaceId, type StudyDb, type StudyEvent, type Subject } from '../data'
import databaseNotes from './database-technology.txt?raw'
import databaseQuestions from './database-technology.json'
import osNotes from './operating-system.txt?raw'
import osQuestions from './operating-system.json'

const syllabus = [
  ['V26PCA101', 'Object Oriented Programming Using Java', '2027-01-09'],
  ['V26PCA102', 'Operating System', '2027-01-10'],
  ['V26PCA103', 'Database Technology', '2027-01-23'],
  ['V26PCA104', 'Software Engineering', '2027-01-24'],
  ['V26PCA105', 'Advanced Database Technology Lab', ''],
  ['V26PCA106', 'Java Programming Lab', ''],
  ['V26PCA107', 'Career Advancement - I', ''],
] as const

const studyPacks = [
  { code: 'V26PCA102', title: 'Operating System', notes: osNotes, questions: osQuestions },
  { code: 'V26PCA103', title: 'Database Technology', notes: databaseNotes, questions: databaseQuestions },
]

export async function loadMcaSample(db: StudyDb) {
  const workspaceId = sampleWorkspaceId
  const identifier = (suffix: string) => workspaceId + ':' + suffix
  const subjects: Subject[] = syllabus.map(([code, name], index) => ({
    id: identifier(code), workspaceId, name, color: colors[index % colors.length],
  }))
  const exams: StudyEvent[] = syllabus.flatMap(([code, name, date]) => date ? [{
    id: identifier(code + ':exam'), workspaceId, title: name + ' exam',
    subjectId: identifier(code), start: date + 'T10:00', end: date + 'T12:30', allDay: false,
  }] : [])

  await write(db, ['workspaces', 'subjects', 'events', 'materials', 'quizzes', 'decks', 'flashcards'], async () => {
    if (await db.workspaces.get(workspaceId)) return
    await db.workspaces.add({ id: workspaceId, name: 'MCA · Semester 1', category: 'Exam preparation' })
    await db.subjects.bulkAdd(subjects)
    await db.events.bulkAdd(exams)
    const updatedAt = new Date().toISOString()
    for (const pack of studyPacks) {
      const subjectId = identifier(pack.code)
      const materialId = identifier(pack.code + ':material')
      const deckId = identifier(pack.code + ':deck')
      await db.materials.add({ id: materialId, workspaceId, subjectId, title: pack.title + ' question paper', text: pack.notes, updatedAt })
      await db.quizzes.add({ id: identifier(pack.code + ':quiz'), workspaceId, subjectId, materialId,
        title: pack.title + ' practice', questions: pack.questions })
      await db.decks.add({ id: deckId, workspaceId, subjectId, title: pack.title + ' review' })
      await db.flashcards.bulkAdd(pack.questions.slice(0, 5).map((question, index) => ({
        id: identifier(pack.code + ':card:' + index), deckId, front: question.prompt,
        back: question.options[question.answer], schedule: createEmptyCard(),
      })))
    }
  })
}
