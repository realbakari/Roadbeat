import type { Commute } from './commute'
import { storedList } from './storedList'

// The rider's commute, kept in this browser. `push` records that this browser
// subscribed to push alerts for it (the subscription itself lives with the browser).

export type StoredCommute = Commute & { push?: boolean }

const store = storedList<StoredCommute>('roadbeat-commute')

export function useCommute(): StoredCommute | null {
  return store.use()[0] ?? null
}

export function saveCommute(c: StoredCommute | null) {
  store.write(c ? [c] : [])
}

// Whether the rider hid the "Set up My commute" prompt; the More menu brings it back.
const promptHidden = storedList<true>('roadbeat-commute-prompt-hidden', (x): x is true => x === true)

export function useCommutePromptHidden(): boolean {
  return promptHidden.use().length > 0
}

export function setCommutePromptHidden(hidden: boolean) {
  promptHidden.write(hidden ? [true] : [])
}
