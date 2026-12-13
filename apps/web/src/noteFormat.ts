import type { Note } from './data'

const noteLink = /\]\(#note-([\w:-]+)\)/g

export function noteTargets(body: string) {
  return [...new Set(Array.from(body.matchAll(noteLink), match => match[1]))]
}

export function remapNoteLinks(body: string, prefix: string, noteIds: Set<string>) {
  return body.replace(noteLink, (link, id: string) => noteIds.has(id) ? '](#note-' + prefix + id + ')' : link)
}

export function noteMarkdown(note: Note) {
  const { body, ...metadata } = note
  const fields = Object.entries({ format: 'studypilot-note', version: 1, ...metadata })
    .map(([key, value]) => key + ': ' + JSON.stringify(value))
  return '---\n' + fields.join('\n') + '\n---\n\n' + body + '\n'
}

export function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
