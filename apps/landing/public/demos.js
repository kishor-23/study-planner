const checklist = document.querySelector('.demo.checklist')
checklist.addEventListener('change', () => {
  const completed = checklist.querySelectorAll('input:checked').length
  document.querySelector('#demo-progress').textContent = `${completed}/${checklist.querySelectorAll("input").length} done`
})

const flashcard = document.querySelector('#demo-flip')
flashcard.addEventListener('click', () => {
  const flipped = flashcard.toggleAttribute('data-flipped')
  flashcard.setAttribute('aria-label', flipped ? 'Show flashcard question' : 'Show flashcard answer')
  flashcard.querySelector('.demo-face').setAttribute('aria-hidden', String(flipped))
  flashcard.querySelector('.demo-back').setAttribute('aria-hidden', String(!flipped))
})

const timer = document.querySelector('#demo-timer')
const readout = document.querySelector('#demo-time')
let remaining = 25 * 60
let deadline = 0
let interval

function updateTimer() {
  remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
  readout.textContent = [Math.floor(remaining / 60), remaining % 60]
    .map(value => String(value).padStart(2, '0')).join(':')
  if (!remaining) {
    clearInterval(interval)
    deadline = 0
    timer.textContent = 'Restart'
  }
}

timer.addEventListener('click', () => {
  if (deadline) {
    updateTimer()
    clearInterval(interval)
    deadline = 0
    if (remaining) timer.textContent = 'Resume'
    return
  }
  deadline = Date.now() + (remaining || 25 * 60) * 1000
  timer.textContent = 'Pause'
  updateTimer()
  interval = setInterval(updateTimer, 250)
})

document.querySelector('#demo-reset').addEventListener('click', () => {
  clearInterval(interval)
  deadline = 0
  remaining = 25 * 60
  readout.textContent = '25:00'
  timer.textContent = 'Start'
})
