import type { Register } from 'claude-code'

// What the last measurement said: the limit windows and the context fill.
type Window = { percent: number; resetsAt: number }
type Usage = {
  fiveHour: Window | null
  week: Window | null
  context: { tokens: number; window: number; percent: number } | null
}

type RateLimit = { kind: string; percentUsed: number; resetsAt?: string }
type Context = { tokens?: number; window: number; percent?: number }

const ME = 'usage-band'
const DAYS =['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam']

// Where each figure turns yellow, then red.
const WARN = { fiveHour: [75, 90], week: [80, 95], context: [70, 85] } as const

const two = (n: number) => String(n).padStart(2, '0')

function clock(at: number, now: number): string {
  const d = new Date(at)
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`
  return d.toDateString() === new Date(now).toDateString() ? time : `${DAYS[d.getDay()]} ${time}`
}

function sized(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e4) return `${Math.round(n / 1e3)}k`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(Math.round(n))
}

function windowOf(limits: readonly RateLimit[], kind: string): Window | null {
  const l = limits.find(x => x.kind === kind)
  if (!l) return null
  const resetsAt = l.resetsAt ? Date.parse(l.resetsAt) : Number.NaN
  return { percent: Math.round(l.percentUsed), resetsAt: Number.isNaN(resetsAt) ? 0 : resetsAt }
}

function measure(limits: readonly RateLimit[], context: Context | undefined): Usage {
  return {
    fiveHour: windowOf(limits, 'five_hour'),
    week: windowOf(limits, 'seven_day'),
    context:
      context && typeof context.tokens === 'number'
        ? {
            tokens: context.tokens,
            window: context.window,
            percent: context.percent ?? Math.round((context.tokens / context.window) * 100),
          }
        : null,
  }
}

function level(percent: number, [warn, alarm]: readonly [number, number]): 'red' | 'yellow' | null {
  return percent >= alarm ? 'red' : percent >= warn ? 'yellow' : null
}

// One window as text; a window past its reset reads 0% until the next reply measures it again.
function windowText(label: string, w: Window, now: number): { text: string; percent: number } {
  if (w.resetsAt && now >= w.resetsAt) return { text: `${label} 0% (réinitialisé)`, percent: 0 }
  return { text: `${label} ${w.percent}%${w.resetsAt ? ` (reset ${clock(w.resetsAt, now)})` : ''}`, percent: w.percent }
}

export const register: Register = on => {
  let usage: Usage = { fiveHour: null, week: null, context: null }

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    try {
      const u = await $.session.usage()
      usage = measure(u.rateLimits, u.context)
    } catch {
      // the first reply brings the figures
    }
    // a window that resets while idle drops back to 0%
    $.clock.every(60_000, () => $.ui.invalidate('ui.render'))
    $.ui.invalidate('ui.render')
    return started
  })

  on('session.measure', async ($, e, next) => {
    usage = measure(e.rateLimits, e.context)
    $.ui.invalidate('ui.render')
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if ((e.surface !== 'terminal' && e.surface !== 'desktop') || e.props.hasSurvey) {
      return next(e)
    }
    const { fiveHour, week, context } = usage
    if (!fiveHour && !week && !context) {
      return next(e)
    }
    const { Box, Text } = $.ui.resolve(e)
    const now = await $.clock.now()

    const parts: { key: string; text: string; color: 'red' | 'yellow' | null }[] = []
    if (fiveHour) {
      const w = windowText('5h', fiveHour, now)
      parts.push({ key: 'five-hour', text: w.text, color: level(w.percent, WARN.fiveHour) })
    }
    if (week) {
      const w = windowText('week', week, now)
      parts.push({ key: 'week', text: w.text, color: level(w.percent, WARN.week) })
    }
    if (context) {
      parts.push({
        key: 'context',
        text: `ctx ${sized(context.tokens)}/${sized(context.window)} (${context.percent}%)`,
        color: level(context.percent, WARN.context),
      })
    }

    return (
      <Box key="usage-band" flexDirection="row">
        {parts.flatMap((p, i) => [
          ...(i ? [<Text key={`sep-${p.key}`} dimColor>{' · '}</Text>] : []),
          <Text key={p.key} color={p.color ?? undefined} dimColor={!p.color} wrap="truncate-end">
            {p.text}
          </Text>,
        ])}
      </Box>
    )
  })

  // The row goes last, under every other row above the prompt.
  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    const isMine = (plugin: string) => plugin === ME || plugin.startsWith(`${ME}@`)
    const mine = e.props.rows.filter(r => isMine(r.plugin))
    if (!mine.length) {
      return next(e)
    }
    const rows = [...e.props.rows.filter(r => !isMine(r.plugin)), ...mine]
    return next({ ...e, props: { ...e.props, rows } })
  })
}
