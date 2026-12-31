import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RangeStore } from '../src/main/rangeStore.ts'

let folder: string
let store: RangeStore
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'rangedesk-test-'))
  store = new RangeStore(join(folder, 'data', 'ranges.json'))
})
afterEach(() => rm(folder, { recursive: true, force: true }))

describe('файл диапазонов', () => {
  it('без файла возвращает пустой список', async () => {
    expect(await store.load()).toEqual({ ranges: [], warning: null })
  })

  it('сохраняет и читает обратно, последняя запись побеждает', async () => {
    const first = [{ name: 'BTN опен', range: '22+, A2s+' }]
    const second = [...first, { name: 'BB колл', range: 'T9s-65s' }]
    await Promise.all([store.save(first), store.save(second)])
    expect(await store.load()).toEqual({ ranges: second, warning: null })
    expect(await readdir(join(folder, 'data'))).toEqual(['ranges.json'])
  })

  it('не теряет повреждённый файл', async () => {
    await store.save([])
    await writeFile(store.file, '[{"name": "BTN', 'utf8')
    const { ranges, warning } = await store.load()
    expect(ranges).toEqual([])
    expect(warning).toContain('повреждён')
    const [backup] = await readdir(join(folder, 'data'))
    expect(backup).toContain('damaged')
    expect(await readFile(join(folder, 'data', backup), 'utf8')).toBe('[{"name": "BTN')
  })
})
