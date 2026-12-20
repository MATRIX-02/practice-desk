import { describe, expect, it } from 'vitest'
import { isCodeTask } from '../codeTasks'
import { supplementalTasks } from '../content'
import { taskById } from '../../test/fixtures'

const code = (id: string) => isCodeTask(taskById.get(id) ?? supplementalTasks().find((t) => t.id === id)!)

describe('which tasks get the code workspace', () => {
  it('coding problems and code-building tasks do', () => {
    for (const id of ['d004-practice', 'd004-build', 'd003-practice', 'd045-build', 'd082-build', 'd114-build', 'd173-build', 'd174-practice', 'd123-build', 'd158-build', 'd206-build', 's-code-near-duplicates', 's-project-threshold'])
      expect(code(id), id).toBe(true)
  })
  it('lessons, setup, diagrams, writing, talks and interview prep do not', () => {
    for (const id of ['d004-lesson', 'd001-practice', 'd006-practice', 'd072-practice', 'd115-build', 'd144-build', 'd169-build', 'd216-build', 'd215-build', 'd054-practice', 'd117-build', 'd240-build', 'd240-practice', 's-recall-hashset', 's-design-fe-search'])
      expect(code(id), id).toBe(false)
  })
})
