export default {
  title: 'StudyPilot Docs',
  tagline: 'Learn StudyPilot, from your first study session to running your own deployment.',
  url: process.env.DOCS_SITE_URL || 'https://studypilot-docs.pages.dev',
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
        { href: 'https://study-planner.kishorkishor2003.workers.dev/', label: 'Open StudyPilot', position: 'right' },
        { href: 'https://github.com/kishor-23/study-planner', label: 'GitHub', position: 'right' },
      ],
    },
  },
}
