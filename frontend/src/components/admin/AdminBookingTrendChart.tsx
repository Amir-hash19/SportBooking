import { useId, useMemo, useState } from 'react'

import type { AdminDashboardTrendPoint } from '../../lib/api/adminDashboard'
import { formatCount, formatTrendDate, formatTrendDateLong } from '../../lib/format/adminDashboard'

type Props = {
  title: string
  description: string
  points: AdminDashboardTrendPoint[]
}

type ChartPoint = {
  date: string
  count: number
  x: number
  y: number
  label: string
  labelLong: string
}

export function AdminBookingTrendChart({ title, description, points }: Props) {
  const gradientId = useId()
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  const { chartPoints, maxValue, total, yTicks, linePath, areaPath } = useMemo(() => {
    const width = 640
    const height = 240
    const padding = { top: 18, right: 20, bottom: 34, left: 42 }
    const innerW = width - padding.left - padding.right
    const innerH = height - padding.top - padding.bottom

    const safePoints = points.length > 0 ? points : []
    const values = safePoints.map((p) => p.count)
    const rawMax = Math.max(0, ...values)
    const niceMax = Math.max(1, rawMax)
    const totalCount = values.reduce((sum, v) => sum + v, 0)

    const ticks = buildTicks(niceMax)

    const plotted: ChartPoint[] = safePoints.map((point, index) => {
      const ratioX = safePoints.length <= 1 ? 0.5 : index / (safePoints.length - 1)
      const x = padding.left + ratioX * innerW
      const y = padding.top + innerH - (point.count / niceMax) * innerH
      return {
        date: point.date,
        count: point.count,
        x,
        y,
        label: formatTrendDate(point.date),
        labelLong: formatTrendDateLong(point.date),
      }
    })

    const line = plotted
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ')
    const area =
      plotted.length > 0
        ? `${line} L ${(padding.left + innerW).toFixed(2)} ${(padding.top + innerH).toFixed(2)} L ${padding.left.toFixed(2)} ${(padding.top + innerH).toFixed(2)} Z`
        : ''

    return {
      chartPoints: plotted,
      maxValue: niceMax,
      total: totalCount,
      yTicks: ticks,
      linePath: line,
      areaPath: area,
    }
  }, [points])

  const width = 640
  const height = 240
  const padding = { top: 18, right: 20, bottom: 34, left: 42 }
  const innerW = width - padding.left - padding.right
  const innerH = height - padding.top - padding.bottom
  const active = activeIndex !== null ? chartPoints[activeIndex] : null

  return (
    <article className="rounded-3xl border border-ink/10 bg-white/75 p-5 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)] sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
            {title}
          </h3>
          <p className="mt-1 text-sm text-stone">{description}</p>
        </div>
        <div className="rounded-2xl bg-sand/80 px-3 py-2 text-right">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-stone">
            Total in range
          </p>
          <p className="mt-1 font-display text-xl font-extrabold text-ink">
            {formatCount(total)}
          </p>
        </div>
      </div>

      {chartPoints.length === 0 ? (
        <div className="mt-6 grid h-56 place-items-center rounded-2xl border border-dashed border-ink/15 bg-cream/60 px-4 text-center">
          <p className="text-sm text-stone">No trend data available.</p>
        </div>
      ) : (
        <div className="mt-5">
          <div className="relative">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="h-auto w-full"
              role="img"
              aria-label={`${title}. Total bookings ${total}.`}
              onMouseLeave={() => setActiveIndex(null)}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="rgb(47 139 104)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="rgb(47 139 104)" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {yTicks.map((tick) => {
                const y = padding.top + innerH - (tick / maxValue) * innerH
                return (
                  <g key={tick}>
                    <line
                      x1={padding.left}
                      x2={padding.left + innerW}
                      y1={y}
                      y2={y}
                      stroke="rgb(10 31 22 / 0.08)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={padding.left - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="rgb(95 107 100)"
                    >
                      {tick}
                    </text>
                  </g>
                )
              })}

              <line
                x1={padding.left}
                x2={padding.left + innerW}
                y1={padding.top + innerH}
                y2={padding.top + innerH}
                stroke="rgb(10 31 22 / 0.14)"
              />

              {areaPath ? <path d={areaPath} fill={`url(#${gradientId})`} /> : null}
              {linePath ? (
                <path
                  d={linePath}
                  fill="none"
                  stroke="rgb(23 98 74)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {chartPoints.map((point, index) => {
                const isActive = index === activeIndex
                return (
                  <g key={point.date}>
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={isActive ? 5 : 3.5}
                      fill={isActive ? 'rgb(217 247 95)' : 'rgb(23 98 74)'}
                      stroke="rgb(10 31 22)"
                      strokeWidth={isActive ? 2 : 1}
                    />
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={14}
                      fill="transparent"
                      tabIndex={0}
                      role="button"
                      aria-label={`${point.labelLong}: ${point.count} bookings`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onFocus={() => setActiveIndex(index)}
                      onBlur={() => setActiveIndex(null)}
                    >
                      <title>{`${point.labelLong}: ${point.count} bookings`}</title>
                    </circle>
                  </g>
                )
              })}

              {chartPoints.map((point, index) => {
                const showLabel =
                  chartPoints.length <= 8 ||
                  index === 0 ||
                  index === chartPoints.length - 1 ||
                  index % Math.ceil(chartPoints.length / 6) === 0
                if (!showLabel) return null
                return (
                  <text
                    key={`${point.date}-label`}
                    x={point.x}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fill="rgb(95 107 100)"
                  >
                    {point.label}
                  </text>
                )
              })}
            </svg>

            {active ? (
              <div
                className="pointer-events-none absolute rounded-xl border border-ink/10 bg-ink px-3 py-2 text-xs text-cream shadow-lg"
                style={{
                  left: `${(active.x / width) * 100}%`,
                  top: `${(active.y / height) * 100}%`,
                  transform: 'translate(-50%, -130%)',
                }}
              >
                <p className="font-semibold">{active.labelLong}</p>
                <p className="mt-0.5 text-cream/75">
                  {formatCount(active.count)} {active.count === 1 ? 'booking' : 'bookings'}
                </p>
              </div>
            ) : null}
          </div>

          <div className="sr-only" aria-live="polite">
            {active ? `${active.labelLong}: ${active.count} bookings.` : ''}
          </div>

          <p className="mt-2 text-xs text-stone">
            Dates are shown in the server-configured calendar day (ISO date) from the API.
          </p>
        </div>
      )}
    </article>
  )
}

function buildTicks(maxValue: number): number[] {
  if (maxValue <= 4) {
    return Array.from({ length: maxValue + 1 }, (_, i) => i)
  }
  const step = Math.ceil(maxValue / 4)
  const ticks = [0, step, step * 2, step * 3, step * 4].filter((v) => v <= maxValue)
  if (ticks[ticks.length - 1] !== maxValue) ticks.push(maxValue)
  return Array.from(new Set(ticks)).sort((a, b) => a - b)
}
