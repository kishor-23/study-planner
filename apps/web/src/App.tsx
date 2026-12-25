import { siteUrls } from './siteUrls'
import FeatureBanner from './components/FeatureBanner'
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, BarChart3, BookOpen, Brain, CalendarDays, Check, ChevronDown, CircleCheck, ClipboardList, Coffee, ExternalLink, Layers, LayoutDashboard, Library, Ellipsis, FileText, PanelLeftClose, PanelLeftOpen, Play, Plus, WifiOff, X } from 'lucide-react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import listPlugin from '@fullcalendar/list'
import interactionPlugin from '@fullcalendar/interaction'
import { dateKey, write, defaultWorkspace, legacyMcaWorkspaceId, sampleWorkspaceId, shiftDate, shortDate, type StudyEvent, type Subject, type Task, type Workspace } from './data'
import { AccountControls } from './AccountShell'
import { useStudyDb } from './StudyStorage'
import Materials from './Materials'
import Quizzes from './Quizzes'
import Flashcards from './Flashcards'
import ThemePicker from './ThemePicker'
import WorkspacePicker from './WorkspacePicker'
import StudyPlan from './StudyPlan'
import FocusSession from './FocusSession'
import QuickTour from './QuickTour'
import AppInstall from './AppInstall'
import PlannerLoading from './PlannerLoading'
import Editor, { type Draft } from './Editor'
import Todos from './Todos'
import SeasonalBanner from './components/seasonal/SeasonalBanner'

const InterviewDraft = lazy(() => import('./InterviewDraft'))
const Notes = lazy(() => import('./Notes'))

const navigation = [
  { label: 'Workspace', items: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'topics', label: 'Topics', icon: Library },
    { id: 'tasks', label: 'Tasks', icon: ClipboardList },
    { id: 'todos', label: 'To-do list', icon: CircleCheck },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  ] },
  { label: 'Learning', items: [
    { id: 'quizzes', label: 'Quizzes', icon: Brain },
    { id: 'flashcards', label: 'Flashcards', icon: Layers },
  ] },
  { label: 'Knowledge', items: [
    { id: 'notes', label: 'Notes', icon: FileText },
    { id: 'interview-draft', label: 'AI connector', icon: Brain },
    { id: 'materials', label: 'Study materials', icon: BookOpen },
  ] },
] as const
const pages = navigation.flatMap(group => [...group.items])
type Page = typeof pages[number]['id']
const mobileTabs = [
  { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { id: 'materials', label: 'Materials', icon: BookOpen },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'quizzes', label: 'Quizzes', icon: Brain },
  { id: 'flashcards', label: 'Cards', icon: Layers },
] as const
const mobileLayout = '(max-width: 760px)'
const filters = ['Today', 'Upcoming', 'Completed'] as const

function activePage(): Page {
  const route = location.hash.split('/')[0]
  if (route === '#subjects') return 'topics'
  return pages.find(page => '#' + page.id === route)?.id ?? 'dashboard'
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
  useEffect(() => {
    if (workspaceId !== legacyMcaWorkspaceId) return
    void import('./samples/mca').then(({ refreshMcaSample }) => refreshMcaSample(db))
      .catch(error => console.error('Could not refresh MCA sample data', error))
  }, [db, workspaceId])
  const [mobile, setMobile] = useState(() => matchMedia(mobileLayout).matches)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('studypilot-sidebar') === 'collapsed' }
    catch { return false }
  })

  function toggleSidebar() {
    const next = !sidebarCollapsed
    setSidebarCollapsed(next)
    try { localStorage.setItem('studypilot-sidebar', next ? 'collapsed' : 'expanded') }
    catch { /* The sidebar still changes for this session. */ }
  }
  const more = useRef<HTMLDialogElement>(null)
  const aboutDialog = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState(activePage)
  const [tourOpen, setTourOpen] = useState(false)
  const tourTrigger = useRef<HTMLButtonElement>(null)
  const [selectedDay, setSelectedDay] = useState(dateKey)
  const [calendarViewDate, setCalendarViewDate] = useState<string>()
  const displayedDate = calendarViewDate ?? selectedDay
  const [todaySelection, setTodaySelection] = useState(dateKey)
  const [focus, setFocus] = useState<{ title: string; subject?: string }>()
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
  const dueCards = useLiveQuery(() => db.transaction('r', db.decks, db.flashcards, async () => {
    const decks = await db.decks.where('workspaceId').equals(workspaceId).primaryKeys()
    return db.flashcards.where('deckId').anyOf(decks).filter(card => card.schedule.due.getTime() <= Date.now()).count()
  }), [db, workspaceId], 0)
  const getSubject = (id: string) => subjects.find(subject => subject.id === id)

  useEffect(() => {
    const updatePage = () => {
      const nextPage = activePage()
      setPage(nextPage)
      if (nextPage !== 'calendar') setCalendarViewDate(undefined)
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

  const [today, setToday] = useState(() => new Date())
  useEffect(() => {
    const update = () => setToday(new Date())
    const timer = window.setInterval(update, 30_000)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [])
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
  const nextExam = upcomingEvents.find(event => /\bexam\b/i.test(event.title))
  const featured = nextExam ?? upcomingEvents[0]
  const dayTasks = tasks.filter(task => task.due === selectedDay)
  const dayEvents = events.filter(event => event.start.slice(0, 10) <= selectedDay && event.end.slice(0, 10) >= selectedDay)
    .sort((a, b) => a.start.localeCompare(b.start))
  const dashboardTasks = todaySelection === todayKey ? pendingToday : tasks.filter(task => task.due === todaySelection)
  const focusTask = dashboardTasks.find(task => !task.completedAt)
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

  function countdown(event: StudyEvent) {
    const startDay = event.start.slice(0, 10)
    // Compare calendar dates in UTC to avoid 23- and 25-hour local days.
    const days = (Date.parse(startDay) - Date.parse(todayKey)) / 86_400_000
    if (days < 0 || (!event.allDay && new Date(event.start) <= today)) return 'In progress'
    if (days === 0) return 'Today'
    if (days === 1) return 'Tomorrow'
    return 'In ' + days + ' days'
  }

  function scheduleItem(event: StudyEvent, showCountdown = false) {
    return <li key={event.id}>
      <span className="date-tile"><b>{shortDate(event.start, { day: 'numeric' })}</b>{shortDate(event.start, { month: 'short' })}</span>
      <button className="item-main" onClick={() => setDraft({ kind: 'event', item: event })}>
        <strong>{event.title}</strong>
        <span className="item-meta"><SubjectTag subject={getSubject(event.subjectId)} />
          {event.allDay ? 'All day' : shortDate(event.start, { hour: 'numeric', minute: '2-digit' }) +
            (event.start.slice(0, 10) === event.end.slice(0, 10) ? ' – ' + shortDate(event.end, { hour: 'numeric', minute: '2-digit' }) : '')}</span>
      </button>
      {showCountdown && <span className="event-countdown">{countdown(event)}</span>}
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
        onClick={() => more.current?.close()} aria-current={id === page ? 'page' : undefined}
        aria-label={!mobile && sidebarCollapsed ? label : undefined} data-label={label}>
        <Icon size={17} aria-hidden="true" /><span>{label}</span>
      </a>)}
    </div>)}
  </nav>

  const helpControls = <div className="settings-help">
    <button ref={tourTrigger} type="button" className="button secondary" aria-expanded={tourOpen} onClick={() => {
      more.current?.close()
      if (page !== 'dashboard') window.location.hash = 'dashboard'
      setTourOpen(true)
    }}>Quick guided tour</button>
    <a className="button secondary" href={siteUrls.docs}
      target="_blank" rel="noopener">Help and docs <span aria-hidden="true">↗</span></a>
  </div>

  const aboutButton = <button type="button" className="button secondary settings-about-button"
    aria-haspopup="dialog" onClick={() => aboutDialog.current?.showModal()}>About StudyPilot</button>

  const brand = <a href="#dashboard" className="brand" aria-label="StudyPilot home">
    <img src="/brand-mark.svg" width="34" height="34" alt="" />
    <span>Study<span className="brand-pilot">Pilot</span></span>
  </a>

  const mobileTabIndex = mobileTabs.findIndex(tab => tab.id === page)
  const plannerActions = <div className="top-actions">
    <button className="button secondary" data-tour-target="calendar" onClick={() => setDraft({ kind: 'event', start: page === 'calendar' ? selectedDay : undefined })}><CalendarDays size={16} /> New event</button>
    <button className="button primary" data-tour-target="tasks" onClick={() => setDraft({ kind: 'task' })}><Plus size={17} /> New task</button>
  </div>

  return <>
    <a className="skip" href="#content" onClick={event => {
      event.preventDefault()
      document.getElementById('content')?.focus()
    }}>Skip to content</a>
    {mobile ? <>
      <header className="app-header">
        {brand}
        <button className="workspace-shortcut" data-tour-target="workspace" aria-label={'Switch workspace: ' + active.name} aria-haspopup="dialog"
          onClick={() => more.current?.showModal()}><span>{active.name}</span><ChevronDown size={15} /></button>
      </header>
      <nav className="bottom-nav" aria-label="Main navigation"
        style={{ '--active-tab': mobileTabIndex < 0 ? mobileTabs.length : mobileTabIndex } as CSSProperties}>
        {mobileTabs.map(({ id, label, icon: Icon }) => <a key={id} href={'#' + id}
          aria-current={id === page ? 'page' : undefined}>
          <span className="tab-icon"><Icon size={19} aria-hidden="true" /></span>{label}
        </a>)}
        <button aria-haspopup="dialog" data-current={mobileTabIndex < 0 || undefined}
          onClick={() => more.current?.showModal()}>
          <span className="tab-icon"><Ellipsis size={21} aria-hidden="true" /></span>More
        </button>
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
          {helpControls}
          {aboutButton}
          <AccountControls workspaceId={workspaceId} />
          <p><strong>Built With Love <span aria-hidden="true">❤️</span></strong></p>
        </div>
      </dialog>
    </> : <aside className="sidebar" data-collapsed={sidebarCollapsed}>
      <div className="sidebar-heading">
        {brand}
        <button type="button" className="icon-button sidebar-toggle" aria-expanded={!sidebarCollapsed}
          aria-controls="desktop-sidebar-content" title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleSidebar}>
          {sidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
        </button>
      </div>
      <div className="sidebar-content" id="desktop-sidebar-content">
        {!sidebarCollapsed && workspaceControls}
        {groupedLinks}
        {!sidebarCollapsed && <div className="sidebar-footer">
          <ThemePicker />
          {helpControls}
          {aboutButton}
          <AccountControls workspaceId={workspaceId} />
          <p className="sidebar-save-status">{online ? 'Saved on this device' : 'Working offline'}</p>
        </div>}
      </div>
    </aside>}

    <main id="content" className={page === 'notes' ? 'notes-main' : undefined} tabIndex={-1}>
      {!online && <p className="notice" role="status"><WifiOff size={17} /> Offline. Changes are saved on this device.</p>}
      {storageError && <p className="notice error" role="alert">StudyPilot couldn’t open local storage. Check your browser’s storage settings and reload.</p>}
      {!data && !storageError && <PlannerLoading label="Opening your planner…" />}
      {message && <p className="notice" role="status">{message}<button onClick={() => setMessage('')}>Dismiss</button></p>}
      {data && page === 'dashboard' && <>
        <div className="page-heading dashboard-heading mobile-planner-heading">
          <div className="today-heading-copy"><h1>Today</h1><p>{shortDate(todayKey, { dateStyle: 'full' })}</p></div>
          {plannerActions}
          <SeasonalBanner date={today} variant="dashboard" />
          {!workspaces.some(workspace => workspace.id === sampleWorkspaceId) && <button className="button secondary" disabled={sampleBusy} onClick={async () => {
            setSampleBusy(true)
            try {
              const { loadCs50Sample } = await import('./samples/cs50')
              await loadCs50Sample(db)
              select(sampleWorkspaceId)
            } catch {
              setMessage('Could not load the computer science sample. Try again.')
            } finally {
              setSampleBusy(false)
            }
          }}>{sampleBusy ? 'Loading…' : 'Load CS sample'} <ArrowRight size={15} /></button>}
        </div>
        <AppInstall />
        <div className="today-metrics" data-tour-target="today">
          <a href="#tasks" className="today-metric metric-tasks"><ClipboardList size={22} /><span><strong>{pendingToday.length}</strong>Tasks due</span></a>
          <a href="#flashcards" className="today-metric metric-cards"><Layers size={22} /><span><strong>{dueCards}</strong>Cards to review</span></a>
        </div>
        <div className="today-week" role="group" aria-label="This week">
          {Array.from({ length: 7 }, (_, index) => {
            const day = dateKey(shiftDate(new Date(weekStart + 'T00:00'), index))
            return <button key={day} aria-label={shortDate(day, { dateStyle: 'full' })} aria-pressed={todaySelection === day}
              aria-current={day === todayKey ? 'date' : undefined}
              onClick={() => setTodaySelection(day)}>
              <span>{shortDate(day, { weekday: 'short' })}</span><strong>{shortDate(day, { day: 'numeric' })}</strong>
            </button>
          })}
        </div>
        {featured && <section className="panel today-feature featured-event">
          <span className="today-icon"><CalendarDays size={22} aria-hidden="true" /></span>
          <div className="featured-event-details">
            <p className="muted">{nextExam ? 'Next exam' : 'Next event'}</p>
            <h2>{featured.title}</h2>
            <span className="muted">{shortDate(featured.start, { dateStyle: 'medium', ...(featured.allDay ? {} : { timeStyle: 'short' }) })}</span>
          </div>
          <span className="event-countdown">{countdown(featured)}</span>
          <a className="text-button" href="#calendar" onClick={() => setSelectedDay(featured.start.slice(0, 10))}>View calendar <ArrowRight size={16} /></a>
        </section>}
        <section className="today-feature today-focus">
          <span className="today-icon"><Play size={21} /></span>
          <div><h2>{focusTask?.title ?? 'Focus session'}</h2>
            <span className="muted">{focusTask ? getSubject(focusTask.subjectId)?.name ?? 'Study task' : 'Set a study timer'}</span></div>
          <button className="button primary focus-start" data-tour-target="focus" onClick={() => setFocus(current => current ?? { title: focusTask?.title ?? 'Study timer',
            subject: focusTask ? getSubject(focusTask.subjectId)?.name : undefined })}><Play size={16} fill="currentColor" aria-hidden="true" /> Start focus</button>
        </section>
        <Todos key={db.name + workspaceId} workspaceId={workspaceId} dashboard />
        <div className="dashboard-grid">
          <section className="panel">
            <FeatureBanner feature="analytics">
              <div className="section-title"><h2><BarChart3 size={20} /> Study activity</h2></div>
              <p className="muted">Last 7 days</p>
            </FeatureBanner>
            <p className="chart-total"><strong>{dailyActivity.reduce((sum, point) => sum + point.count, 0)}</strong> tasks completed</p>
            <ul className="chart" aria-label="Tasks completed per day">
              {dailyActivity.map(({ day, count }) => <li key={day} aria-label={shortDate(day) + ': ' + count + ' completed'}>
                <div className="bar-track"><div className={'bar' + (day === todayKey ? ' today' : '')} style={{ height: (count ? count / chartMax * 100 : 2) + '%' }}><span>{count}</span></div></div>
                <span>{shortDate(day, { weekday: 'short' })}</span>
              </li>)}
            </ul>
          </section>
          <section className="panel">
            <div className="section-title"><h2><CircleCheck size={20} /> Topic progress</h2><button className="text-button" onClick={() => setDraft({ kind: 'subject' })}><Plus size={16} /> Topic</button></div>
            <p className="muted">Tasks due this week</p>
            {subjects.length ? <ul className="progress-list">{subjects.map(subject => {
              const due = tasks.filter(task => task.subjectId === subject.id && task.due >= weekStart && task.due <= weekEnd)
              const done = due.filter(task => task.completedAt).length
              return <li key={subject.id}>
                <div><span><i style={{ background: subject.color }} />{subject.name}</span><small>{done}/{due.length} done</small></div>
                <progress value={done} max={due.length || 1} aria-label={subject.name + ' tasks completed'} style={{ accentColor: subject.color }} />
              </li>
            })}</ul> : <p className="empty">Add a topic to track your progress.</p>}
          </section>
          <section className="panel dashboard-tasks">
            <div className="section-title"><h2><ClipboardList size={20} /> {todaySelection === todayKey ? 'Today’s tasks' : shortDate(todaySelection) + ' tasks'}</h2><a className="text-button" href="#tasks">All tasks <ArrowRight size={16} /></a></div>
            {taskList(dashboardTasks, 'No tasks due on this date.')}
          </section>
          <section className="panel">
            <div className="section-title"><h2><CalendarDays size={20} /> Upcoming events</h2><a className="text-button" href="#calendar">Calendar <ArrowRight size={16} /></a></div>
            {upcomingEvents.length ? <ul className="item-list">{upcomingEvents.slice(0, 4).map(event => scheduleItem(event, true))}</ul> : <p className="empty">No upcoming events.</p>}
          </section>
        </div>
      </>}
      {data && page === 'topics' && <>
        <div className="page-heading dashboard-heading">
          <div><h1>Topics</h1><p>Track tasks and upcoming events for each topic.</p></div>
          <button className="button primary" data-tour-target="topics" onClick={() => setDraft({ kind: 'subject' })}><Plus size={17} /> New topic</button>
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
        })}</div> : <p className="panel empty">Add a topic to organize your study plan.</p>}
      </>}
      {data && page === 'tasks' && <>
        <div className="page-heading dashboard-heading">
          <div><h1>Tasks</h1><p>Plan what to study and keep track of what you finish.</p></div>
          {plannerActions}
        </div>
        <section className="panel">
          <div className="section-title">
            <div className="filters" aria-label="Task filters">
              {filters.map(value => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
            </div>
            <button className="text-button" onClick={() => setDraft({ kind: 'subject' })}><Plus size={16} /> Topic</button>
          </div>
          {taskList(filteredTasks, filter === 'Today' ? 'No tasks due today.' : filter === 'Upcoming' ? 'No upcoming or undated tasks.' : 'No completed tasks yet.')}
        </section>
      </>}
      {data && page === 'todos' && <Todos key={db.name + workspaceId} workspaceId={workspaceId} />}
      {data && page === 'interview-draft' && <Suspense fallback={<PlannerLoading label="Opening connector…" />}>
        <InterviewDraft workspaces={workspaces} select={select} />
      </Suspense>}
      {data && page === 'notes' && <Suspense fallback={<PlannerLoading label="Opening your notes…" />}>
        <Notes workspaceId={workspaceId} subjects={subjects} tasks={tasks}
          openTask={task => setDraft({ kind: 'task', item: task })} />
      </Suspense>}
      {data && page === 'materials' && <Materials workspaceId={workspaceId} subjects={subjects} addSubject={() => setDraft({ kind: 'subject' })} />}
      {data && page === 'quizzes' && <Quizzes workspaceId={workspaceId} subjects={subjects} addSubject={() => setDraft({ kind: 'subject' })} />}
      {data && page === 'flashcards' && <Flashcards workspaceId={workspaceId} subjects={subjects} />}
      {data && page === 'calendar' && <>
        <div className="page-heading dashboard-heading mobile-planner-heading"><h1>Study plan</h1>{plannerActions}</div>
        <SeasonalBanner date={new Date(displayedDate + 'T00:00')} variant="calendar" />
        {mobile ? <StudyPlan viewedDate={displayedDate} viewDate={setCalendarViewDate} selected={selectedDay} select={setSelectedDay}
          hasItems={day => tasks.some(task => task.due === day) || events.some(event => event.start.slice(0, 10) <= day && event.end.slice(0, 10) >= day)}
          add={() => setDraft({ kind: 'event', start: selectedDay })}
          agenda={<>
            {!!dayEvents.length && <ul className="item-list">{dayEvents.map(event => scheduleItem(event))}</ul>}
            {taskList(dayTasks, dayEvents.length ? 'No tasks due on this date.' : 'No tasks or events on this date.')}
          </>} /> : <section className="panel calendar" aria-label="Study calendar">
          <FullCalendar plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView="dayGridMonth" initialDate={displayedDate}
            datesSet={({ view }) => setCalendarViewDate(dateKey(view.calendar.getDate()))}
            headerToolbar={{ start: 'prev,next today', center: 'title', end: 'dayGridMonth,timeGridWeek,listWeek' }}
            buttonText={{ today: 'Today', month: 'Month', week: 'Week', list: 'Agenda' }}
            firstDay={1} height="auto" dayMaxEvents={3} nowIndicator events={calendarEvents}
            dateClick={info => setDraft({ kind: 'event', start: info.dateStr, allDay: info.allDay })}
            eventClick={info => {
              const separator = info.event.id.indexOf(':')
              const kind = info.event.id.slice(0, separator)
              const id = info.event.id.slice(separator + 1)
              if (kind === 'task') {
                const task = tasks.find(item => item.id === id)
                if (task) setDraft({ kind: 'task', item: task })
              } else {
                const event = events.find(item => item.id === id)
                if (event) setDraft({ kind: 'event', item: event })
              }
            }}
          />
        </section>}
        <section className="panel calendar-upcoming" aria-labelledby="calendar-upcoming-title">
          <div className="section-title">
            <h2 id="calendar-upcoming-title"><CalendarDays size={20} aria-hidden="true" /> Upcoming events</h2>
          </div>
          {upcomingEvents.length
            ? <ul className="item-list">{upcomingEvents.map(event => scheduleItem(event, true))}</ul>
            : <p className="empty">No upcoming events.</p>}
        </section>
      </>}
    </main>
    <dialog ref={aboutDialog} className="about-dialog" aria-labelledby="about-title"
      onClick={event => { if (event.target === event.currentTarget) aboutDialog.current?.close() }}>
      <div className="about-content">
        <div className="about-heading">
          <img src="/brand-mark.svg" width="44" height="44" alt="" />
          <h2 id="about-title">About StudyPilot</h2>
          <button type="button" className="icon-button" aria-label="Close About" autoFocus
            onClick={() => aboutDialog.current?.close()}><X size={20} aria-hidden="true" /></button>
        </div>
        <div className="about-intro">
          <p className="about-tagline">Plan it. Study it. <em>Remember it.</em></p>
          <p>Everything you need to study, in one place.</p>
        </div>
        <p>Developer — <strong>Kishor</strong></p>
        <a className="button secondary" href="https://github.com/kishor-23" target="_blank" rel="noopener">
          GitHub profile <span aria-hidden="true">↗</span>
        </a>
        <section className="about-support" aria-labelledby="about-support-title">
          <h3 id="about-support-title">Support StudyPilot</h3>
          <p>If StudyPilot helps you study, you can support its development.</p>
          <div className="about-support-links">
            <a className="support-link" href="https://www.buymeachai.in/kishorL" target="_blank" rel="noopener">
              <span className="support-link-icon"><Coffee size={19} aria-hidden="true" /></span>
              <span><strong>Buy me a chai</strong><small>UPI · India</small></span>
              <ExternalLink size={16} aria-hidden="true" />
            </a>
            <a className="support-link" href="https://buymeacoffee.com/kishor_23" target="_blank" rel="noopener">
              <span className="support-link-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 8h14l-2 13H7L5 8Zm-1 0V5h16v3M7 5l1-2h8l1 2M7 12h10" />
              </svg></span>
              <span><strong>Buy me a coffee</strong><small>Card · International</small></span>
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          </div>
        </section>
      </div>
    </dialog>
    {tourOpen && <QuickTour page={page} close={() => {
      setTourOpen(false)
      if (!mobile && tourTrigger.current) tourTrigger.current.focus()
      else document.getElementById('content')?.focus({ preventScroll: true })
    }} />}
    {focus && <FocusSession {...focus} close={() => setFocus(undefined)} />}
    {draft && <Editor workspaceId={workspaceId} draft={draft} subjects={subjects} close={() => setDraft(undefined)} />}
  </>
}
