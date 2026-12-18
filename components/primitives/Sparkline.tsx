'use client'

interface SparklineProps {
  data: number[]
  color?: string
}

export function Sparkline({ data, color = '#1f6feb' }: SparklineProps) {
  if (!data?.length) {
    return <div className="h-7 w-20 rounded-[7px] bg-line-2" aria-hidden />
  }

  const width = 80
  const height = 28
  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1
  const points = data.map((value, index) => {
    const x = (width / (data.length - 1)) * index
    const y = height - 2 - ((value - min) / range) * (height - 4)
    return `${x},${y}`
  })
  const last = points[points.length - 1].split(',').map(Number)

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(' ')}
      />
      <circle cx={last[0]} cy={last[1]} r={2.4} fill={color} />
    </svg>
  )
}
