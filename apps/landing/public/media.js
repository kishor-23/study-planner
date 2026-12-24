// Add the WebP's intrinsic dimensions after converting each supplied screenshot.
export const screenshots = {
  'dashboard': { width: 1920, height: 1140, alt: 'StudyPilot desktop dashboard with due tasks, focus timer and a pinned checklist' },
  'dashboard-mobile': { width: 615, height: 885, alt: 'StudyPilot mobile dashboard with due tasks, calendar and focus timer' },
  'todo': { width: 555, height: 770, alt: 'Pinned to-do checklist for a full-stack task tracker' },
  'calendar': { width: 627, height: 932, alt: 'Mobile StudyPilot calendar with scheduled study dates' },
  'materials': { width: 1920, height: 1140, alt: 'Study materials library with saved videos and links' },
  'quiz': { width: 1087, height: 792, alt: 'StudyPilot quiz with a SQL multiple-choice question' },
  'notes': { width: 1920, height: 1200, alt: 'StudyPilot notes reader with a Java outline and formatted comparison table' },
}

// Fill in the confirmed Vimeo offsets in seconds. Chapters without offsets stay hidden.
export const chapters = [
  ['Dashboard', null],
  ['To-do', null],
  ['Focus', null],
  ['Materials', null],
  ['Quizzes and flashcards', null],
  ['Notes', null],
  ['AI connector', null],
]
