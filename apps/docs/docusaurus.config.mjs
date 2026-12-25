import { randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const docsVersion = randomUUID()

export default {
  customFields: { docsVersion },
  plugins: [
    function docsUpdate() {
      return {
        name: 'docs-update',
        async postBuild({ outDir }) {
          await writeFile(join(outDir, 'docs-version.json'), JSON.stringify({ version: docsVersion }))
        },
      }
    },
  ],
  title: 'StudyPilot Docs',
  tagline: 'Learn StudyPilot, from your first study session to running your own deployment.',
  url: process.env.DOCS_SITE_URL || 'https://study-pilot-docs.itskishor.workers.dev',
  baseUrl: '/',
  favicon: 'img/studypilot.svg',
  onBrokenLinks: 'throw',
  markdown: { mermaid: true, hooks: { onBrokenMarkdownLinks: 'throw' } },
  themes: ['@docusaurus/theme-mermaid'],
  presets: [
    ['classic', {
      docs: {
        routeBasePath: '/',
        sidebarPath: './sidebars.mjs',
        editUrl: 'https://github.com/kishor-23/study-planner/edit/main/apps/docs/',
      },
      blog: false,
      theme: { customCss: './src/css/custom.css' },
    }],
  ],
  themeConfig: {
    colorMode: { respectPrefersColorScheme: true },
    navbar: {
      title: 'StudyPilot Docs',
      logo: { alt: '', src: 'img/studypilot.svg' },
      items: [
        { type: 'docSidebar', sidebarId: 'docs', label: 'Documentation', position: 'left' },
        { href: 'https://study-pilot.itskishor.workers.dev/', label: 'Open StudyPilot', position: 'right' },
        { href: 'https://github.com/kishor-23/study-planner', label: 'GitHub', position: 'right' },
      ],
    },
  },
}
