import type { Task } from './types'

// Supplemental material written for Practice Desk. It is labelled separately from workbook
// tasks everywhere it appears. Source links point at pages the workbook already uses.

export interface RecallPrompt {
  id: string
  topic: string
  subtopic?: string
  prompt: string
  rubric: string[]
  source: { title: string; url: string }
  minutes: number
}

export const RECALL_PROMPTS: RecallPrompt[] = [
  {
    id: 's-recall-hashset',
    topic: 'Java',
    subtopic: 'Collections and hashing',
    prompt: 'Explain what HashSet.add returns and how you would use it to detect a repeated purchase request ID in one pass.',
    rubric: [
      'add returns true when the element was not already present, false otherwise',
      'One pass: return early the first time add returns false',
      'Average O(1) per add, so O(n) time and O(n) extra space overall',
      'Relies on equals and hashCode of the element type',
    ],
    source: { title: 'Java 21 API · HashSet', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashSet.html' },
    minutes: 10,
  },
  {
    id: 's-recall-hashmap-merge',
    topic: 'Java',
    subtopic: 'Collections and hashing',
    prompt: 'You need the total amount per department from a list of purchase requests. Explain how HashMap.merge does this and how it differs from getOrDefault plus put.',
    rubric: [
      'merge(key, value, Long::sum) inserts the value or combines it with the existing one',
      'getOrDefault + put needs two lookups and an explicit default',
      'Use long (paise) rather than double for money totals',
      'Iteration order of HashMap is not guaranteed',
    ],
    source: { title: 'Java 21 API · HashMap', url: 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html' },
    minutes: 10,
  },
  {
    id: 's-recall-sliding-window',
    topic: 'Data structures and algorithms',
    subtopic: 'Sliding window',
    prompt: 'Describe the sliding-window technique: when it applies, what the two pointers mean and how you know when to shrink the window.',
    rubric: [
      'Applies to contiguous subarrays or substrings with a condition you can update incrementally',
      'Right pointer expands; left pointer shrinks while the window is invalid',
      'Each index enters and leaves the window at most once, so O(n)',
      'State such as counts or a set is updated on both expand and shrink',
    ],
    source: { title: 'LeetCode · Longest Substring Without Repeating Characters', url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/' },
    minutes: 10,
  },
  {
    id: 's-recall-binary-search',
    topic: 'Data structures and algorithms',
    subtopic: 'Binary search',
    prompt: 'State the loop invariant you use for binary search and explain how you avoid an infinite loop and integer overflow.',
    rubric: [
      'Invariant names what is true about lo and hi on every iteration',
      'mid = lo + (hi - lo) / 2 avoids overflow',
      'Each branch must strictly shrink the range (lo = mid + 1 or hi = mid - 1, or hi = mid with lo < hi)',
      'Return value is chosen to match the invariant when the loop ends',
    ],
    source: { title: 'LeetCode · Binary Search', url: 'https://leetcode.com/problems/binary-search/' },
    minutes: 10,
  },
  {
    id: 's-recall-sql-join',
    topic: 'SQL and databases',
    subtopic: 'Joins and aggregation',
    prompt: 'Explain the difference between INNER JOIN and LEFT JOIN using purchase requests and approvals, and what happens to requests with no approval yet.',
    rubric: [
      'INNER JOIN keeps only requests that have at least one matching approval',
      'LEFT JOIN keeps every request; approval columns are NULL when there is no match',
      'Filtering the right table in WHERE turns a LEFT JOIN back into an inner join; filter in ON instead',
      'COUNT(approval.id) counts matches while COUNT(*) counts rows',
    ],
    source: { title: 'SQLBolt · Outer joins', url: 'https://sqlbolt.com/lesson/select_queries_with_outer_joins' },
    minutes: 10,
  },
  {
    id: 's-recall-transactions',
    topic: 'SQL and databases',
    subtopic: 'Transactions',
    prompt: 'Two managers approve the same request at the same moment. Explain what READ COMMITTED allows and how SELECT … FOR UPDATE prevents a double approval.',
    rubric: [
      'READ COMMITTED lets both transactions read the same pending row',
      'FOR UPDATE locks the row so the second transaction waits for the first to commit',
      'After waiting, the second transaction re-checks the status and finds it already approved',
      'Alternative: a conditional UPDATE … WHERE status = pending and check the row count',
    ],
    source: { title: 'PostgreSQL · Explicit locking', url: 'https://www.postgresql.org/docs/current/explicit-locking.html' },
    minutes: 15,
  },
  {
    id: 's-recall-spring-di',
    topic: 'Spring Boot and backend',
    subtopic: 'Spring Boot and HTTP',
    prompt: 'Explain dependency injection in Spring: what a bean is, who creates it and why constructor injection is preferred.',
    rubric: [
      'The IoC container creates and wires beans from configuration and component scanning',
      'Classes declare dependencies instead of constructing them',
      'Constructor injection makes dependencies explicit, final and easy to test',
      'Default scope is singleton, so beans must not hold per-request state',
    ],
    source: { title: 'Spring Framework · Beans introduction', url: 'https://docs.spring.io/spring-framework/reference/core/beans/introduction.html' },
    minutes: 10,
  },
  {
    id: 's-recall-transactional',
    topic: 'Spring Boot and backend',
    subtopic: 'Transactions',
    prompt: 'What does @Transactional do on a service method, and why does calling it from another method in the same class not start a transaction?',
    rubric: [
      'Spring wraps the bean in a proxy that begins and commits or rolls back the transaction',
      'Runtime exceptions roll back by default; checked exceptions do not',
      'A self-call bypasses the proxy, so no transaction starts',
      'Keep the transaction boundary at the service layer',
    ],
    source: { title: 'Spring guide · Managing transactions', url: 'https://spring.io/guides/gs/managing-transactions/' },
    minutes: 10,
  },
  {
    id: 's-recall-idempotency',
    topic: 'Backend system design',
    subtopic: 'Idempotency',
    prompt: 'A client retries "submit purchase request" after a timeout. Explain how an idempotency key prevents a duplicate request.',
    rubric: [
      'Client sends a unique key with the POST and reuses it on retry',
      'Server stores the key with the first response, inside the same transaction as the write',
      'A repeat with the same key returns the stored response without writing again',
      'Keys expire after a window, and a repeat with a different body is rejected',
    ],
    source: { title: 'Stripe API · Idempotent requests', url: 'https://docs.stripe.com/api/idempotent_requests' },
    minutes: 10,
  },
  {
    id: 's-recall-http-status',
    topic: 'Web fundamentals',
    subtopic: 'Spring Boot and HTTP',
    prompt: 'Which HTTP methods are safe and which are idempotent? Which status codes would you return for a created request, a validation error and a missing request?',
    rubric: [
      'GET and HEAD are safe; PUT and DELETE are idempotent but not safe; POST is neither',
      '201 Created with a Location header for a new resource',
      '400 (or 422) for validation errors, with field-level messages',
      '404 for a missing resource; 409 for a state conflict such as approving twice',
    ],
    source: { title: 'MDN · HTTP overview', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview' },
    minutes: 10,
  },
  {
    id: 's-recall-react-state',
    topic: 'React and TypeScript',
    subtopic: 'React form architecture',
    prompt: 'Two sibling components both need the selected purchase request. Explain where the state should live and why duplicating it is a bug waiting to happen.',
    rubric: [
      'Lift the state to the closest common parent and pass it down as props',
      'Store the selected ID, not a copy of the object, to avoid stale duplicates',
      'Siblings change it through a callback prop',
      'Derived values are computed during render, not stored in state',
    ],
    source: { title: 'React · Sharing state between components', url: 'https://react.dev/learn/sharing-state-between-components' },
    minutes: 10,
  },
  {
    id: 's-recall-react-race',
    topic: 'React and TypeScript',
    subtopic: 'Async UI and race conditions',
    prompt: 'A search box fires a request on every keystroke and responses arrive out of order. Explain two ways to keep the UI showing results for the latest query.',
    rubric: [
      'Ignore stale responses with a cleanup flag in the effect',
      'Cancel the previous request with AbortController',
      'Debounce input to reduce the number of requests',
      'Key the results by the query they belong to',
    ],
    source: { title: 'MDN · AbortController', url: 'https://developer.mozilla.org/en-US/docs/Web/API/AbortController' },
    minutes: 10,
  },
  {
    id: 's-recall-combobox',
    topic: 'Frontend system design',
    subtopic: 'Caching and autocomplete',
    prompt: 'List the keyboard interactions and ARIA attributes an accessible autocomplete combobox needs.',
    rubric: [
      'role="combobox" on the input with aria-expanded and aria-controls pointing to the listbox',
      'aria-activedescendant tracks the highlighted option while focus stays in the input',
      'ArrowDown/ArrowUp move, Enter selects, Escape closes or clears',
      'Announce the result count or an empty result',
    ],
    source: { title: 'W3C APG · Combobox pattern', url: 'https://www.w3.org/WAI/ARIA/apg/patterns/combobox/' },
    minutes: 10,
  },
  {
    id: 's-recall-docker-compose',
    topic: 'DevOps and cloud',
    subtopic: 'Docker and Compose',
    prompt: 'Explain what Docker Compose gives you when running the Spring Boot API with PostgreSQL locally, and how the API finds the database.',
    rubric: [
      'One file declares both services, their images, ports and volumes',
      'Services share a default network and reach each other by service name',
      'A named volume keeps database data across restarts',
      'Configuration comes from environment variables, not hard-coded credentials',
    ],
    source: { title: 'Docker · Compose quickstart', url: 'https://docs.docker.com/compose/gettingstarted/' },
    minutes: 10,
  },
  {
    id: 's-recall-testing-levels',
    topic: 'Testing',
    subtopic: 'Integration and browser tests',
    prompt: 'For the approval endpoint, what would you check with a unit test, an integration test with a real database, and a browser test?',
    rubric: [
      'Unit: approval rules and thresholds in isolation, fast and many',
      'Integration: repository queries, transactions and constraints against real PostgreSQL',
      'Browser: one end-to-end path a user takes, few and slower',
      'Each level asserts behaviour, not implementation details',
    ],
    source: { title: 'Spring Boot · Testcontainers', url: 'https://docs.spring.io/spring-boot/reference/testing/testcontainers.html' },
    minutes: 10,
  },
  {
    id: 's-recall-structured-output',
    topic: 'Agentic AI',
    subtopic: 'Spring AI and structured output',
    prompt: 'Your AI assistant summarises a purchase request. Explain why you ask for structured output and what you validate before showing it.',
    rubric: [
      'A schema (for example a Java record) gives typed fields instead of free text',
      'Validate required fields, ranges and enums; reject or retry on failure',
      'Never let the model approve or change data directly; a human confirms',
      'Ground the summary in the request data you passed, and show sources',
    ],
    source: { title: 'Spring AI · Structured output', url: 'https://docs.spring.io/spring-ai/reference/api/structured-output-converter.html' },
    minutes: 10,
  },
]

export interface DesignPrompt {
  id: string
  topic: 'Frontend system design' | 'Backend system design'
  title: string
  prompt: string
  minutes: number
  outline: string[]
  rubric: string[]
  source: { title: string; url: string }
}

export const DESIGN_PROMPTS: DesignPrompt[] = [
  {
    id: 's-design-fe-search',
    topic: 'Frontend system design',
    title: 'Purchase request search with autocomplete',
    prompt:
      'Design the request search box for the approval dashboard. Approvers type a vendor, requester or request number. Results come from GET /api/requests?query=… and the list can hold 20,000 fictional requests.',
    minutes: 45,
    outline: ['Requirements and scope', 'Component tree and state ownership', 'API and data model', 'Rendering and performance', 'Accessibility', 'Failure cases and race conditions'],
    rubric: [
      'State ownership: the query lives in one place (the URL), results are derived, and nothing is duplicated',
      'API: debounced requests, pagination or limit, a defined empty and error response',
      'Accessibility: combobox roles, aria-activedescendant, keyboard map, announced result count',
      'Rendering: virtualised list or capped results, stable keys, no layout shift on load',
      'Race conditions: stale responses ignored or aborted, and the latest query wins',
    ],
    source: { title: 'GreatFrontEnd · System design framework', url: 'https://www.greatfrontend.com/front-end-system-design-playbook/framework' },
  },
  {
    id: 's-design-be-approvals',
    topic: 'Backend system design',
    title: 'Approval service for 12,000 employees',
    prompt:
      'Design the backend for purchase approvals: employees submit requests, managers approve or reject, and finance gets notified. Assume 12,000 users and month-end peaks of 3× the average.',
    minutes: 45,
    outline: ['Requirements and estimates', 'Entities and storage', 'API', 'Consistency and concurrency', 'Reliability and notifications', 'Trade-offs'],
    rubric: [
      'Scale: estimates reads/s and writes/s for the average and the 3× peak',
      'Storage: tables, keys and indexes for request lookup and the approver queue',
      'Consistency: no double approval (row lock or conditional update), with idempotent submit',
      'Reliability: outbox or retry for notifications, and timeouts with backoff',
      'Trade-offs: names one alternative and why it was rejected',
    ],
    source: { title: 'Hello Interview · Delivery framework', url: 'https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery' },
  },
]

export interface ProjectExercise {
  id: string
  topic: string
  title: string
  deliverable: string
  criteria: string[]
  minutes: number
}

export const PROJECT_EXERCISES: ProjectExercise[] = [
  {
    id: 's-project-threshold',
    topic: 'Java',
    title: 'Two-approver rule for large requests',
    deliverable:
      'Add an ApprovalPolicy class: requests at or above ₹50,000 (5,000,000 paise) need two distinct approvers, and smaller ones need one. Use the fictional requests below.',
    criteria: [
      'PR-1001 for ₹12,500 is approved after one approval',
      'PR-1002 for ₹50,000 stays pending after one approval and is approved after a second, different approver',
      'The same approver approving PR-1002 twice is rejected with a clear message',
      'Amounts are stored as long paise, never double',
      'Four JUnit tests cover the cases above and pass',
    ],
    minutes: 60,
  },
]

export interface CodingExercise {
  id: string
  topic: string
  pattern: string
  title: string
  statement: string
  examples: string[]
  minutes: number
}

export const CODING_EXERCISES: CodingExercise[] = [
  {
    id: 's-code-near-duplicates',
    topic: 'Data structures and algorithms',
    pattern: 'Hashing',
    title: 'Near-duplicate purchase requests',
    statement:
      'Given an array of request amounts in paise and an integer k, return true if two requests with the same amount are submitted at most k positions apart. Solve it in O(n) time.',
    examples: ['amounts = [125000, 4000, 125000], k = 2 → true', 'amounts = [125000, 4000, 9900, 125000], k = 2 → false', 'amounts = [], k = 0 → false'],
    minutes: 30,
  },
]

/** All supplemental material as schedulable tasks (origin = supplemental). */
export function supplementalTasks(): Task[] {
  let order = 1_000_000
  const t: Task[] = []
  for (const p of RECALL_PROMPTS)
    t.push({ id: p.id, origin: 'supplemental', kind: 'practice', title: `Concept recall\n${p.prompt}`, topic: p.topic, catalogTopic: p.topic, minutes: p.minutes, url: p.source.url, pattern: p.topic === 'Data structures and algorithms' ? p.subtopic : undefined, weekFocus: p.subtopic, order: order++, tags: ['recall', p.subtopic ?? p.topic] })
  for (const p of DESIGN_PROMPTS)
    t.push({ id: p.id, origin: 'supplemental', kind: 'practice', title: `System design\n${p.title}`, topic: p.topic, catalogTopic: p.topic, minutes: p.minutes, url: p.source.url, order: order++, tags: ['design'] })
  for (const p of PROJECT_EXERCISES)
    t.push({ id: p.id, origin: 'supplemental', kind: 'build', title: `Project work\n${p.title}`, topic: p.topic, catalogTopic: p.topic, minutes: p.minutes, order: order++, tags: ['project'] })
  for (const p of CODING_EXERCISES)
    t.push({ id: p.id, origin: 'supplemental', kind: 'practice', title: `Coding\n${p.title}`, topic: p.topic, catalogTopic: p.topic, minutes: p.minutes, pattern: p.pattern, problemSlug: undefined, order: order++, tags: ['coding', 'offline'] })
  return t
}

export type PracticeMode = 'coding' | 'recall' | 'design' | 'project' | 'lesson'

export function practiceModeOf(task: Task): PracticeMode {
  if (task.id.startsWith('s-recall')) return 'recall'
  if (task.id.startsWith('s-design')) return 'design'
  if (task.id.startsWith('s-code') || task.problemSlug) return 'coding'
  if (task.kind === 'lesson') return 'lesson'
  if (task.kind === 'build' || task.id.startsWith('s-project')) return 'project'
  if (/design/i.test(task.topic) && task.kind === 'practice') return 'design'
  return 'project'
}
