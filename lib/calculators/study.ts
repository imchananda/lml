const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000

function toBangkokDateKey(date: Date | string): string {
  const d = new Date(date)
  const bkk = new Date(d.getTime() + BANGKOK_OFFSET_MS)
  const y = bkk.getUTCFullYear()
  const m = String(bkk.getUTCMonth() + 1).padStart(2, '0')
  const day = String(bkk.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function toBangkokDayIndex(date: Date | string): number {
  const d = new Date(date)
  const bkk = new Date(d.getTime() + BANGKOK_OFFSET_MS)
  return Math.floor(Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate()) / 86_400_000)
}

export function calculateDaysUntil(targetDate: Date | string | null): number | null {
  if (!targetDate) return null
  const targetIdx = toBangkokDayIndex(targetDate)
  const todayIdx = toBangkokDayIndex(new Date())
  return Math.max(0, targetIdx - todayIdx)
}

export function calculateReadingProgress(books: { currentPage: number; totalPages: number }[]): number {
  if (books.length === 0) return 0
  const totalPages = books.reduce((sum, b) => sum + b.totalPages, 0)
  const readPages = books.reduce((sum, b) => sum + b.currentPage, 0)
  if (totalPages === 0) return 0
  return Math.min(100, Math.round((readPages / totalPages) * 100))
}

export function calculateAverageScore(scores: { score: number; maxScore: number }[]): number {
  const valid = scores.filter((s) => s.maxScore > 0)
  if (valid.length === 0) return 0
  const percentages = valid.map((s) => (s.score / s.maxScore) * 100)
  const sum = percentages.reduce((acc, pct) => acc + pct, 0)
  return Math.round(sum / valid.length)
}

export function calculateStudyStreak(sessions: { date: Date | string }[]): number {
  if (sessions.length === 0) return 0

  // Unique Bangkok calendar days sorted descending (newest first)
  const dayIndices = Array.from(new Set(sessions.map((s) => toBangkokDayIndex(s.date)))).sort((a, b) => b - a)
  if (dayIndices.length === 0) return 0

  const todayIdx = toBangkokDayIndex(new Date())
  const yesterdayIdx = todayIdx - 1

  // If newest session is older than yesterday, streak is broken
  if (dayIndices[0] !== todayIdx && dayIndices[0] !== yesterdayIdx) {
    return 0
  }

  let streak = 1
  for (let i = 1; i < dayIndices.length; i++) {
    if (dayIndices[i] === dayIndices[i - 1] - 1) {
      streak++
    } else {
      break
    }
  }

  return streak
}

export function getBangkokTodayKey(): string {
  return toBangkokDateKey(new Date())
}
