import { computed, reactive, watch } from 'vue'
import { findItem, findStore, isOrderable, taxRateFor } from './lib/catalog'
import { defaultSelection, groupApplies, isStale, lineCents, setLevel, togglePick, totals } from './lib/pricing'

// One persisted store for the guest's store choice, the bag and the meal being built.
// This is what makes a refresh or the back gesture safe (the #1 bug in the app we analysed).
const KEY = 'guacado.order.v1'

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}')
    return {
      storeSlug: isOrderable(findStore(raw.storeSlug)) ? raw.storeSlug : null,
      lines: (raw.lines ?? []).filter((l) => findItem(l.itemSlug)),
      utensils: !!raw.utensils,
      guestName: typeof raw.guestName === 'string' ? raw.guestName : '',
      // A draft saved under an older menu (renamed or removed options) is dropped, not half-loaded.
      draft: raw.draft && findItem(raw.draft.itemSlug) && !isStale(findItem(raw.draft.itemSlug), raw.draft.selections) ? raw.draft : null,
    }
  } catch {
    return { storeSlug: null, lines: [], draft: null, utensils: false, guestName: '' }
  }
}

const state = reactive(load())
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* private mode: the order still works for this session */
  }
}
watch(state, save, { deep: true })

const uid = () => Math.random().toString(36).slice(2, 10)

const firstName = (name) => name.trim().split(/\s+/)[0]
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
// A meal is the guest's own when it has no name, or the name is theirs (full or first name).
const isOwnName = (name = '') => !name.trim() || (!!state.guestName.trim() && (same(name, state.guestName) || same(name, firstName(state.guestName))))
// `mine` is stored on the line so that renaming the guest does not split their bag.
const isMine = (line) => line.mine === true || isOwnName(line.label)

export function useOrder() {
  const store = computed(() => findStore(state.storeSlug))
  const count = computed(() => state.lines.reduce((n, l) => n + l.qty, 0))
  const subtotal = computed(() => state.lines.reduce((sum, l) => sum + lineCents(findItem(l.itemSlug), l), 0))
  // Tax uses the store's confirmed rate, else a sample state rate (flagged as estimated).
  const totalsFor = (tipPct = 0) => ({
    ...totals(subtotal.value, { rate: taxRateFor(store.value), tipPct }),
    taxEstimated: store.value?.taxRate == null,
  })

  const draftItem = computed(() => (state.draft ? findItem(state.draft.itemSlug) : null))
  const draftUnit = computed(() => (draftItem.value ? lineCents(draftItem.value, { selections: state.draft.selections, qty: 1 }) : 0))

  function chooseStore(slug) {
    if (!isOrderable(findStore(slug))) return false
    if (state.storeSlug !== slug) state.storeSlug = slug
    return true
  }

  /** Start (or resume) a draft for an item. `fromLine` loads a bag line for editing. */
  function openDraft(itemSlug, fromLine = null) {
    if (state.draft && state.draft.itemSlug === itemSlug && state.draft.editId === (fromLine?.id ?? null)) return state.draft
    const item = findItem(itemSlug)
    state.draft = fromLine
      ? { itemSlug, selections: JSON.parse(JSON.stringify(fromLine.selections)), label: fromLine.mine && state.guestName.trim() ? state.guestName.trim().slice(0, 30) : fromLine.label, qty: fromLine.qty, editId: fromLine.id, extras: [], event: fromLine.event ?? null }
      : { itemSlug, selections: defaultSelection(item), label: '', qty: item.minPeople ?? 1, editId: null, extras: [], event: null }
    return state.draft
  }

  function pick(groupKey, name) {
    const g = draftItem.value.groups.find((x) => x.key === groupKey)
    state.draft.selections[groupKey] = togglePick(g, state.draft.selections[groupKey] ?? [], name)
    // Drop choices that no longer apply, e.g. double wrap after switching from Burrito to Bowl.
    for (const other of draftItem.value.groups) {
      if (!groupApplies(other, state.draft.selections)) state.draft.selections[other.key] = []
    }
  }
  function level(groupKey, name, lvl) {
    state.draft.selections[groupKey] = setLevel(state.draft.selections[groupKey] ?? [], name, lvl)
  }
  // Sides, drinks and desserts picked on the builder: added to the bag as their own lines.
  // Each is { slug, selections, qty } (selections hold a choice such as the Jarritos flavor).
  const extrasOf = () => (state.draft.extras ?? (state.draft.extras = []))
  function toggleExtra(slug, selections = {}) {
    const list = extrasOf()
    const at = list.findIndex((x) => (x.slug ?? x) === slug)
    if (at >= 0) list.splice(at, 1)
    else list.push({ slug, selections: JSON.parse(JSON.stringify(selections)), qty: 1 })
  }
  function setExtraChoice(slug, groupKey, name) {
    const x = extrasOf().find((e) => e.slug === slug)
    if (x) x.selections = { ...x.selections, [groupKey]: [{ name, level: 'regular' }] }
  }
  function setExtraQty(slug, n) {
    const x = extrasOf().find((e) => e.slug === slug)
    if (x) x.qty = Math.min(20, Math.max(1, n))
  }
  const setUtensils = (on) => (state.utensils = !!on)
  const clear = (groupKey) => (state.draft.selections[groupKey] = [])
  // Catering is priced per person: qty is the headcount (minimum per package, up to 200).
  const qtyLimits = (item) => (item?.perPerson ? [item.minPeople ?? 1, 200] : [1, 20])
  const setQty = (n) => {
    const [min, max] = qtyLimits(draftItem.value)
    state.draft.qty = Math.min(max, Math.max(min, n))
  }
  const setEvent = (event) => (state.draft.event = event ? { ...event } : null)
  const setLabel = (text) => (state.draft.label = text.slice(0, 30))
  const discardDraft = () => (state.draft = null)

  const nameBag = (name) => {
    if (!state.guestName.trim() && name.trim()) state.guestName = name.trim()
  }

  function commitDraft() {
    const d = state.draft
    nameBag(d.label)
    const mine = isOwnName(d.label)
    // Sides and drinks picked with someone else's meal go in their bag too.
    const forName = mine ? '' : d.label.trim()
    const line = { id: d.editId ?? uid(), itemSlug: d.itemSlug, qty: d.qty, label: d.label.trim(), mine, selections: d.selections, ...(d.event ? { event: d.event } : {}) }
    const at = state.lines.findIndex((l) => l.id === line.id)
    if (at >= 0) state.lines.splice(at, 1, line)
    else state.lines.push(line)
    for (const x of d.extras ?? []) {
      const slug = x.slug ?? x
      const sel = x.selections ?? {}
      if (!findItem(slug)) continue
      if (Object.keys(sel).length) state.lines.push({ id: uid(), itemSlug: slug, qty: x.qty ?? 1, label: forName, selections: sel })
      else quickAdd(slug, x.qty ?? 1, forName)
    }
    state.draft = null
    return line
  }

  const quickAdd = (itemSlug, qty = 1, label = '') => {
    const existing = state.lines.find((l) => l.itemSlug === itemSlug && (label ? l.label === label : isMine(l)) && !Object.keys(l.selections).length)
    if (existing) existing.qty = Math.min(20, existing.qty + qty)
    else state.lines.push({ id: uid(), itemSlug, qty, label, selections: {} })
  }
  // Add an item as-is (its default choices plus any `preset` picks), e.g. a family kit or kids meal
  // from a picker card; leaves any draft alone.
  const addLine = (itemSlug, label = '', { qty, event, selections } = {}) => {
    const item = findItem(itemSlug)
    const preset = Object.fromEntries(Object.entries(item.preset ?? {}).map(([k, names]) => [k, names.map((name) => ({ name, level: 'regular' }))]))
    const line = { id: uid(), itemSlug, qty: qty ?? item.minPeople ?? 1, label, selections: { ...defaultSelection(item), ...preset, ...(selections ?? {}) }, ...(event ? { event: { ...event } } : {}) }
    state.lines.push(line)
    nameBag(label)
    line.mine = isOwnName(label)
    return line
  }
  const removeLine = (id) => (state.lines = state.lines.filter((l) => l.id !== id))
  const duplicateLine = (id) => {
    const l = state.lines.find((x) => x.id === id)
    if (l) state.lines.splice(state.lines.indexOf(l) + 1, 0, { ...JSON.parse(JSON.stringify(l)), id: uid() })
  }
  const setLineQty = (id, n) => {
    const l = state.lines.find((x) => x.id === id)
    if (!l) return
    const [min, max] = qtyLimits(findItem(l.itemSlug))
    if (n < 1) removeLine(id)
    else l.qty = Math.min(max, Math.max(min, n))
  }
  const clearBag = () => (state.lines = [])

  // There are no accounts yet, so the bag takes the first name given to "Who's this meal for?".
  // The drawer and the checkout Name field can change it.
  const bagTitle = computed(() => {
    const first = state.guestName.trim().split(/\s+/)[0]
    return first ? `${first}’s bag` : 'Your bag'
  })

  /** The name shown for a line: the guest's current name for their own meals. */
  const nameFor = (line) => (line.label && isMine(line) ? state.guestName.trim() || line.label : line.label)
  // One bag per person, the guest's own first.
  const bags = computed(() => {
    const own = { key: '', title: bagTitle.value, lines: [] }
    const others = new Map()
    for (const line of state.lines) {
      if (isMine(line)) {
        own.lines.push(line)
        continue
      }
      const key = line.label.trim().toLowerCase()
      if (!others.has(key)) others.set(key, { key, title: `${line.label.trim()}’s bag`, lines: [] })
      others.get(key).lines.push(line)
    }
    return [own, ...others.values()]
      .filter((b) => b.lines.length)
      .map((b) => ({ ...b, subtotal: b.lines.reduce((sum, l) => sum + lineCents(findItem(l.itemSlug), l), 0) }))
  })

  return {
    bags, nameFor, bagTitle, state, store, count, subtotal, totalsFor, draftItem, draftUnit,
    chooseStore, openDraft, pick, level, clear, toggleExtra, setExtraChoice, setExtraQty, setUtensils, setQty, setEvent, setLabel, discardDraft, commitDraft,
    quickAdd, addLine, removeLine, duplicateLine, setLineQty, clearBag,
  }
}

/** Test helper: reset the singleton between tests. */
export function __resetOrder() {
  state.storeSlug = null
  state.lines = []
  state.draft = null
  state.utensils = false
  state.guestName = ''
}
