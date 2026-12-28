import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { after, now, stand } from './clock'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { stand(false); vi.useRealTimers() })

test('a pause holds back what is waiting, and the rest of the wait follows it', () => {
  const run = vi.fn(), start = now()
  after(1000, run)
  vi.advanceTimersByTime(400)
  stand(true)
  vi.advanceTimersByTime(60_000)
  expect(run).not.toHaveBeenCalled()
  expect(now() - start).toBeCloseTo(400)
  stand(false)
  vi.advanceTimersByTime(590)
  expect(run).not.toHaveBeenCalled()
  vi.advanceTimersByTime(20)
  expect(run).toHaveBeenCalledTimes(1)
})
test('what is asked for during a pause begins after it, and can be called off', () => {
  const run = vi.fn(), never = vi.fn()
  stand(true)
  after(100, run); after(100, never)()
  vi.advanceTimersByTime(5000)
  expect(run).not.toHaveBeenCalled()
  stand(false)
  vi.advanceTimersByTime(110)
  expect(run).toHaveBeenCalledTimes(1)
  expect(never).not.toHaveBeenCalled()
})
