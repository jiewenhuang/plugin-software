import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getDownloadAssetReferences } from '@/api/software'

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock('@halo-dev/api-client', () => ({
  axiosInstance: { get },
  consoleApiClient: {},
  coreApiClient: {},
}))

const app = { metadata: { name: 'app-1' }, spec: { slug: 'first', displayName: 'First' } }

describe('download list references', () => {
  beforeEach(() => get.mockReset())

  it('only requests missing apps and distinct versions from the current page', async () => {
    const extra = { metadata: { name: 'app-52' }, spec: { displayName: 'Other' } }
    const versions = [{ metadata: { name: 'version-a' } }, { metadata: { name: 'version-b' } }]
    get.mockResolvedValueOnce({ data: { items: [extra] } })
    get.mockResolvedValueOnce({ data: { items: versions } })

    const result = await getDownloadAssetReferences(
      [
        { spec: { appName: 'app-1', versionName: 'version-a' } },
        { spec: { appName: 'app-52', versionName: 'version-b' } },
        { spec: { appName: 'app-52', versionName: 'version-b' } },
      ],
      [app],
    )

    expect(get).toHaveBeenCalledTimes(2)
    expect(get).toHaveBeenCalledWith(expect.stringMatching(/\/apps$/), {
      params: { page: 1, size: 1, fieldSelector: 'metadata.name=(app-52)' },
    })
    expect(get).toHaveBeenCalledWith(expect.stringMatching(/\/versions$/), {
      params: { page: 1, size: 2, fieldSelector: 'metadata.name=(version-a,version-b)' },
    })
    expect(result).toEqual({ apps: [app, extra], versions })
  })

  it('avoids unfiltered requests and preserves app names when version lookup fails', async () => {
    await getDownloadAssetReferences([{ spec: { appName: 'app-1' } }], [app])
    expect(get).not.toHaveBeenCalled()
    get.mockRejectedValueOnce(new Error('unavailable'))
    const asset = { spec: { appName: 'app-1', versionName: 'version-a' } }
    await expect(getDownloadAssetReferences([asset], [app])).resolves.toEqual({
      apps: [app],
      versions: [],
    })
    expect(get).toHaveBeenCalledTimes(1)
  })
})
