import type { ReactNode } from 'react'
import type { SeasonalThemeId } from './seasonalThemes'

const primary = 'var(--season-art)'
const detail = 'var(--season-detail)'
const ink = 'var(--season-ink)'
const paper = 'var(--season-paper)'

function Flower({ x, y, color = detail }: { x: number; y: number; color?: string }) {
  return <g transform={`translate(${x} ${y})`}>
    <circle cy="-8" r="6" fill={color} /><circle cx="8" r="6" fill={color} />
    <circle cy="8" r="6" fill={color} /><circle cx="-8" r="6" fill={color} />
    <circle r="5" fill={paper} />
  </g>
}

function Plant({ x, y, small = false }: { x: number; y: number; small?: boolean }) {
  return <g transform={`translate(${x} ${y}) scale(${small ? .67 : 1})`}>
    <g className="season-motion season-sway">
      <path d="M0 0Q-3-24 3-47" fill="none" stroke={primary} strokeWidth="3" strokeLinecap="round" />
      <path d="M0-10Q-25-8-26-32Q-8-32 0-10ZM1-25Q7-49 27-46Q26-27 1-25ZM3-41Q-10-52 1-64Q14-57 3-41Z" fill={primary} />
    </g>
  </g>
}

function Book({ x, y, color = primary }: { x: number; y: number; color?: string }) {
  return <g transform={`translate(${x} ${y})`}>
    <path d="M0 3Q22-5 45 8Q66-5 89 3V43Q66 37 45 49Q22 37 0 43Z" fill={color} />
    <path d="M5 0Q23-8 45 5Q66-8 84 0V36Q64 31 45 43Q24 31 5 36Z" fill={paper} />
    <path d="M45 8V40M15 11Q26 9 36 15M15 19Q26 17 36 23M55 15Q65 9 75 11M55 23Q65 17 75 19"
      fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
  </g>
}

const scenes: Record<SeasonalThemeId, ReactNode> = {
  sunrise: <>
    <circle cx="108" cy="61" r="33" fill={detail} className="season-motion season-rise" />
    <path d="M19 100Q54 57 101 87Q139 54 201 100Z" fill={primary} />
    <path d="M29 100Q76 77 119 96Q148 82 187 100" fill="none" stroke={paper} strokeWidth="2" strokeLinecap="round" />
  </>,
  hearts: <>
    <Book x={66} y={49} color={detail} />
    <g transform="translate(109 42) scale(1.65)"><path d="M0 9C-18-1-8-14 0-6C8-14 18-1 0 9Z" fill={primary} /></g>
    <path d="M159 55l7-9m-5 16 12-3" stroke={primary} strokeWidth="2" strokeLinecap="round" />
  </>,
  blossoms: <>
    <path d="M64 96Q80 65 79 46M103 97Q100 58 117 35M139 96Q135 74 154 59"
      stroke={primary} strokeWidth="3" fill="none" strokeLinecap="round" />
    <path d="M81 81Q59 81 57 65Q72 63 81 81ZM102 76Q118 69 132 73Q126 87 102 76ZM141 84Q120 83 121 72Q134 69 141 84Z" fill={primary} />
    <Flower x={79} y={43} /><Flower x={117} y={32} /><Flower x={155} y={55} color={primary} />
  </>,
  garden: <>
    <Plant x={76} y={99} /><Plant x={144} y={99} small />
    <g className="season-motion season-sway">
      <path d="M111 97Q116 75 108 53" stroke={primary} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Flower x={106} y={51} />
    </g>
    <path d="M55 99h111" stroke={ink} opacity=".16" strokeWidth="2" strokeLinecap="round" />
  </>,
  summer: <>
    <g className="season-motion season-rays" stroke={detail} strokeWidth="3" strokeLinecap="round">
      <path d="M111 13v8m0 59v8m-38-38h8m60 0h8M84 23l6 6m42 42 6 6m0-54-6 6m-42 42-6 6" />
    </g>
    <circle cx="111" cy="50" r="23" fill={primary} />
    <g transform="translate(78 100)"><g className="season-motion season-sway">
      <path d="M0 0Q-22-9-29-34Q-3-32 0 0ZM0 0Q10-16 28-14Q19 3 0 0Z" fill={detail} />
    </g></g>
    <g transform="translate(145 100)"><g className="season-motion season-sway">
      <path d="M0 0Q-8-12-26-13Q-18 3 0 0ZM0 0Q6-24 32-31Q30-7 0 0Z" fill={detail} />
    </g></g>
  </>,
  monsoon: <>
    <path d="M113 55v32a8 8 0 0 0 16 0M113 24v-6" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
    <path d="M56 57a57 35 0 0 1 114 0Q151 47 132 57Q113 47 94 57Q75 47 56 57Z" fill={primary} />
    <path d="M94 57Q94 31 113 22Q132 31 132 57Q113 47 94 57Z" fill={detail} />
    <path d="M73 102h59m11 0h16" stroke={primary} strokeWidth="2" opacity=".58" strokeLinecap="round" />
  </>,
  greenery: <>
    <Plant x={96} y={81} /><Plant x={131} y={84} small />
    <path d="M76 79h72l-9 24H85Z" fill={detail} />
    <path d="M75 79h74" stroke={ink} strokeWidth="2" strokeLinecap="round" opacity=".45" />
    <path d="M60 105h103" stroke={primary} strokeWidth="2" strokeLinecap="round" opacity=".6" />
  </>,
  exploration: <>
    <path d="M33 93c38 4 26-39 54-22 22 13-13 29-14 9-1-17 27-29 39-33" fill="none"
      stroke={primary} strokeWidth="2" strokeLinecap="round" strokeDasharray="4 6" />
    <g transform="translate(139 49)"><g className="season-motion season-drift">
      <path d="M-38 0l76-25-29 58-12-19-18 6 4-13Z" fill={detail} />
      <path d="M-38 0l76-25-41 39-14-7Z" fill={paper} />
      <path d="M-17 7l55-32-59 45Z" fill={primary} />
    </g></g>
  </>,
  stationery: <>
    <Book x={68} y={55} />
    <g transform="translate(142 45) rotate(24)"><g className="season-motion season-bob">
      <path d="M-4-21h8v32l-4 8-4-8Z" fill={detail} />
      <path d="M-4 11h8l-4 8Z" fill={ink} />
      <rect x="-4" y="-23" width="8" height="6" rx="2" fill={primary} />
    </g></g>
    <path d="M65 55q-8-8 0-14l9-6q6-3 8 1q2 4-2 7l-8 6" stroke={detail} fill="none" strokeWidth="2" />
  </>,
  lanterns: <>
    <path d="M80 7v22m64-22v37" stroke={ink} opacity=".42" strokeWidth="2" />
    <rect x="51" y="29" width="58" height="49" rx="17" fill={primary} />
    <rect x="59" y="34" width="42" height="39" rx="15" fill={detail} className="season-motion season-glow" />
    <path d="M68 29h24m-24 49h24m-12 1v10m-5 1h10" stroke={ink} strokeWidth="2" fill="none" strokeLinecap="round" opacity=".6" />
    <rect x="123" y="44" width="42" height="36" rx="12" fill={primary} />
    <rect x="129" y="49" width="30" height="26" rx="10" fill={detail} className="season-motion season-glow" />
    <path d="M134 44h20m-20 36h20m-10 1v8" stroke={ink} strokeWidth="2" strokeLinecap="round" opacity=".6" />
  </>,
  leaves: <>
    <Book x={50} y={54} color={detail} />
    <path d="M170 62h9a8 8 0 0 1 0 16h-8" fill="none" stroke={primary} strokeWidth="4" />
    <path d="M144 58h28v22q0 8-14 8t-14-8Z" fill={primary} />
    <path d="M151 51q-5-6 1-13m9 13q-5-6 1-13" fill="none" stroke={detail} strokeLinecap="round" strokeWidth="2"
      className="season-motion season-rise" />
  </>,
  winter: <>
    <path d="M4 106Q36 91 77 98Q126 108 157 97Q188 84 220 100V115H4Z" fill={paper} />
    <path d="M157 87h11v15h-11z" fill="#99654d" />
    <path d="M162 20l-19 30h9l-17 23h10l-15 19h64l-15-19h10l-17-23h9Z" fill="#477f71" />
    <path d="M162 20l-19 30h13l6-5 7 5h12Z" fill={paper} />
    <circle cx="153" cy="66" r="3" fill="#f0c679" /><circle cx="173" cy="77" r="3" fill="#dc8f91" />
    <g transform="translate(14 51)">
      <path d="M17 35h21v14H17z" fill="#ad3447" />
      <path d="M16 45h10v5H14q0-4 2-5m13 0h10q3 1 3 5H29z" fill="#28242d" />
      <path d="M11 40V30q0-12 16-12t16 12v10Z" fill="#bd4051" />
      <path d="M15 29Q6 24 3 13" fill="none" stroke="#bd4051" strokeWidth="8" strokeLinecap="round" />
      <path d="M1 16l7-2" stroke={paper} strokeWidth="4" strokeLinecap="round" />
      <path d="M0 13-2 8q-1-3 1-3l2 3-1-6q0-2 2-2l2 6V1q2-2 3 0l1 7 2-2q2 0 2 2l-5 6Z" fill={paper} />
      <path d="M13 34h28v5H13Z" fill="#28242d" />
      <rect x="24" y="33" width="7" height="7" rx="1" fill="none" stroke="#edbd73" strokeWidth="1.6" />
      <path d="M12 41h30" stroke={paper} strokeWidth="4" strokeLinecap="round" />
      <circle cx="28" cy="13" r="12" fill="#edb79c" />
      <path d="M16 15q5 4 12 1 7 3 12-1v4q-1 9-12 11-11-2-12-11Z" fill={paper} />
      <path d="M25 20q3 3 6 0" fill="none" stroke="#833b42" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M16 8q4-19 18-15 7 2 11 14l-7-1-3-4-1 6Z" fill="#bd4051" />
      <path d="M16 8q11-3 22 0" stroke={paper} strokeWidth="4" strokeLinecap="round" />
      <circle cx="45" cy="7" r="3.5" fill={paper} />
      <circle cx="24" cy="13" r="1.2" fill="var(--winter-eye)" /><circle cx="32" cy="13" r="1.2" fill="var(--winter-eye)" />
    </g>
    <path d="M84 78 62 62m65 16 20-14" stroke={ink} opacity=".65" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="106" cy="80" r="24" fill={paper} stroke={primary} strokeWidth="2" />
    <circle cx="106" cy="48" r="17" fill={paper} stroke={primary} strokeWidth="2" />
    <path d="M88 41h36m-30-3V25h24v13" fill={detail} stroke={detail} strokeWidth="4" strokeLinecap="round" />
    <path d="M89 61q17 8 35 0v6q-16 7-35 0Z" fill={detail} />
    <path d="M113 65h9l1 17-8 2Z" fill={detail} className="season-motion season-sway" />
    <path d="M107 53l12 3-12 3Z" fill="#d59156" />
    <circle cx="101" cy="47" r="1.7" fill="var(--winter-eye)" /><circle cx="112" cy="47" r="1.7" fill="var(--winter-eye)" />
    <circle cx="106" cy="77" r="2" fill={primary} /><circle cx="106" cy="87" r="2" fill={primary} />
    <g transform="translate(174 84)">
      <rect width="27" height="20" rx="3" fill="#c9697c" /><path d="M13.5 0v20" stroke="#f4ce83" strokeWidth="4" />
      <path d="M13 1Q2-1 7-6Q12-7 13 1Q15-8 20-5Q24-1 13 1Z" fill="#f4ce83" />
    </g>
    <g transform="translate(148 95)"><rect width="21" height="15" rx="2" fill="#a496cd" />
      <path d="M10 0v15M0 6h21" stroke={paper} strokeWidth="2.5" />
    </g>
  </>,
}

const particles: Record<SeasonalThemeId, { shape: ReactNode; motion: 'drift' | 'fall' | 'rain' | 'bob' | 'glow' }> = {
  sunrise: { shape: <path d="M-9 4a4 4 0 0 1 1-8 6 6 0 0 1 11-1 5 5 0 1 1 4 9Z" />, motion: 'drift' },
  hearts: { shape: <path d="M0 8C-16-1-7-11 0-5C7-11 16-1 0 8Z" />, motion: 'bob' },
  blossoms: { shape: <path d="M0 8C-11 0-4-10 3-7Q10-1 0 8Z" />, motion: 'fall' },
  garden: { shape: <path d="M0 2C-13 1-12-10-6-8Q-2-7 0-2Q3-9 9-7C15-2 7 4 0 2C-4 11-10 6 0 2C10 6 4 11 0 2Z" />, motion: 'drift' },
  summer: { shape: <path d="M0-9Q1-1 9 0Q1 1 0 9Q-1 1-9 0Q-1-1 0-9Z" />, motion: 'glow' },
  monsoon: { shape: <path d="M0-8Q-6 0-4 4Q0 9 4 4Q6 0 0-8Z" />, motion: 'rain' },
  greenery: { shape: <path d="M0-8Q-6 0-4 4Q0 9 4 4Q6 0 0-8Z" />, motion: 'rain' },
  exploration: { shape: <path d="M-11-1 11-8 4 9 0 3-6 6-4 1Z" />, motion: 'drift' },
  stationery: { shape: <path d="M-3-9h6V4L0 10l-3-6Z" />, motion: 'bob' },
  lanterns: { shape: <path d="M0-9Q1-1 9 0Q1 1 0 9Q-1 1-9 0Q-1-1 0-9Z" />, motion: 'glow' },
  leaves: { shape: <path d="M-7 7Q-10-9 8-8Q10 7-7 7ZM-8 9 4-4" />, motion: 'fall' },
  winter: { shape: <path d="M0-8V8M-7-4 7 4M7-4-7 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />, motion: 'fall' },
}

// Different speeds keep particles in the same illustration from moving in lockstep.
const particleSeconds: Record<SeasonalThemeId, number> = {
  sunrise: 15, hearts: 10, blossoms: 9, garden: 12, summer: 8, monsoon: 3,
  greenery: 5, exploration: 13, stationery: 9, lanterns: 7, leaves: 11, winter: 8,
}
const particleOffsets = [0, 1.8, .7, 2.6, 1.3, 3.2, .4]

export function SeasonalIllustration({ theme }: { theme: SeasonalThemeId }) {
  const { shape, motion } = particles[theme]
  return <>
    {theme === 'winter' ? <>
      <svg className="seasonal-winter-ground" viewBox="0 0 900 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M0 68Q94 53 175 80T365 85Q475 49 565 74T730 69Q809 38 900 57V120H0Z" fill="var(--winter-drift)" />
        <path d="M0 98Q110 77 200 101T381 106Q492 84 587 99T761 92Q833 74 900 89V120H0Z" fill="var(--winter-snowbank)" />
      </svg>
      <svg className="seasonal-mark seasonal-winter-pines" viewBox="0 0 140 115" aria-hidden="true" focusable="false">
        <circle cx="100" cy="30" r="13" fill="var(--winter-moon)" />
        <path d="M32 38 14 66h8L8 88h50L44 66h7ZM101 51 84 75h8L78 94h46l-14-19h8Z" fill="var(--winter-drift)" />
        <path d="M62 17 39 50h10L30 77h12L24 99h76L82 77h12L75 50h10Z" fill="var(--winter-pine)" />
        <path d="M62 17 39 50l16-5 7 5 10-5 13 5Z" fill="var(--winter-snowbank)" />
        <path d="M16 106q31-8 54-4t58-5v18H16Z" fill="var(--winter-snowbank)" />
      </svg>
    </> : <svg className="seasonal-mark" aria-hidden="true" focusable="false" viewBox="0 0 96 90">
      <path d="M18 58Q20 17 57 21Q86 24 83 56Q79 80 47 78Q19 77 18 58Z" fill={paper} />
      <g transform="translate(50 53) rotate(-15) scale(2.05)" color={primary} fill={primary}>
        <g className={`season-motion season-${motion}`}>{shape}</g>
      </g>
      <circle cx="22" cy="29" r="3" fill={detail} /><circle cx="76" cy="20" r="2" fill={primary} />
    </svg>}
    <svg className="seasonal-scene" aria-hidden="true" focusable="false" viewBox="0 0 220 115">
      <ellipse cx="112" cy="99" rx="79" ry="9" fill={primary} opacity=".15" />
      {scenes[theme]}
      {theme === 'winter' && [[12, 17, 1.3], [36, 9, 1.7], [62, 30, 1.2], [88, 12, 1.8],
        [110, 25, 1.1], [148, 14, 1.5], [174, 26, 1.9], [193, 8, 1.2], [215, 31, 1.6]]
        .map(([x, y, radius], index) =>
          <circle key={x} cx={x} cy={y} r={radius} fill="var(--winter-flurry)"
            className="season-motion season-snow-ball"
            style={{ animationDelay: `${-index * 1.17}s`, animationDuration: `${5 + index % 4}s` }} />)}
      {(theme === 'winter'
        ? [[19, 13, .54], [55, 41, .43], [76, 23, .52], [127, 11, .43], [142, 54, .48], [199, 22, .62], [210, 64, .46]]
        : [[33, 36, .7], [181, 21, .6], [193, 64, .85], [48, 67, .42]]).map(([x, y, scale], index) =>
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}
          fill={index % 2 ? primary : detail} color={index % 2 ? primary : detail}>
          <g className={`season-motion season-particle season-${theme === 'winter' ? 'snow' : motion}`}
            style={{
              animationDelay: `${-(index * 2.1 + .5)}s`,
              animationDuration: `${particleSeconds[theme] + particleOffsets[index]}s`,
            }}>{shape}</g>
        </g>)}
    </svg>
  </>
}
