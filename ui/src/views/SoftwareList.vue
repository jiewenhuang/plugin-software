<script setup lang="ts">
import {
  Dialog,
  IconAddCircle,
  IconArrowDownCircleLine,
  IconCheckboxCircle,
  IconClipboardLine,
  IconDeleteBin,
  IconEye,
  IconGrid,
  IconListSettings,
  IconMore,
  IconRiPencilFill,
  Toast,
  VButton,
  VDropdown,
  VDropdownItem,
  VEmpty,
  VSkeleton,
  VTable,
  type TableColumn,
  VPageHeader,
  VPageShell,
  VPagination,
  VSpace,
  VStatusDot,
  VTag,
} from '@halo-dev/components'
import { utils } from '@halo-dev/ui-shared'
import ConsoleToolbar from '@/components/console/ConsoleToolbar.vue'
import { RouterLink } from 'vue-router'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  deleteApp,
  getSoftwareAppStats,
  getTag,
  getSoftwareOptions,
  listApps,
  listAllCategories,
  type SoftwareApp,
  type SoftwareCategory,
  type SoftwareConsoleStats,
  type SoftwareOptions,
  type SoftwareTag,
} from '@/api/software'
import ConsoleListFilter from '@/components/console/ConsoleListFilter.vue'
import type { FilterSelectOption } from '@/components/ConsoleFilterSelect.vue'
import ConsolePageScaffold from '@/components/console/ConsolePageScaffold.vue'
import ConsoleStatCard from '@/components/console/ConsoleStatCard.vue'
import ConsoleStatsGrid from '@/components/console/ConsoleStatsGrid.vue'
import ConsoleTableCard from '@/components/console/ConsoleTableCard.vue'
import {
  defaultSoftwareOptions,
  ensureCurrentOption,
  normalizeSoftwareOptions,
  splitOptionText,
  toFilterOptions,
} from '@/options/software-options'
import {
  appSearchPlaceholder,
  buildSoftwareListQuery,
  categoryLabel as resolveCategoryLabel,
  formatDownloadCount,
  formatSoftwareDate,
  latestVersionText,
  hiddenTagCount,
  parseSoftwareListQuery,
  platformTokens,
  rowTagItems,
  softwareStatus,
} from './software-list-console'

const canManage = computed(() => utils.permission.has(['plugin:software:manage']))
const initialQueryState = parseSoftwareListQuery(window.location.search)
const page = ref(initialQueryState.page)
const size = ref(initialQueryState.size)
const keyword = ref(initialQueryState.keyword)
const published = ref(initialQueryState.published)
const category = ref(initialQueryState.category)
const platform = ref(initialQueryState.platform)
const apps = ref<SoftwareApp[]>([])
const appStats = ref<SoftwareConsoleStats>({
  total: 0,
  published: 0,
  drafts: 0,
  downloads: 0,
  platforms: [],
})
const categories = ref<SoftwareCategory[]>([])
const tagLookup = ref<Record<string, SoftwareTag>>({})
const softwareOptions = ref<SoftwareOptions>(defaultSoftwareOptions)
const total = ref(0)
const loading = ref(false)
const statsLoading = ref(false)
const categoriesLoading = ref(false)
const deletingName = ref('')
const bulkDeleting = ref(false)
const selectedNames = ref<string[]>([])
const failedTagNames = new Set<string>()
let fetchAppsSeq = 0
let fetchAppsTimer: number | undefined
let pendingFetchDelay: number | undefined

const platformFilterOptions = computed<FilterSelectOption[]>(() => [
  { label: '全部', value: '' },
  ...Array.from(new Set(appStats.value.platforms.flatMap((item) => splitOptionText(item)))).reduce(
    (options, item) => ensureCurrentOption(options, item),
    toFilterOptions(softwareOptions.value.platforms),
  ),
])
const publishedOptions: FilterSelectOption[] = [
  { label: '全部', value: '' },
  { label: '已发布', value: 'true' },
  { label: '草稿', value: 'false' },
]

const hasFilters = computed(() =>
  Boolean(keyword.value || published.value || category.value || platform.value),
)
const stats = computed(() => appStats.value)
const categoryOptions = computed<FilterSelectOption[]>(() => [
  { label: '全部', value: '' },
  ...categories.value.map((item) => ({
    label: item.spec.displayName || item.metadata?.name || '未命名分类',
    value: item.metadata?.name || '',
    disabled: !item.metadata?.name,
  })),
])
const tagLookupItems = computed(() => Object.values(tagLookup.value))
const selectableNames = computed(() => apps.value.map(appName).filter(Boolean))
const selectedVisibleApps = computed(() =>
  apps.value.filter((app) => selectedNames.value.includes(appName(app))),
)
const selectedPreview = computed(() =>
  selectedVisibleApps.value
    .slice(0, 3)
    .map((app) => app.spec.displayName || app.metadata?.name)
    .filter(Boolean)
    .join('、'),
)

function editorRoute(name?: string) {
  return name ? { name: 'SoftwareEditor', query: { name } } : { name: 'SoftwareEditor' }
}

function appName(app: SoftwareApp) {
  return app.metadata?.name || ''
}

function appSubtitle(app: SoftwareApp) {
  return (
    app.spec.subtitle || app.spec.vendor || app.spec.summary || app.metadata?.name || '未设置简介'
  )
}

function appIconText(app: SoftwareApp) {
  return (app.spec.displayName || app.spec.slug || '软').slice(0, 1).toUpperCase()
}

function appCategoryLabel(app: SoftwareApp) {
  return resolveCategoryLabel(app.spec.categoryName, categories.value)
}

function rowUpdatedAt(app: SoftwareApp) {
  return formatSoftwareDate(
    app.status?.latestReleaseDate || app.spec.publishedAt || app.metadata?.creationTimestamp,
  )
}

function rowTags(app: SoftwareApp) {
  return rowTagItems(app, tagLookupItems.value)
}

function rowHiddenTagCount(app: SoftwareApp) {
  return hiddenTagCount(app)
}

function openPublicPage(app: SoftwareApp) {
  if (!app.spec.slug) {
    Toast.warning('该软件缺少公开 slug')
    return
  }
  window.open(`/soft/${app.spec.slug}`, '_blank')
}

async function fetchCategories() {
  categoriesLoading.value = true
  try {
    const result = await listAllCategories()
    categories.value = result.items
  } finally {
    categoriesLoading.value = false
  }
}

async function fetchVisibleTags(items: SoftwareApp[]) {
  const names = Array.from(
    new Set(items.flatMap((app) => (app.spec.tagNames || []).filter(Boolean).slice(0, 2))),
  ).filter((name) => !tagLookup.value[name] && !failedTagNames.has(name))

  if (!names.length) {
    return
  }

  const resolvedTags = await Promise.all(
    names.map((name) =>
      getTag(name).catch(() => {
        failedTagNames.add(name)
        return undefined
      }),
    ),
  )
  const nextLookup = { ...tagLookup.value }
  resolvedTags.forEach((tag) => {
    const name = tag?.metadata?.name
    if (name) {
      nextLookup[name] = tag
    }
  })
  tagLookup.value = nextLookup
}

async function fetchSoftwareOptions() {
  try {
    softwareOptions.value = normalizeSoftwareOptions(await getSoftwareOptions())
  } catch {
    softwareOptions.value = defaultSoftwareOptions
  }
}

function currentQueryState() {
  return {
    page: page.value,
    size: size.value,
    keyword: keyword.value,
    published: published.value,
    category: category.value,
    platform: platform.value,
  }
}

function replaceListUrl() {
  const nextUrl = `${window.location.pathname}${buildSoftwareListQuery(currentQueryState())}`
  const currentUrl = `${window.location.pathname}${window.location.search}`
  if (nextUrl !== currentUrl) {
    window.history.replaceState(window.history.state, '', nextUrl)
  }
}

function scheduleFetchApps(delay = 0) {
  if (fetchAppsTimer) {
    window.clearTimeout(fetchAppsTimer)
  }
  fetchAppsTimer = window.setTimeout(() => {
    fetchAppsTimer = undefined
    void fetchApps()
  }, delay)
}

async function fetchStats() {
  statsLoading.value = true
  try {
    appStats.value = await getSoftwareAppStats()
  } finally {
    statsLoading.value = false
  }
}

async function fetchApps() {
  const requestId = ++fetchAppsSeq
  loading.value = true
  try {
    const result = await listApps({
      page: page.value,
      size: size.value,
      keyword: keyword.value || undefined,
      published: published.value || undefined,
      category: category.value || undefined,
      platform: platform.value || undefined,
    })
    if (requestId !== fetchAppsSeq) {
      return
    }
    apps.value = result.items
    total.value = result.total
    await fetchVisibleTags(result.items)
    if (requestId !== fetchAppsSeq) {
      return
    }
    selectedNames.value = selectedNames.value.filter((name) =>
      result.items.some((app) => appName(app) === name),
    )
  } finally {
    if (requestId === fetchAppsSeq) {
      loading.value = false
    }
  }
}

function resetFilters() {
  keyword.value = ''
  published.value = ''
  category.value = ''
  platform.value = ''
  page.value = 1
}

function clearSelection() {
  selectedNames.value = []
}

function confirmDelete(app: SoftwareApp) {
  const name = app.metadata?.name
  if (!name) {
    return
  }
  Dialog.warning({
    title: '删除软件',
    description: `确定删除「${app.spec.displayName}」吗？删除前需要先移除关联版本和下载资源。`,
    confirmType: 'danger',
    onConfirm: async () => {
      deletingName.value = name
      try {
        await deleteApp(name)
        Toast.success('删除成功')
        await Promise.all([fetchApps(), fetchStats()])
      } finally {
        deletingName.value = ''
      }
    },
  })
}

function confirmBatchDelete() {
  const names = [...selectedNames.value]
  if (!names.length) {
    return
  }
  Dialog.warning({
    title: '批量删除软件',
    description: `确定删除已选 ${names.length} 个软件${selectedPreview.value ? `（${selectedPreview.value}${names.length > 3 ? ' 等' : ''}）` : ''}吗？删除前需要先移除关联版本和下载资源。`,
    confirmType: 'danger',
    onConfirm: async () => {
      bulkDeleting.value = true
      deletingName.value = '__app_batch__'
      try {
        await Promise.all(names.map((name) => deleteApp(name)))
        clearSelection()
        Toast.success(`已删除 ${names.length} 个软件`)
        await Promise.all([fetchApps(), fetchStats()])
      } finally {
        bulkDeleting.value = false
        deletingName.value = ''
      }
    },
  })
}

watch([page, size, published, category, platform, keyword], (current, previous) => {
  const keywordChanged = Boolean(previous && current[5] !== previous[5])
  const filtersChanged = Boolean(
    previous && current.slice(1).some((value, index) => value !== previous[index + 1]),
  )
  if (filtersChanged && current[0] !== 1) {
    pendingFetchDelay = keywordChanged ? 260 : 0
    page.value = 1
    return
  }

  replaceListUrl()
  scheduleFetchApps(pendingFetchDelay ?? (keywordChanged ? 260 : 0))
  pendingFetchDelay = undefined
})

onMounted(async () => {
  await Promise.all([fetchSoftwareOptions(), fetchCategories(), fetchStats(), fetchApps()])
})

onBeforeUnmount(() => {
  if (fetchAppsTimer) {
    window.clearTimeout(fetchAppsTimer)
  }
})

const columns = [
  { id: 'select', header: '', meta: { width: 44, align: 'center' } },
  { id: 'app', header: '软件名称' },
  { id: 'taxonomy', header: '分类与标签' },
  { id: 'platform', header: '平台' },
  { id: 'status', header: '状态', meta: { minWidth: 100 } },
  { id: 'downloads', header: '下载量', meta: { align: 'right', minWidth: 90 } },
  { id: 'updated', header: '更新时间', meta: { minWidth: 126 } },
  { id: 'actions', header: '操作', meta: { align: 'right', minWidth: 120 } },
] satisfies TableColumn<(typeof apps.value)[number]>[]
</script>

<template>
  <VPageShell>
    <template #header>
      <VPageHeader title="软件管理">
        <template #actions>
          <VSpace>
            <VButton
              v-if="canManage"
              class="software-primary-action"
              color="primary"
              variant="solid"
              :route="editorRoute()"
            >
              <template #icon>
                <IconAddCircle />
              </template>
              新建软件
            </VButton>
            <VButton v-if="canManage" :route="{ name: 'SoftwareCategories' }">
              <template #icon>
                <IconListSettings />
              </template>
              分类管理
            </VButton>
          </VSpace>
        </template>
      </VPageHeader>
    </template>

    <ConsolePageScaffold class="software-console">
      <ConsoleStatsGrid :class="{ 'is-loading': statsLoading }">
        <ConsoleStatCard tone="blue" label="软件总数" :value="formatDownloadCount(stats.total)">
          <template #icon>
            <IconGrid />
          </template>
        </ConsoleStatCard>
        <ConsoleStatCard tone="green" label="已发布" :value="formatDownloadCount(stats.published)">
          <template #icon>
            <IconCheckboxCircle />
          </template>
        </ConsoleStatCard>
        <ConsoleStatCard tone="amber" label="草稿" :value="formatDownloadCount(stats.drafts)">
          <template #icon>
            <IconClipboardLine />
          </template>
        </ConsoleStatCard>
        <ConsoleStatCard tone="violet" label="下载量" :value="formatDownloadCount(stats.downloads)">
          <template #icon>
            <IconArrowDownCircleLine />
          </template>
        </ConsoleStatCard>
      </ConsoleStatsGrid>

      <ConsoleTableCard>
        <template #toolbar>
          <ConsoleToolbar
            v-model="keyword"
            label="软件"
            name="software-keyword"
            :placeholder="appSearchPlaceholder()"
            :loading="loading"
            v-model:selection="selectedNames"
            :selectable-names="canManage ? selectableNames : undefined"
            @delete="confirmBatchDelete"
            :deleting="bulkDeleting"
            @reset="resetFilters"
            @refresh="fetchApps"
          >
            <ConsoleListFilter label="状态" v-model="published" :options="publishedOptions" />
            <ConsoleListFilter
              label="分类"
              v-model="category"
              :options="categoryOptions"
              :disabled="categoriesLoading"
            />
            <ConsoleListFilter label="平台" v-model="platform" :options="platformFilterOptions" />
          </ConsoleToolbar>
        </template>
        <VSkeleton v-if="loading" width="100%" :height="128" />
        <VEmpty
          v-else-if="!apps.length"
          :title="hasFilters ? '没有匹配的软件' : '暂无软件'"
          :message="
            hasFilters ? '请尝试其他关键词或清除筛选条件。' : '这里显示软件、版本和公开状态。'
          "
        >
          <template #actions>
            <VButton v-if="hasFilters" @click="resetFilters">重置筛选</VButton>
            <VButton v-else-if="canManage" color="primary" variant="solid" :route="editorRoute()"
              >新建软件</VButton
            >
          </template>
        </VEmpty>

        <VTable
          v-else
          :data="apps"
          :columns="columns"
          :row-key="appName"
          :column-visibility="{ select: canManage }"
        >
          <template #cell-select="{ original: app }">
            <input
              v-model="selectedNames"
              :value="appName(app)"
              :disabled="!appName(app)"
              type="checkbox"
              :aria-label="`选择 ${app.spec.displayName}`"
            />
          </template>
          <template #cell-app="{ original: app }">
            <div class="app-cell">
              <div class="app-icon">
                <img
                  v-if="app.spec.icon"
                  :src="app.spec.icon"
                  :alt="app.spec.displayName"
                  width="44"
                  height="44"
                  loading="lazy"
                  decoding="async"
                />
                <span v-else>{{ appIconText(app) }}</span>
              </div>
              <div class="app-meta">
                <div class="app-name-line">
                  <RouterLink
                    v-if="canManage"
                    class="app-title"
                    :to="editorRoute(appName(app))"
                    :title="app.spec.displayName"
                    >{{ app.spec.displayName }}</RouterLink
                  >
                  <strong v-else class="app-title">{{ app.spec.displayName }}</strong>
                  <VTag v-if="app.spec.featured" color="primary" variant="soft" size="sm"
                    >精选</VTag
                  >
                  <span class="version-chip">{{ latestVersionText(app) }}</span>
                </div>
                <div class="app-subtitle">{{ appSubtitle(app) }}</div>
                <code>/soft/{{ app.spec.slug || 'unset' }}</code>
              </div>
            </div>
          </template>
          <template #cell-taxonomy="{ original: app }">
            <div class="category-cell">
              <span class="category-pill">{{ appCategoryLabel(app) }}</span>
              <div v-if="rowTags(app).length" class="mini-tags">
                <span v-for="tag in rowTags(app)" :key="tag.name" :title="tag.title">
                  #{{ tag.label }}
                </span>
                <span v-if="rowHiddenTagCount(app)" class="mini-tag-more">
                  +{{ rowHiddenTagCount(app) }}
                </span>
              </div>
            </div>
          </template>
          <template #cell-platform="{ original: app }">
            <div class="platform-cell">
              <span
                v-for="token in platformTokens(
                  app.spec.platforms ?? app.spec.platform,
                  softwareOptions.platforms,
                )"
                :key="`${app.metadata?.name}-${token.label}`"
                class="platform-token"
                :class="token.className"
                :title="token.label"
              >
                {{ token.shortLabel }}
              </span>
            </div>
          </template>
          <template #cell-status="{ original: app }">
            <div class="status-cell" :class="softwareStatus(app).className">
              <VStatusDot :color="softwareStatus(app).color" :text="softwareStatus(app).text" />
              <VTag v-if="app.spec.recommended" color="info" variant="soft" size="sm">推荐</VTag>
            </div>
          </template>
          <template #cell-downloads="{ original: app }">
            {{ formatDownloadCount(app.status?.downloadCount) }}
          </template>
          <template #cell-updated="{ original: app }">{{ rowUpdatedAt(app) }}</template>
          <template #cell-actions="{ original: app }">
            <div class="actions-col" @click.stop>
              <div class="row-actions">
                <RouterLink
                  v-if="canManage"
                  class="row-action"
                  :to="editorRoute(app.metadata?.name)"
                  title="编辑"
                  aria-label="编辑"
                >
                  <IconRiPencilFill />
                </RouterLink>
                <button
                  class="row-action"
                  type="button"
                  title="查看公开页"
                  aria-label="查看公开页"
                  :disabled="!app.spec.slug"
                  @click="openPublicPage(app)"
                >
                  <IconEye />
                </button>
                <VDropdown v-if="canManage" placement="bottom-end">
                  <button
                    class="row-action"
                    type="button"
                    title="更多操作"
                    aria-label="更多操作"
                    :disabled="deletingName === app.metadata?.name"
                  >
                    <IconMore />
                  </button>
                  <template #popper>
                    <VDropdownItem
                      type="danger"
                      :disabled="deletingName === app.metadata?.name"
                      @click="confirmDelete(app)"
                    >
                      <template #prefix-icon>
                        <IconDeleteBin />
                      </template>
                      删除软件
                    </VDropdownItem>
                  </template>
                </VDropdown>
              </div>
            </div>
          </template>
        </VTable>

        <template #footer>
          <div class="pagination-footer">
            <span>共 {{ formatDownloadCount(total) }} 个软件</span>
            <VPagination
              :show-total="false"
              v-model:page="page"
              v-model:size="size"
              :total="total"
              :size-options="[20, 50, 100]"
            />
          </div>
        </template>
      </ConsoleTableCard>
    </ConsolePageScaffold>
  </VPageShell>
</template>

<style scoped lang="scss">
@layer halo-plugins.software {
  .software-console :deep(.console-stats-grid.is-loading) {
    opacity: 0.72;
  }

  .row-action svg {
    width: 17px;
    height: 17px;
  }
  .row-action {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: transparent;
    cursor: pointer;
  }

  .row-action:focus-visible {
    outline: 2px solid var(--ui-color-ring);
    outline-offset: 2px;
  }

  .app-cell {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    gap: 12px;
    align-items: center;
    min-width: 244px;
    max-width: 400px;
  }

  .app-icon {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    overflow: hidden;
    border: 1px solid var(--ui-color-border);
    border-radius: var(--ui-radius-lg);
    background: linear-gradient(135deg, var(--ui-color-surface-muted), var(--ui-color-border));
    color: var(--ui-color-foreground);
    font-weight: 700;
  }

  .app-icon img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .app-meta {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 4px;
  }

  .app-name-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .app-title {
    max-width: 22rem;
    overflow: hidden;
    color: var(--ui-color-foreground);
    font-size: 14px;
    font-weight: 650;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  a.app-title:hover {
    color: var(--ui-color-link);
    text-decoration: underline;
  }
  .app-subtitle {
    overflow: hidden;
    max-width: 320px;
    color: var(--ui-color-foreground-muted);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .version-chip {
    flex: 0 0 auto;
    border-radius: 999px;
    padding: 2px 7px;
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
    font-size: 12px;
    line-height: 18px;
  }

  code {
    width: fit-content;
    max-width: min(100%, 22rem);
    text-overflow: ellipsis;
    overflow: hidden;
    border-radius: var(--ui-radius-md);
    padding: 2px 6px;
    background: var(--ui-color-surface-muted);
    color: var(--ui-color-primary-strong);
    font-size: 12px;
    line-height: 18px;
  }

  .category-cell,
  .status-cell {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: flex-start;
  }

  .category-pill {
    display: inline-flex;
    align-items: center;
    max-width: 138px;
    border-radius: 999px;
    padding: 4px 9px;
    background: var(--ui-color-surface-muted);
    color: var(--ui-color-foreground-secondary);
    font-size: 12px;
    font-weight: 600;
    line-height: 1;
  }

  .mini-tags {
    display: flex;
    max-width: 180px;
    flex-wrap: wrap;
    gap: 4px;
    font-size: 12px;
  }

  .mini-tags span {
    display: inline-flex;
    max-width: 132px;
    overflow: hidden;
    border-radius: 999px;
    padding: 2px 6px;
    background: var(--ui-color-surface-muted);
    color: var(--ui-color-foreground-muted);
    line-height: 18px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mini-tags .mini-tag-more {
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
    font-weight: 650;
  }

  .platform-cell {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 118px;
  }

  .platform-token {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    height: 28px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-md);
    padding: 0 6px;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
  }

  .platform-token.macos {
    border-color: color-mix(in srgb, var(--ui-color-primary) 35%, var(--ui-color-border));
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
  }

  .platform-token.windows {
    border-color: color-mix(in srgb, var(--ui-color-primary) 35%, var(--ui-color-border));
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
  }

  .platform-token.linux {
    border-color: color-mix(in srgb, var(--ui-color-warning) 35%, var(--ui-color-border));
    background: var(--ui-color-warning-soft);
    color: var(--ui-color-warning-strong);
  }

  .platform-token.ios {
    border-color: color-mix(in srgb, var(--ui-color-info) 35%, var(--ui-color-border));
    background: var(--ui-color-info-soft);
    color: var(--ui-color-info-strong);
  }

  .platform-token.android {
    border-color: color-mix(in srgb, var(--ui-color-success) 35%, var(--ui-color-border));
    background: var(--ui-color-success-soft);
    color: var(--ui-color-success-strong);
  }

  .platform-token.web {
    border-color: color-mix(in srgb, var(--ui-color-info) 35%, var(--ui-color-border));
    background: var(--ui-color-info-soft);
    color: var(--ui-color-info-strong);
  }

  .platform-token.generic,
  .platform-token.unknown {
    border-color: var(--ui-color-border);
    background: var(--ui-color-surface-muted);
    color: var(--ui-color-foreground-muted);
  }

  .row-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }

  .row-action {
    width: 32px;
    height: 32px;
    border-radius: var(--ui-radius-lg);
    color: var(--ui-color-foreground-muted);
  }

  .row-action:hover:not(:disabled) {
    background: var(--ui-color-surface-muted);
    color: var(--ui-color-foreground);
  }

  .row-action.danger:hover:not(:disabled) {
    background: var(--ui-color-danger-soft);
    color: var(--ui-color-danger-strong);
  }

  .row-action:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .pagination-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    width: 100%;
    color: var(--ui-color-foreground-muted);
    font-size: 13px;
  }

  @media (max-width: 720px) {
    .app-cell {
      width: 244px;
    }
    .app-title {
      width: 100%;
    }
    .pagination-footer {
      flex-wrap: wrap;
      gap: 8px;
    }
  }
}
</style>
