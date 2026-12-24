import Dexie from 'dexie'
import { write, legacyMcaWorkspaceId, type StudyDb } from '../data'
import databaseQuestions from './database-technology.json'
import osQuestions from './operating-system.json'

const studyPacks = [
  {
    code: 'V26PCA102', title: 'Operating System', questions: osQuestions,
    cards: [
      { front: 'What does an operating system do?', back: 'It manages hardware resources such as the CPU, memory, and I/O devices, and provides services that applications use to access them.' },
      { front: 'How does multiprogramming keep the CPU busy?', back: 'When one program waits for I/O, the operating system can give the CPU to another ready program.' },
      { front: 'What is the difference between a program and a process?', back: 'A program is a set of instructions. A process is a running instance of a program with its own execution state and resources.' },
      { front: 'What does the CPU scheduler select?', back: 'It selects a process or thread from the ready queue to run on a CPU.' },
      { front: 'What does POSIX fork() return on success?', back: 'It returns 0 in the new child process and the child’s process ID in the parent. Both resume after the fork() call.' },
    ],
  },
  {
    code: 'V26PCA103', title: 'Database Technology', questions: databaseQuestions,
    cards: [
      { front: 'What is the purpose of a database management system (DBMS)?', back: 'A DBMS lets users and applications define, store, query, and update data while enforcing rules such as access controls and integrity constraints.' },
      { front: 'How does the relational model organize data?', back: 'It represents data as relations (tables) made up of tuples (rows) and attributes (columns). Keys identify rows and can link tables.' },
      { front: 'In the relational model, what are a relation, tuple, and attribute?', back: 'A relation corresponds to a table, a tuple to a row, and an attribute to a named column.' },
      { front: 'What is the difference between a database schema and a database instance?', back: 'The schema defines the structure and constraints of the database. The instance is the data stored in it at a particular time.' },
      { front: 'Why are SQL, relational algebra, and relational calculus used with relational databases?', back: 'All three express queries on relations. SQL is a practical language, relational algebra combines operations on relations, and relational calculus describes the conditions results must satisfy.' },
    ],
  },
]

// Fingerprints of the original bundled papers. Customized materials are kept.
const retiredPaperHashes: Record<string, string> = {
  V26PCA102: 'f54f6bd5c7ed2469d13fecf737a00e864b53237dcd4fd6b37a1d126a19ab1429',
  V26PCA103: '4cde8f7bbf66f5bdd3a47f8621a23dd997f1de5061927aea90c8e4d7f3e73739',
}

async function removeRetiredMaterials(db: StudyDb) {
  for (const { code, title } of studyPacks) {
    const subjectId = legacyMcaWorkspaceId + ':' + code
    const id = subjectId + ':material'
    const material = await db.materials.get(id)
    if (!material || material.workspaceId !== legacyMcaWorkspaceId || material.subjectId !== subjectId ||
      material.title !== title + ' question paper' || material.file || material.url) continue

    const digest = await Dexie.waitFor(crypto.subtle.digest('SHA-256', new TextEncoder().encode(material.text)))
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    if (hash !== retiredPaperHashes[code]) continue

    await db.quizzes.where('workspaceId').equals(legacyMcaWorkspaceId)
      .filter(quiz => quiz.materialId === id).modify({ materialId: '' })
    await db.materials.delete(id)
  }
}

function sampleCardId(code: string, index: number) {
  return legacyMcaWorkspaceId + ':' + code + ':card:' + index
}

export async function refreshMcaSample(db: StudyDb) {
  await write(db, ['flashcards', 'materials', 'quizzes'], async () => {
    await removeRetiredMaterials(db)
    for (const pack of studyPacks) {
      for (const [index, content] of pack.cards.entries()) {
        const id = sampleCardId(pack.code, index)
        const card = await db.flashcards.get(id)
        const old = pack.questions[index]
        if (card?.deckId === legacyMcaWorkspaceId + ':' + pack.code + ':deck' &&
          card.front === old.prompt && card.back === old.options[old.answer]) {
          await db.flashcards.update(id, content)
        }
      }
    }
  })
}
