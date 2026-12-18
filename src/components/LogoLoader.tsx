import { useId } from 'react'
import './LogoLoader.css'

const LOGO_SRC = '/contract/logo.png'
const LOGO_WIDTH = 880
const LOGO_HEIGHT = 611
const DEFAULT_WIDTH = 160

/** Globe bounds measured from the original 880×611 logo PNG. */
const GLOBE_CX = 443.5
const GLOBE_CY = 152
const GLOBE_R = 135

interface LogoLoaderProps {
  width?: number
}

export function LogoLoader({ width = DEFAULT_WIDTH }: LogoLoaderProps) {
  const reactId = useId().replace(/:/g, '')
  const revealMaskId = `logo-loader-reveal-${reactId}`
  const globeClipId = `logo-loader-globe-${reactId}`
  const height = (width * LOGO_HEIGHT) / LOGO_WIDTH

  return (
    <svg
      className="logo-loader"
      width={width}
      height={height}
      viewBox={`0 0 ${LOGO_WIDTH} ${LOGO_HEIGHT}`}
      aria-hidden="true"
    >
      <defs>
        <mask id={revealMaskId} maskUnits="userSpaceOnUse">
          <rect
            className="logo-loader-reveal"
            x="0"
            y="0"
            width={LOGO_WIDTH}
            height={LOGO_HEIGHT}
            fill="#fff"
          />
        </mask>
        <clipPath id={globeClipId}>
          <circle cx={GLOBE_CX} cy={GLOBE_CY} r={GLOBE_R} />
        </clipPath>
      </defs>
      <image
        href={LOGO_SRC}
        width={LOGO_WIDTH}
        height={LOGO_HEIGHT}
        mask={`url(#${revealMaskId})`}
      />
      <image
        href={LOGO_SRC}
        width={LOGO_WIDTH}
        height={LOGO_HEIGHT}
        clipPath={`url(#${globeClipId})`}
      />
    </svg>
  )
}
