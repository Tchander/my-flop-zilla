import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ListStore } from '../src/main/listStore.ts'
import { readSavedRange, type SavedRange } from '../src/shared/api.ts'

let folder: string
let store: ListStore<SavedRange>
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'rangedesk-test-'))
  store = new ListStore(join(folder, 'data', 'ranges.json'), readSavedRange)
})
afterEach(() => rm(folder, { recursive: true, force: true }))

describe('файл со списком', () => {
  it('без файла возвращает пустой список', async () => {
    expect(await store.load()).toEqual({ items: [], warning: null })
  })

  it('сохраняет и читает обратно, последняя запись побеждает', async () => {
    const first: SavedRange[] = [{ name: 'BTN опен', owner: 'hero', range: '22+, A2s+' }]
    const second: SavedRange[] = [...first, { name: 'BB колл', owner: 'villain', range: 'T9s-65s' }]
    await Promise.all([store.save(first), store.save(second)])
    expect(await store.load()).toEqual({ items: second, warning: null })
    expect(await readdir(join(folder, 'data'))).toEqual(['ranges.json'])
  })

  it('не записывает неверные данные', async () => {
    await store.save([{ name: 'A', owner: 'villain', range: 'AA' }])
    await expect(store.save([{ name: 'B' }])).rejects.toThrow()
    await expect(store.save('текст')).rejects.toThrow()
    expect((await store.load()).items).toEqual([{ name: 'A', owner: 'villain', range: 'AA' }])
  })

  it('диапазоны из версий без групп считает моими', async () => {
    await store.save([])
    await writeFile(store.file, '[{"name": "UTG", "range": "66+"}, {"name": "BB", "owner": "?", "range": "AA"}]', 'utf8')
    expect(await store.load()).toEqual({
      items: [
        { name: 'UTG', owner: 'hero', range: '66+' },
        { name: 'BB', owner: 'hero', range: 'AA' }
      ],
      warning: null
    })
  })

  it('не теряет повреждённый файл', async () => {
    await store.save([])
    await writeFile(store.file, '[{"name": "BTN', 'utf8')
    const { items, warning } = await store.load()
    expect(items).toEqual([])
    expect(warning).toContain('повреждён')
    const [backup] = await readdir(join(folder, 'data'))
    expect(backup).toContain('damaged')
    expect(await readFile(join(folder, 'data', backup), 'utf8')).toBe('[{"name": "BTN')
  })
})
