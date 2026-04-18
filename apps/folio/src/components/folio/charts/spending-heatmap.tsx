'use client'

import { useState, useMemo } from 'react'
import { useTheme } from '@/shared/theme/theme-provider'

interface Transaction {
  description: string
  amount: number
  account: string
  category: string
}

interface DayData {
  date: string
  amount: number
  transactions?: Transaction[]
}

interface Props {
  data: DayData[]
  cellHeight?: number
  /**
   * When true, cells ignore `cellHeight` and become square (aspect-ratio 1:1),
   * matching the calendar look used on the per-account detail page.
   */
  squareCells?: boolean
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// Terracotta color scale: light to dark
function getHeatColor(value: number, max: number, isDark: boolean): string {
  if (value === 0) return isDark ? '#1E1B18' : '#F5F2EF'
  const t = Math.min(value / max, 1)
  // Interpolate from light (#F5DDD9) to dark (#8B4438) terracotta
  const r = Math.round(245 + (139 - 245) * t)
  const g = Math.round(221 + (68 - 221) * t)
  const b = Math.round(217 + (56 - 217) * t)
  return `rgb(${r},${g},${b})`
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}

// Returns 0=Mon..6=Sun
function getDayOfWeek(dateStr: string): number {
  const d = new Date(dateStr)
  const day = d.getDay() // 0=Sun..6=Sat
  return day === 0 ? 6 : day - 1
}

function getWeekIndex(dateStr: string, firstDate: string): number {
  const start = new Date(firstDate)
  const startMon = new Date(start)
  const startDow = getDayOfWeek(firstDate)
  startMon.setDate(start.getDate() - startDow) // go back to Monday of first week

  const d = new Date(dateStr)
  const diff = Math.floor((d.getTime() - startMon.getTime()) / (7 * 24 * 60 * 60 * 1000))
  return diff
}

const CATEGORY_COLORS: Record<string, string> = {
  Food: '#C4A55A',
  Transport: '#8A7F76',
  Shopping: '#C4786A',
  Health: '#7A9B76',
  Entertainment: '#9B7ABE',
  Utilities: '#6A8FB0',
  Other: '#A09890',
}

function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] ?? CATEGORY_COLORS.Other
}

export function SpendingHeatmap({ data, cellHeight = 20, squareCells = false }: Props) {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const { maxAmount, avgAmount, weeks, sortedDates } = useMemo(() => {
    if (data.length === 0) return { maxAmount: 0, avgAmount: 0, weeks: 0, sortedDates: [] }

    const sortedDates = [...data].sort((a, b) => a.date.localeCompare(b.date))
    const totalAmount = data.reduce((s, d) => s + d.amount, 0)
    const avgAmount = totalAmount / data.length
    const maxAmount = Math.max(...data.map(d => d.amount))

    const firstDate = sortedDates[0].date
    const lastWeekIdx = getWeekIndex(sortedDates[sortedDates.length - 1].date, firstDate)

    return { maxAmount, avgAmount, weeks: lastWeekIdx + 1, sortedDates, firstDate }
  }, [data])

  const firstDate = sortedDates[0]?.date

  // Build grid: weeks x 7 days
  const grid = useMemo(() => {
    if (!firstDate) return []
    const byDate = new Map(data.map(d => [d.date, d]))
    const rows: (DayData | null)[][] = Array.from({ length: weeks }, () => Array(7).fill(null))

    for (const day of data) {
      const col = getDayOfWeek(day.date)
      const row = getWeekIndex(day.date, firstDate)
      if (row >= 0 && row < weeks) {
        rows[row][col] = day
      }
    }
    return rows
  }, [data, weeks, firstDate])

  const selectedDay = selectedDate ? data.find(d => d.date === selectedDate) : null
  const dailyAvg = avgAmount

  // Colors
  const bgColor = isDark ? '#1A1612' : '#FAF8F5'
  const borderColor = isDark ? '#2E2A25' : '#EDE8E3'
  const textPrimary = isDark ? '#E8E2DA' : '#3D3531'
  const textMuted = isDark ? '#6B625A' : '#A09890'
  const panelBg = isDark ? '#221E1A' : '#FFFFFF'

  return (
    <div className="flex gap-4" style={{ fontFamily: 'Inter, -apple-system, sans-serif' }}>
      {/* Calendar */}
      <div className="flex-1 min-w-0">
        {/* Day headers */}
        <div className="grid mb-1" style={{ gridTemplateColumns: `repeat(7, 1fr)`, gap: 2 }}>
          {DAYS.map(day => (
            <div
              key={day}
              className="text-center"
              style={{ fontSize: 9, color: textMuted, paddingBottom: 2 }}
            >
              {day}
            </div>
          ))}
        </div>

        {/* Weeks */}
        <div className="flex flex-col gap-[2px]">
          {grid.map((week, wi) => (
            <div key={wi} className="grid" style={{ gridTemplateColumns: `repeat(7, 1fr)`, gap: 2 }}>
              {week.map((day, di) => {
                const isSelected = day?.date === selectedDate
                return (
                  <div
                    key={di}
                    onClick={() => {
                      if (day) setSelectedDate(day.date === selectedDate ? null : day.date)
                    }}
                    style={{
                      ...(squareCells ? { aspectRatio: '1' } : { height: cellHeight }),
                      borderRadius: 3,
                      backgroundColor: day
                        ? getHeatColor(day.amount, maxAmount, isDark)
                        : isDark ? '#1E1B18' : '#F5F2EF',
                      cursor: day ? 'pointer' : 'default',
                      outline: isSelected ? `2px solid ${isDark ? '#E8E2DA' : '#3D3531'}` : 'none',
                      outlineOffset: 1,
                      transition: 'opacity 0.15s',
                      opacity: selectedDate && !isSelected ? 0.6 : 1,
                    }}
                    title={day ? `${day.date}: $${day.amount.toLocaleString()}` : ''}
                  />
                )
              })}
            </div>
          ))}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-1 mt-2">
          <span style={{ fontSize: 9, color: textMuted }}>Less</span>
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((t, i) => (
            <div
              key={i}
              style={{
                width: 12,
                height: 12,
                borderRadius: 2,
                backgroundColor: getHeatColor(t * maxAmount, maxAmount, isDark),
              }}
            />
          ))}
          <span style={{ fontSize: 9, color: textMuted }}>More</span>
        </div>
      </div>

      {/* Side panel */}
      {selectedDay && (
        <div
          className="w-56 shrink-0 rounded-lg p-3"
          style={{ backgroundColor: panelBg, border: `1px solid ${borderColor}` }}
        >
          {/* Day header */}
          <div className="mb-3">
            <div style={{ fontSize: 11, fontWeight: 600, color: textPrimary, lineHeight: 1.4 }}>
              {formatDate(selectedDay.date)}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: textPrimary, marginTop: 2 }}>
              ${selectedDay.amount.toLocaleString()}
            </div>
            {dailyAvg > 0 && (
              <div style={{ fontSize: 10, color: selectedDay.amount > dailyAvg * 1.5 ? '#C4786A' : textMuted, marginTop: 2 }}>
                {selectedDay.amount > dailyAvg
                  ? `${(selectedDay.amount / dailyAvg).toFixed(1)}x your daily average`
                  : 'Below daily average'}
              </div>
            )}
          </div>

          {/* Transactions */}
          {selectedDay.transactions && selectedDay.transactions.length > 0 ? (
            <div className="flex flex-col gap-2">
              {selectedDay.transactions.map((tx, i) => (
                <div key={i} className="flex flex-col gap-0.5">
                  <div className="flex items-start justify-between gap-1">
                    <span
                      style={{ fontSize: 10, color: textPrimary, lineHeight: 1.3, flex: 1, minWidth: 0 }}
                      className="truncate"
                    >
                      {tx.description}
                    </span>
                    <span style={{ fontSize: 10, fontWeight: 600, color: textPrimary, whiteSpace: 'nowrap' }}>
                      ${tx.amount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className="px-1.5 py-0.5 rounded-full"
                      style={{
                        fontSize: 8,
                        backgroundColor: getCategoryColor(tx.category) + '22',
                        color: getCategoryColor(tx.category),
                        fontWeight: 500,
                      }}
                    >
                      {tx.category}
                    </span>
                    <span style={{ fontSize: 9, color: textMuted }}>{tx.account}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 10, color: textMuted }}>No transaction details available</div>
          )}
        </div>
      )}

      {/* Empty state panel placeholder */}
      {!selectedDay && (
        <div
          className="w-56 shrink-0 rounded-lg p-3 flex items-center justify-center"
          style={{ backgroundColor: isDark ? '#1E1B18' : '#F5F2EF', border: `1px dashed ${borderColor}` }}
        >
          <p style={{ fontSize: 10, color: textMuted, textAlign: 'center' }}>
            Click a day to see transactions
          </p>
        </div>
      )}
    </div>
  )
}
