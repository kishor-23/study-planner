export async function extractText(file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension === 'txt' || extension === 'md') return file.text()
  if (extension === 'docx') {
    const { extractRawText } = await import('mammoth/mammoth.browser')
    return (await extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
  }
  if (extension === 'pdf') {
    const [pdfjs, worker] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ])
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    const document = pdfjs.getDocument({ data: await file.arrayBuffer() })
    try {
      const pdf = await document.promise
      if (pdf.numPages > 200) throw new Error('Choose a PDF with 200 pages or fewer.')
      const pages: string[] = []
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number)
        const { items } = await page.getTextContent()
        pages.push(items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim())
      }
      return pages.join('\n\n')
    } finally {
      await document.destroy()
    }
  }
  throw new Error('Choose a PDF, DOCX, TXT, or Markdown file.')
}
