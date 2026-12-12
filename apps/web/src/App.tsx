import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, BarChart3, BookOpen, Brain, CalendarDays, Check, ChevronDown, CircleCheck, ClipboardList, Layers, LayoutDashboard, Library, Ellipsis, Plus, WifiOff, X } from 'lucide-react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import listPlugin from '@fullcalendar/list'
import interactionPlugin from '@fullcalendar/interaction'
import { dateKey, write, defaultWorkspace, sampleWorkspaceId, shiftDate, shortDate, type StudyEvent, type Subject, type Task, type Workspace } from './data'
import { AccountControls } from './AccountShell'
import { useStudyDb } from './StudyStorage'
import Materials from './Materials'
import Quizzes from './Quizzes'
import Flashcards from './Flashcards'
import ThemePicker from './ThemePicker'
import WorkspacePicker from './WorkspacePicker'
import Editor, { type Draft } from './Editor'

const navigation = [
  { label: 'Workspace', items: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'subjects', label: 'Subjects', icon: Library },
    { id: 'tasks', label: 'Tasks', icon: ClipboardList },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  ] },
  { label: 'Learning', items: [
    { id: 'quizzes', label: 'Quizzes', icon: Brain },
    { id: 'flashcards', label: 'Flashcards', icon: Layers },
  ] },
  { label: 'Knowledge', items: [
    { id: 'materials', label: 'Study materials', icon: BookOpen },
  ] },
] as const
const pages = navigation.flatMap(group => [...group.items])
type Page = typeof pages[number]['id']
const mobileTabs = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', icon: ClipboardList },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'quizzes', label: 'Quizzes', icon: Brain },
  { id: 'flashcards', label: 'Cards', icon: Layers },
] as const
const mobileLayout = '(max-width: 760px)'
const filters = ['Today', 'Upcoming', 'Completed'] as const

function activePage(): Page {
  return pages.find(page => '#' + page.id === location.hash)?.id ?? 'dashboard'
}

function SubjectTag({ subject }: { subject?: Subject }) {
  if (!subject) return null
  return <span className="subject" style={{ '--subject-color': subject.color } as CSSProperties}>{subject.name}</span>
}

export default function App() {
  const db = useStudyDb()
  const [workspaceId, setWorkspaceId] = useState(() => {
    try { return localStorage.getItem(db.name === 'StudyPilot' ? 'studypilot-workspace' : db.name + ':workspace') ?? defaultWorkspace.id }
    catch { return defaultWorkspace.id }
  })
  const initialWorkspaceResolved = useRef(false)
  const savedWorkspaces = useLiveQuery(() => db.workspaces.toArray().catch(() => [defaultWorkspace]), [db])
  const workspaces = savedWorkspaces ?? [defaultWorkspace]
  const active = workspaces.find(workspace => workspace.id === workspaceId) ?? workspaces[0] ?? defaultWorkspace

  useEffect(() => {
    if (initialWorkspaceResolved.current || !savedWorkspaces?.length) return
    initialWorkspaceResolved.current = true
    if (active.id !== workspaceId) setWorkspaceId(active.id)
  }, [savedWorkspaces, active.id, workspaceId])

  function select(id: string) {
    setWorkspaceId(id)
    try { localStorage.setItem(db.name === 'StudyPilot' ? 'studypilot-workspace' : db.name + ':workspace', id) }
    catch { /* Switching still works for the current session. */ }
  }

  return <StudyWorkspace key={active.id} active={active} workspaces={workspaces} select={select} />
}

function StudyWorkspace({ active, workspaces, select }: {
  active: Workspace; workspaces: Workspace[]; select: (id: string) => void
}) {
  const db = useStudyDb()
  const workspaceId = active.id
  const [mobile, setMobile] = useState(() => matchMedia(mobileLayout).matches)
  const more = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState(activePage)
  const [draft, setDraft] = useState<Draft>()
  const [filter, setFilter] = useState<typeof filters[number]>('Today')
  const [online, setOnline] = useState(navigator.onLine)
  const [message, setMessage] = useState('')
  const [sampleBusy, setSampleBusy] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const data = useLiveQuery(async () => {
    try {
      return await db.transaction('r', db.subjects, db.tasks, db.events, async () => ({
        subjects: await db.subjects.where('workspaceId').equals(workspaceId).toArray(), tasks: await db.tasks.where('workspaceId').equals(workspaceId).toArray(), events: await db.events.where('workspaceId').equals(workspaceId).toArray(),
      }))
    } catch {
      setStorageError(true)
      return undefined
    }
  }, [])
  const { subjects = [], tasks = [], events = [] } = data ?? {}
  const getSubject = (id: string) => subjects.find(subject => subject.id === id)

  useEffect(() => {
    const updatePage = () => {
      setPage(activePage())
      more.current?.close()
      if (matchMedia(mobileLayout).matches) window.scrollTo(0, 0)
    }
    const updateOnline = () => setOnline(navigator.onLine)
    const media = matchMedia(mobileLayout)
    const updateLayout = () => {
      if (!media.matches) more.current?.close()
      setMobile(media.matches)
    }
    media.addEventListener('change', updateLayout)
    window.addEventListener('hashchange', updatePage)
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    return () => {
      media.removeEventListener('change', updateLayout)
      window.removeEventListener('hashchange', updatePage)
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
    }
  }, [])

  const today = new Date()
  const todayKey = dateKey(today)
  const weekStart = dateKey(shiftDate(today, -((today.getDay() + 6) % 7)))
  const weekEnd = dateKey(shiftDate(new Date(weekStart + 'T00:00'), 6))
  const dailyActivity = Array.from({ length: 7 }, (_, index) => {
    const day = dateKey(shiftDate(today, index - 6))
    const count = tasks.filter(task => task.completedAt && dateKey(new Date(task.completedAt)) === day).length
    return { day, count }
  })
  const chartMax = Math.max(1, ...dailyActivity.map(point => point.count))
  const pendingToday = tasks.filter(task => !task.completedAt && task.due && task.due <= todayKey)
  const upcomingEvents = events.filter(event => event.allDay ? event.end >= todayKey : new Date(event.end) >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
  const filteredTasks = tasks.filter(task => {
    if (filter === 'Completed') return Boolean(task.completedAt)
    if (filter === 'Today') return !task.completedAt && Boolean(task.due) && task.due <= todayKey
    return !task.completedAt && (!task.due || task.due > todayKey)
  }).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))

  async function toggleTask(task: Task) {
    try {
      await write(db, ['tasks'], () => db.tasks.update(task.id, current => {
        current.completedAt = current.completedAt ? undefined : new Date().toISOString()
      }))
    } catch {
      setMessage('Could not update the task. Try again.')
    }
  }

  function taskList(items: Task[], empty: string) {
    return items.length ? <ul className="item-list">
      {items.map(task => <li key={task.id}>
        <button className={'task-check' + (task.completedAt ? ' checked' : '')} aria-pressed={!!task.completedAt}
          aria-label={(task.completedAt ? 'Reopen ' : 'Complete ') + task.title} onClick={() => void toggleTask(task)}>
          {task.completedAt && <Check size={14} />}
        </button>
        <button className="item-main" onClick={() => setDraft({ kind: 'task', item: task })}>
          <strong>{task.title}</strong>
          <span className="item-meta"><SubjectTag subject={getSubject(task.subjectId)} />{task.due ? shortDate(task.due) : 'No due date'}</span>
        </button>
      </li>)}
    </ul> : <p className="empty">{empty}</p>
  }

  function scheduleItem(event: StudyEvent) {
    return <li key={event.id}>
      <span className="date-tile"><b>{shortDate(event.start, { day: 'numeric' })}</b>{shortDate(event.start, { month: 'short' })}</span>
      <button className="item-main" onClick={() => setDraft({ kind: 'event', item: event })}>
        <strong>{event.title}</strong>
        <span className="item-meta"><SubjectTag subject={getSubject(event.subjectId)} />
          {event.allDay ? 'All day' : shortDate(event.start, { hour: 'numeric', minute: '2-digit' })}</span>
      </button>
    </li>
  }

  const calendarEvents = [
    ...events.map(event => ({
      id: 'event:' + event.id, title: event.title, start: event.start, allDay: event.allDay,
      end: event.allDay ? dateKey(shiftDate(new Date(event.end + 'T00:00'), 1)) : event.end,
      color: getSubject(event.subjectId)?.color ?? '#7055db', interactive: true,
    })),
    ...tasks.filter(task => task.due).map(task => ({
      id: 'task:' + task.id, title: (task.completedAt ? '✓ ' : 'Due: ') + task.title,
      start: task.due, allDay: true, color: getSubject(task.subjectId)?.color ?? '#56627b', interactive: true,
    })),
  ]

  const workspaceControls = <WorkspacePicker active={active} workspaces={workspaces} select={id => {
    select(id)
    if (id !== active.id) more.current?.close()
  }} />
  const sections = (mobile ? navigation.map(group => ({
    ...group, items: group.items.filter(item => !mobileTabs.some(tab => tab.id === item.id)),
  })).filter(group => group.items.length) : navigation)
  const groupedLinks = <nav className="grouped-navigation" aria-label={mobile ? 'More destinations' : 'Main navigation'}>
    {sections.map(group => <div className="nav-group" key={group.label}>
      <p>{group.label}</p>
      {group.items.map(({ id, label, icon: Icon }) => <a key={id} href={'#' + id}
        onClick={() => more.current?.close()} aria-current={id === page ? 'page' : undefined}>
        <Icon size={17} />{label}
      </a>)}
    </div>)}
  </nav>

  return <>
    <a className="skip" href="#content" onClick={event => {
      event.preventDefault()
      document.getElementById('content')?.focus()
    }}>Skip to content</a>
    {mobile ? <>
      <header className="app-header">
        <a href="#dashboard" className="brand"><span><Library size={17} /></span>StudyPilot</a>
        <button className="workspace-shortcut" aria-label={'Switch workspace: ' + active.name} aria-haspopup="dialog"
          onClick={() => more.current?.showModal()}><span>{active.name}</span><ChevronDown size={15} /></button>
      </header>
      <nav className="bottom-nav" aria-label="Main navigation">
        {mobileTabs.map(({ id, label, icon: Icon }) => <a key={id} href={'#' + id}
          aria-current={id === page ? 'page' : undefined}><Icon size={19} />{label}</a>)}
        <button aria-haspopup="dialog" data-current={!mobileTabs.some(tab => tab.id === page) || undefined}
          onClick={() => more.current?.showModal()}><Ellipsis size={21} />More</button>
      </nav>
      <dialog className="more-sheet" ref={more} aria-labelledby="more-heading"
        onClick={event => { if (event.target === event.currentTarget) more.current?.close() }}>
        <div className="more-content">
          <div className="section-title"><h2 id="more-heading">More</h2>
            <button className="icon-button" aria-label="Close menu" autoFocus onClick={() => more.current?.close()}><X size={20} /></button>
          </div>
          {workspaceControls}
          {groupedLinks}
          <ThemePicker />
          <AccountControls />
        </div>
      </dialog>
    </> : <aside className="sidebar">
      <div className="sidebar-heading">
        <a href="#dashboard" className="brand"><span><Library size={19} /></span>StudyPilot</a>
      </div>
      <div className="sidebar-content">
        {workspaceControls}
        {groupedLinks}
        <div className="sidebar-footer"><ThemePicker /><AccountControls /><div><span />{online ? 'Saved on this device' : 'Working offline'}</div></div>
      </div>
    </aside>}

    <main id="content" tabIndex={-1}>
      <header className="topbar">
        <span className="current-section">{pages.find(item => item.id === page)?.label}</span>
        {(page === 'dashboard' || page === 'tasks' || page === 'calendar') && <div className="top-actions">
          <button className="button secondary" disabled={!data} onClick={() => setDraft({ kind: 'event' })}><CalendarDays size={16} /> New event</button>
          <button className="button primary" disabled={!data} onClick={() => setDraft({ kind: 'task' })}><Plus size={17} /> New task</button>
        </div>}
      </header>
      {!online && <p className="notice" role="status"><WifiOff size={17} /> Offline. Changes are saved on this device.</p>}
      {storageError && <p className="notice error" role="alert">StudyPilot couldn’t open local storage. Check your browser’s storage settings and reload.</p>}
      {!data && !storageError && <p role="status">Opening your planner…</p>}
      {message && <p className="notice" role="status">{message}<button onClick={() => setMessage('')}>Dismiss</button></p>}
      {data && page === 'dashboard' && <>
        <div className="page-heading dashboard-heading">
          <div><h1>Your study dashboard</h1><p>{pendingToday.length ? pendingToday.length + ' tasks to work on today.' : 'You’re caught up on today’s tasks.'}</p></div>
          {!workspaces.some(workspace => workspace.id === sampleWorkspaceId) && <button className="button secondary" disabled={sampleBusy} onClick={async () => {
            setSampleBusy(true)
            try {
              const { loadMcaSample } = await import('./samples/mca')
              await loadMcaSample(db)
              select(sampleWorkspaceId)
            } catch {
              setMessage('Could not load the MCA sample workspace. Try again.')
            } finally {
              setSampleBusy(false)
            }
          }}>{sampleBusy ? 'Loading…' : 'Load MCA sample'} <ArrowRight size={15} /></button>}
        </div>
        <div className="dashboard-grid">
          <section className="panel">
            <div className="section-title"><h2><BarChart3 size={20} /> Study activity</h2><span className="muted">Last 7 days</span></div>
            <p className="chart-total"><strong>{dailyActivity.reduce((sum, point) => sum + point.count, 0)}</strong> tasks completed</p>
            <ul className="chart" aria-label="Tasks completed per day">
              {dailyActivity.map(({ day, count }) => <li key={day} aria-label={shortDate(day) + ': ' + count + ' completed'}>
                <div className="bar-track"><div className={'bar' + (day === todayKey ? ' today' : '')} style={{ height: (count ? count / chartMax * 100 : 2) + '%' }}><span>{count}</span></div></div>
                <span>{shortDate(day, { weekday: 'short' })}</span>
              </li>)}
            </ul>
          </section>
          <section className="panel">
            <div className="section-title"><h2><CircleCheck size={20} /> Subject progress</h2><button className="text-button" onClick={() => setDraft({ kind: 'subject' })}><Plus size={16} /> Subject</button></div>
            <p className="muted">Tasks due this week</p>
            {subjects.length ? <ul className="progress-list">{subjects.map(subject => {
              const due = tasks.filter(task => task.subjectId === subject.id && task.due >= weekStart && task.due <= weekEnd)
              const done = due.filter(task => task.completedAt).length
              return <li key={subject.id}>
                <div><span><i style={{ background: subject.color }} />{subject.name}</span><small>{done}/{due.length} done</small></div>
                <progress value={done} max={due.length || 1} aria-label={subject.name + ' tasks completed'} style={{ accentColor: subject.color }} />
              </li>
            })}</ul> : <p className="empty">Add a subject to track your progress.</p>}
          </section>
          <section className="panel">
            <div className="section-title"><h2><ClipboardList size={20} /> Today’s tasks</h2><a className="text-button" href="#tasks">All tasks <ArrowRight size={16} /></a></div>
            {taskList(pendingToday, 'No tasks due today.')}
          </section>
          <section className="panel">
            <div className="section-title"><h2><CalendarDays size={20} /> Upcoming events</h2><a className="text-button" href="#calendar">Calendar <ArrowRight size={16} /></a></div>
            {upcomingEvents.length ? <ul className="item-list">{upcomingEvents.slice(0, 4).map(scheduleItem)}</ul> : <p className="empty">No upcoming events.</p>}
          </section>
        </div>
      </>}
      {data && page === 'subjects' && <>
        <div className="page-heading dashboard-heading">
          <div><h1>Subjects</h1><p>Track tasks and upcoming events for each subject.</p></div>
          <button className="button primary" onClick={() => setDraft({ kind: 'subject' })}><Plus size={17} /> New subject</button>
        </div>
        {subjects.length ? <div className="study-grid subjects-grid">{subjects.map(subject => {
          const subjectTasks = tasks.filter(task => task.subjectId === subject.id)
          const completed = subjectTasks.filter(task => task.completedAt).length
          const next = upcomingEvents.find(event => event.subjectId === subject.id)
          return <article className="panel study-card" key={subject.id}>
            <h2>{subject.name}</h2>
            {subjectTasks.length ? <>
              <progress value={completed} max={subjectTasks.length} aria-label={subject.name + ' task completion'} style={{ accentColor: subject.color }} />
              <p className="muted">{completed} of {subjectTasks.length} tasks complete</p>
            </> : <p className="muted">No tasks assigned</p>}
            {next && <button className="item-main" onClick={() => setDraft({ kind: 'event', item: next })}>
              <strong>{next.title}</strong><span className="muted">{shortDate(next.start, { dateStyle: 'medium', ...(next.allDay ? {} : { timeStyle: 'short' }) })}</span>
            </button>}
          </article>
        })}</div> : <p className="panel empty">Add a subject to organize your study plan.</p>}
      </>}
      {data && page === 'tasks' && <>
        <div className="page-heading"><h1>Tasks</h1><p>Plan what to study and keep track of what you finish.</p></div>
        <section className="panel">
          <div className="section-title">
            <div className="filters" aria-label="Task filters">
              {filters.map(value => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
            </div>
            <button className="text-button" onClick={() => setDraft({ kind: 'subject' })}><Plus size={16} /> Subject</button>
          </div>
          {taskList(filteredTasks, filter === 'Today' ? 'No tasks due today.' : filter === 'Upcoming' ? 'No upcoming or undated tasks.' : 'No completed tasks yet.')}
        </section>
      </>}
      {data && page === 'materials' && <Materials workspaceId={workspaceId} subjects={subjects} addSubject={() => setDraft({ kind: 'subject' })} />}
      {data && page === 'quizzes' && <Quizzes workspaceId={workspaceId} subjects={subjects} addSubject={() => setDraft({ kind: 'subject' })} />}
      {data && page === 'flashcards' && <Flashcards workspaceId={workspaceId} subjects={subjects} />}
      {data && page === 'calendar' && <>
        <div className="page-heading"><h1>Calendar</h1><p>See study sessions, deadlines, and events in one place.</p></div>
        <section className="panel calendar" aria-label="Study calendar">
          <FullCalendar plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView={matchMedia('(max-width: 650px)').matches ? 'listWeek' : 'dayGridMonth'}
            headerToolbar={{ start: 'prev,next today', center: 'title', end: 'dayGridMonth,timeGridWeek,listWeek' }}
            buttonText={{ today: 'Today', month: 'Month', week: 'Week', list: 'Agenda' }}
            firstDay={1} height="auto" dayMaxEvents={3} nowIndicator events={calendarEvents}
            dateClick={info => setDraft({ kind: 'event', start: info.dateStr, allDay: info.allDay })}
            eventClick={info => {
              const [kind, id] = info.event.id.split(':')
              if (kind === 'task') {
                const task = tasks.find(item => item.id === id)
                if (task) setDraft({ kind: 'task', item: task })
              } else {
                const event = events.find(item => item.id === id)
                if (event) setDraft({ kind: 'event', item: event })
              }
            }}
          />
        </section>
      </>}
    </main>
    {draft && <Editor workspaceId={workspaceId} draft={draft} subjects={subjects} close={() => setDraft(undefined)} />}
  </>
}
