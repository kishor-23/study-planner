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
    options: ['It must be sorted', 'It must have an even length', 'It must contain every integer', 'Its values must be unique'],
    answer: 0,
    explanation: 'Binary search uses the ordering to decide which half to discard.',
  },
  {
    prompt: 'How many entries does linear search check in the worst case for a list of 10 entries?',
    options: ['1', '5', '10', '20'],
    answer: 2,
    explanation: 'If the target is last or absent, linear search checks every entry.',
  },
]

export async function loadCs50Sample(db: StudyDb) {
  const workspaceId = sampleWorkspaceId
  const id = (key: string) => workspaceId + ':' + key
  const today = new Date()
  const timestamp = today.toISOString()
  const day = (offset: number) => dateKey(shiftDate(today, offset))
  const algorithmId = id('algorithms')
  const deckId = id('algorithms:deck')

  await write(db, ['workspaces', 'subjects', 'tasks', 'events', 'materials', 'quizzes', 'decks', 'flashcards', 'notes', 'todoCards'], async () => {
    if (await db.workspaces.get(workspaceId)) return
    await db.workspaces.add({ id: workspaceId, name: 'Computer Science Starter · OSSU-inspired', category: 'Sample workspace' })
    await db.subjects.bulkAdd(topics.map(({ key, name }, index) => ({
      id: id(key), workspaceId, name, color: colors[index % colors.length],
    })))
    await db.tasks.bulkAdd(topics.map(({ key, task }, index) => ({
      id: id(key + ':practice'), workspaceId, subjectId: id(key), title: task,
      due: day(index),
    })))
    await db.events.bulkAdd(topics.map(({ key, name }, index) => ({
      id: id(key + ':session'), workspaceId, subjectId: id(key), title: name + ' practice session',
      start: day(index) + 'T17:00', end: day(index) + 'T17:30', allDay: false,
    })))
    await db.materials.bulkAdd([
      {
        id: id('ossu'), workspaceId, subjectId: '', title: 'OSSU computer science curriculum',
        text: 'Explore the Intro CS and Core CS sections to plan what to study next.',
        url: 'https://github.com/ossu/computer-science', updatedAt: timestamp,
      },
      {
        id: id('course'), workspaceId, subjectId: '', title: 'Harvard CS50x course website',
        text: 'Lectures and exercises for introductory computer science.',
        url: 'https://cs50.harvard.edu/x/', updatedAt: timestamp,
      },
    ])
    await db.notes.add({
      id: id('algorithms:note'), workspaceId, subjectId: algorithmId, title: 'Linear search and binary search',
      body: '## When to use each search\n\nLinear search checks items one at a time. Binary search halves the search range at each step and requires sorted input.\n\n## Try it\n\nFind 7 in [1, 3, 5, 7, 9] using each method. Write down the items you checked.',
      tags: ['Algorithms'], pinned: true, createdAt: timestamp, updatedAt: timestamp,
      materialIds: [id('ossu')], taskIds: [id('algorithms:practice')],
    })
    await db.todoCards.add({
      id: id('first-week:checklist'), workspaceId, title: 'First week study checklist', color: 'mint', tag: 'Study',
      items: ['Browse the OSSU Intro CS roadmap', 'Open the first practice task', 'Review the algorithms note', 'Take the searching quiz']
        .map((title, index) => ({ id: id('checklist:' + index), title })),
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
