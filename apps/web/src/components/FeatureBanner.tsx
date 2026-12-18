import type { ReactNode } from 'react'
import { useSeasonalPreference } from '../appearancePreferences'
import { useIllustrationMotion } from './useIllustrationMotion'
import './featureBanner.css'

const artwork = {
  materials: <>
    <rect x="25" y="66" width="110" height="18" rx="5" fill="#af8051" />
    <path d="M35 70h94v10H35z" fill="#fff4d8" />
    <rect x="41" y="49" width="95" height="15" rx="4" fill="#d1a351" />
    <g className="feature-float"><path d="M34 31h88a5 5 0 0 1 5 5v10H34z" fill="#7771a4" /><path d="M40 36h77v6H40z" fill="#fff4d8" /></g>
  </>,
  flashcards: <>
    <rect x="43" y="40" width="86" height="49" rx="8" fill="#76aa94" transform="rotate(9 86 65)" />
    <g className="feature-float"><rect x="29" y="24" width="90" height="51" rx="8" fill="#c2e5cf" stroke="#49836b" strokeWidth="2" />
      <path d="M47 49l8 8 14-17m10 6h23m-23 10h15" fill="none" stroke="#356951" strokeWidth="3" strokeLinecap="round" /></g>
  </>,
  quizzes: <>
    <g className="feature-float"><rect x="42" y="19" width="67" height="72" rx="9" fill="#f2f7ff" stroke="#6c99c2" strokeWidth="2" />
      <rect x="62" y="13" width="27" height="12" rx="4" fill="#6c99c2" />
      <path d="M55 44l4 4 7-9m-11 25 4 4 7-9m9-15h20m-20 20h20" fill="none" stroke="#547eab" strokeWidth="3" strokeLinecap="round" /></g>
    <path d="M101 75l25-36 8 6-25 36-11 6z" fill="#dcb273" />
  </>,
  notes: <>
    <rect x="33" y="18" width="75" height="73" rx="8" fill="#a894cb" />
    <path d="M47 18v73m11-50h36m-36 12h36m-36 12h24" stroke="#f3edfb" strokeWidth="3" strokeLinecap="round" />
    <g className="feature-pen"><path d="M91 78l33-46 9 6-33 45-13 7z" fill="#e5b184" /><path d="M87 90l4-12 9 5z" fill="#584875" /></g>
  </>,
  analytics: <>
    <path d="M35 22v65h100" fill="none" stroke="#ab7768" strokeWidth="3" strokeLinecap="round" />
    <g className="feature-bars"><rect x="49" y="60" width="17" height="24" rx="3" fill="#d49b84" />
      <rect x="76" y="47" width="17" height="37" rx="3" fill="#be7e70" />
      <rect x="103" y="30" width="17" height="54" rx="3" fill="#927cb3" /></g>
  </>,
}

export default function FeatureBanner({ feature, children }: { feature: keyof typeof artwork; children: ReactNode }) {
  const animate = useSeasonalPreference('animations')
  const { banner, motion } = useIllustrationMotion(animate)
  return <div className="feature-banner" data-feature={feature} data-motion={motion} ref={banner}>
    <div className="feature-copy">{children}</div>
    <svg viewBox="0 0 160 105" aria-hidden="true" focusable="false">
      <ellipse cx="85" cy="89" rx="62" ry="9" fill="currentColor" opacity=".1" />
      {artwork[feature]}
    </svg>
  </div>
}
