import { chapters, screenshots } from './media.js'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const stacked = matchMedia('(max-width: 760px)')
const tablist = document.querySelector('.feature-tabs')
const panels = [...document.querySelectorAll('.features article')]
let selected = 0

function setActive(index, focus = false) {
  selected = index
  panels.forEach((panel, at) => {
    panel.hidden = !stacked.matches && at !== index
    tabs[at].ariaSelected = String(at === index)
    tabs[at].tabIndex = at === index ? 0 : -1
  })
  if (focus) tabs[index].focus()
}

const tabs = panels.map((panel, index) => {
  panel.id = `feature-panel-${index}`
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = panel.dataset.label
  button.id = `feature-tab-${index}`
  button.setAttribute('aria-controls', panel.id)
  button.setAttribute('role', 'tab')
  button.addEventListener('click', () => {
    if (index === selected) return
    if (!reducedMotion.matches && document.startViewTransition) {
      document.startViewTransition(() => setActive(index))
    } else setActive(index)
  })
  tablist.append(button)

  for (const name of panel.dataset.screens.split(' ')) {
    const screen = screenshots[name]
    if (!screen) continue
    const img = document.createElement('img')
    img.width = screen.width
    img.height = screen.height
    img.alt = screen.alt
    img.loading = index === 0 ? 'eager' : 'lazy'
    img.decoding = 'async'
    img.src = `/screens/${name}.webp`
    img.className = 'feature-screen'
    if (screen.width > screen.height) img.classList.add('feature-screen-wide')
    if (name === 'dashboard' && screenshots['dashboard-mobile']) {
      const mobile = screenshots['dashboard-mobile']
      const picture = document.createElement('picture')
      const source = document.createElement('source')
      source.media = stacked.media
      source.srcset = '/screens/dashboard-mobile.webp'
      source.width = mobile.width
      source.height = mobile.height
      picture.append(source, img)
      panel.append(picture)
    } else {
      panel.append(img)
    }
  }
  return button
})

tablist.setAttribute('role', 'tablist')
tablist.setAttribute('aria-label', 'StudyPilot features')
tablist.setAttribute('aria-orientation', 'vertical')
tablist.addEventListener('keydown', event => {
  const offsets = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }
  let next
  if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = tabs.length - 1
  else if (event.key in offsets) next = (selected + offsets[event.key] + tabs.length) % tabs.length
  else return
  event.preventDefault()
  setActive(next, true)
})

function syncLayout() {
  tablist.hidden = stacked.matches
  panels.forEach((panel, index) => {
    if (stacked.matches) {
      panel.removeAttribute('role')
      panel.removeAttribute('aria-labelledby')
    } else {
      panel.setAttribute('role', 'tabpanel')
      panel.setAttribute('aria-labelledby', tabs[index].id)
    }
  })
  setActive(selected)
}
syncLayout()
stacked.addEventListener('change', syncLayout)

const player = document.querySelector('.walkthrough-player')
function play(seconds = 0) {
  const iframe = document.createElement('iframe')
  iframe.src = `https://player.vimeo.com/video/1257771649?autoplay=1&dnt=1&portrait=0#t=${seconds}s`
  iframe.title = 'StudyPilot offline study planner walkthrough'
  iframe.width = '1280'
  iframe.height = '720'
  iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media'
  iframe.allowFullscreen = true
  iframe.referrerPolicy = 'strict-origin-when-cross-origin'
  player.replaceChildren(iframe)
  iframe.focus()
}
document.querySelector('.walkthrough-play').addEventListener('click', () => play())
const chapterList = document.querySelector('.video-chapters')
for (const [label, seconds] of chapters) {
  if (!Number.isFinite(seconds) || seconds < 0) continue
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'button secondary'
  button.textContent = label
  button.addEventListener('click', () => play(seconds))
  chapterList.append(button)
}
chapterList.hidden = !chapterList.children.length

const copy = document.querySelector('#copy-connector')
let copyReset
copy.addEventListener('click', async () => {
  const url = document.querySelector('#connector-url')
  const status = document.querySelector('#copy-status')
  clearTimeout(copyReset)
  try {
    await navigator.clipboard.writeText(url.textContent)
    copy.textContent = 'Copied'
    status.textContent = 'Connector URL copied'
    copyReset = setTimeout(() => { copy.textContent = 'Copy'; status.textContent = '' }, 2200)
  } catch {
    const range = document.createRange()
    range.selectNodeContents(url)
    const selection = getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    copy.textContent = 'Copy manually'
    status.textContent = 'The URL is selected. Copy it using your device controls.'
  }
})

const illustration = document.querySelector('.connector-preview')
const steps = [...illustration.querySelectorAll('.connector-step')]
const pauseIllustration = illustration.querySelector('.connector-pause')
let illustrationPaused = false
let step = 0
let stepTimer
function updateIllustration() {
  clearInterval(stepTimer)
  pauseIllustration.hidden = reducedMotion.matches || illustration.dataset.visible !== 'true'
  if (illustrationPaused || reducedMotion.matches || document.hidden || illustration.dataset.visible !== 'true') return
  stepTimer = setInterval(() => {
    steps[step].hidden = true
    step = (step + 1) % steps.length
    steps[step].hidden = false
  }, 3800)
}

pauseIllustration.addEventListener('click', () => {
  illustrationPaused = !illustrationPaused
  pauseIllustration.textContent = illustrationPaused ? 'Resume walkthrough' : 'Pause walkthrough'
  updateIllustration()
})

const guestBar = document.querySelector('.mobile-start')
const finalCta = document.querySelector('#start-studying .button')
if ('IntersectionObserver' in window) {
  guestBar.hidden = false
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.target === finalCta) guestBar.hidden = entry.isIntersecting
      else {
        illustration.dataset.visible = String(entry.isIntersecting)
        updateIllustration()
      }
    }
  }, { threshold: .2 })
  observer.observe(finalCta)
  observer.observe(illustration)
}
reducedMotion.addEventListener('change', updateIllustration)
document.addEventListener('visibilitychange', updateIllustration)
