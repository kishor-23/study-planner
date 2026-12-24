import { createEmptyCard } from 'ts-fsrs'
import { colors, dateKey, sampleWorkspaceId, shiftDate, write, type Question, type StudyDb } from '../data'

const topics = [
  { key: 'scratch', name: 'Problem solving with Scratch', task: 'Build a Scratch animation using a loop' },
  { key: 'c', name: 'Programming in C', task: 'Read a number and print whether it is even' },
  { key: 'algorithms', name: 'Algorithms', task: 'Compare linear search and binary search' },
  { key: 'python', name: 'Python', task: 'Count how often each word appears in a sentence' },
  { key: 'sql', name: 'SQL', task: 'Write a SELECT query with a WHERE filter' },
]

const questions: Question[] = [
  {
    prompt: 'What must be true of a list before binary search can be used?',
    options: ['It must be sorted', 'It must have an even length', 'It must contain every integer'],
    answer: 0,
    explanation: 'Binary search uses the ordering to decide which half to discard.',
  },
  {
    prompt: 'How many entries does linear search check in the worst case for a list of 10 entries?',
    options: ['1', '5', '10'],
    answer: 2,
    explanation: 'If the target is last or absent, linear search checks every entry.',
  },
]

export async function loadCs50Sample(db: StudyDb) {
  const workspaceId = sampleWorkspaceId
  const id = (key: string) => workspaceId + ':' + key
  const today = new Date()
  const sessionDate = dateKey(shiftDate(today, 2))
  const algorithmId = id('algorithms')
  const deckId = id('algorithms:deck')

  await write(db, ['workspaces', 'subjects', 'tasks', 'events', 'materials', 'quizzes', 'decks', 'flashcards'], async () => {
    if (await db.workspaces.get(workspaceId)) return
    await db.workspaces.add({ id: workspaceId, name: 'CS50 · Introduction to Computer Science', category: 'Sample workspace' })
    await db.subjects.bulkAdd(topics.map(({ key, name }, index) => ({
      id: id(key), workspaceId, name, color: colors[index % colors.length],
    })))
    await db.tasks.bulkAdd(topics.map(({ key, task }, index) => ({
      id: id(key + ':practice'), workspaceId, subjectId: id(key), title: task,
      due: dateKey(shiftDate(today, index)),
    })))
    await db.events.add({
      id: id('algorithms:session'), workspaceId, subjectId: algorithmId, title: 'Algorithms practice session',
      start: sessionDate + 'T17:00', end: sessionDate + 'T17:30', allDay: false,
    })
    await db.materials.add({
      id: id('course'), workspaceId, subjectId: '', title: 'Harvard CS50x course website',
      text: 'Lectures and exercises for introductory computer science.',
      url: 'https://cs50.harvard.edu/x/', updatedAt: today.toISOString(),
    })
    await db.quizzes.add({
      id: id('algorithms:quiz'), workspaceId, subjectId: algorithmId, materialId: '',
      title: 'Searching algorithms practice', questions,
    })
    await db.decks.add({ id: deckId, workspaceId, subjectId: algorithmId, title: 'Algorithms review' })
    await db.flashcards.bulkAdd([
      { front: 'How does linear search find a target?', back: 'It checks entries one at a time until it finds the target or reaches the end.' },
      { front: 'How does binary search narrow the search?', back: 'It compares the target with the middle entry and discards the half that cannot contain the target.' },
    ].map((card, index) => ({ id: id('algorithms:card:' + index), deckId, ...card, schedule: createEmptyCard() })))
  })
}
