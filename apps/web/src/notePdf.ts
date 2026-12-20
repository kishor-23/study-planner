import { getFontEmbedCSS, toSvg } from 'html-to-image'
import { jsPDF } from 'jspdf'

export async function downloadNotePdf(paper: HTMLDivElement, title: string, width: number) {
  const copy = paper.cloneNode(true) as HTMLDivElement
  const staging = document.createElement('div')
  staging.setAttribute('aria-hidden', 'true')
  staging.inert = true
  Object.assign(staging.style, { position: 'absolute', left: '-10000px', top: '0', pointerEvents: 'none' })
  copy.style.zoom = '1'
  copy.dataset.pdfExport = ''
  paper.parentElement!.append(staging)
  staging.append(copy)

  try {
    await document.fonts.ready
    const height = copy.offsetHeight
    const origin = copy.getBoundingClientRect().top
    const lines: { top: number; bottom: number }[] = []
    const text = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    while (text.nextNode()) {
      range.selectNodeContents(text.currentNode)
      for (const rect of range.getClientRects()) {
        lines.push({ top: rect.top - origin, bottom: rect.bottom - origin })
      }
    }
    const fontEmbedCSS = await getFontEmbedCSS(copy, { preferredFontFormat: 'woff2' })
    const source = await toSvg(copy, { width, height, fontEmbedCSS })
    const svg = new DOMParser().parseFromString(decodeURIComponent(source.slice(source.indexOf(',') + 1)), 'image/svg+xml').documentElement
    const content = svg.querySelector('foreignObject')!
    content.setAttribute('width', String(width))
    content.setAttribute('height', String(height))
    const pdf = new jsPDF({ format: 'a4', compress: true })
    pdf.setProperties({ title })
    const scale = pdf.internal.pageSize.getWidth() / width
    const pageHeight = Math.floor(pdf.internal.pageSize.getHeight() / scale)
    const continuationMargin = 52

    for (let top = 0; top < height;) {
      const margin = top ? continuationMargin : 0
      const limit = Math.min(height, top + pageHeight - margin)
      let end = limit
      if (limit < height) {
        end -= continuationMargin
        const boundary = end
        for (const line of lines) {
          if (line.top < boundary && line.bottom > boundary) end = Math.min(end, Math.floor(line.top))
        }
      }

      const sliceHeight = end - top
      svg.setAttribute('height', String(sliceHeight))
      svg.setAttribute('viewBox', `0 ${top} ${width} ${sliceHeight}`)
      const image = new Image()
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
      await image.decode()

      const canvas = document.createElement('canvas')
      canvas.width = width * 2
      canvas.height = sliceHeight * 2
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('PDF canvas unavailable')
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      if (top) pdf.addPage()
      pdf.addImage(canvas, 'PNG', 0, margin * scale, width * scale, sliceHeight * scale, undefined, 'FAST')
      canvas.width = canvas.height = 0
      top = end
    }

    pdf.save(`${title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')}.pdf`)
  } finally {
    staging.remove()
  }
}
