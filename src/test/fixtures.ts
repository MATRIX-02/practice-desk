import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { templateTasks, validateTemplate } from '../domain/curriculum'
import type { Plan, Template } from '../domain/types'

export function loadTemplate(): Template {
  const raw = JSON.parse(readFileSync(resolve(__dirname, '../../public/curriculum/engineering-40w-v1.json'), 'utf8'))
  const v = validateTemplate(raw, { expectCounts: true })
  if (!v.ok) throw new Error('fixture invalid: ' + JSON.stringify(v.issues.slice(0, 3)))
  return v.template!
}

export const template = loadTemplate()
export const tasks = templateTasks(template)
export const taskById = new Map(tasks.map((t) => [t.id, t]))

export function templatePlan(over: Partial<Plan> = {}): Plan {
  return {
    id: 'p1',
    mode: 'template',
    name: '40-week plan',
    templateId: template.templateId,
    templateVersion: template.schemaVersion,
    startDate: '2026-12-21',
    studyDays: [1, 2, 3, 4, 5, 6],
    dailyMinutes: 150,
    timezone: 'Asia/Kolkata',
    sundayOptional: true,
    pausedDates: [],
    ...over,
  }
}
