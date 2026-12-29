<script setup lang="ts">
import {
  IconAddCircle,
  IconArrowDownCircleLine,
  IconCheckboxCircle,
  IconClipboardLine,
  IconClose,
  IconDeleteBin,
  IconLink,
  IconRiPencilFill,
  IconShieldUser,
  IconTimerLine,
  VButton,
  VEmpty,
  VSkeleton,
  VTable,
  type TableColumn,
  VPagination,
  VSpace,
} from '@halo-dev/components'
import { computed, ref, watch } from 'vue'
import type {
  DownloadAsset,
  DownloadAssetStats,
  SoftwareApp,
  SoftwareOptions,
  SoftwareVersion,
} from '@/api/software'
import {
  defaultSoftwareOptions,
  ensureCurrentOption,
  toFilterOptions,
} from '@/options/software-options'
import ConsoleListFilter from '@/components/console/ConsoleListFilter.vue'
import type { FilterSelectOption } from '@/components/ConsoleFilterSelect.vue'
import ConsolePageScaffold from '@/components/console/ConsolePageScaffold.vue'
import ConsoleStatCard from '@/components/console/ConsoleStatCard.vue'
import ConsoleStatsGrid from '@/components/console/ConsoleStatsGrid.vue'
import ConsoleTableCard from '@/components/console/ConsoleTableCard.vue'
import ConsoleToolbar from '@/components/console/ConsoleToolbar.vue'
import { useDebouncedValue } from '@/composables/useDebouncedValue'
import {
  buildDownloadAssetRows,
  buildDownloadAssetStats,
  filterDownloadAssetRows,
  formatAssetDate,
  formatDownloadNumber,
  sortDownloadAssetRows,
  type DownloadAssetRow,
  type DownloadAssetSortKey,
  type DownloadAssetStatusFilter,
} from '@/views/download-asset-console'

const props = defineProps<{
  assets: DownloadAsset[]
  apps: SoftwareApp[]
  versions: SoftwareVersion[]
  options?: SoftwareOptions
  loading: boolean
  deletingName: string
  togglingName: string
  total?: number
  stats?: DownloadAssetStats
  remote?: boolean
}>()

const emit = defineEmits<{
  refresh: []
  copy: [asset: DownloadAsset]
  edit: [asset: DownloadAsset]
  delete: [asset: DownloadAsset]
  toggle: [asset: DownloadAsset, enabled: boolean]
  create: [appName?: string]
  'selection-change': [selection: { count: number; names: string[]; titles: string[] }]
  'batch-delete': []
  'query-change': [
    query: {
      page: number
      size: number
      keyword: string
      appName: string
      type: string
      status: DownloadAssetStatusFilter
      sort: DownloadAssetSortKey
    },
  ]
}>()

const page = ref(1)
const size = ref(20)
const keyword = ref('')
const debouncedKeyword = useDebouncedValue(keyword)
const selectedAppName = ref('')
const selectedType = ref('')
const selectedStatus = ref<DownloadAssetStatusFilter>('')
const selectedSort = ref<DownloadAssetSortKey>('updated-desc')
const selectedNames = ref<string[]>([])
const selectedRowName = ref('')
const statusOptions: FilterSelectOption[] = [
  { label: '全部', value: '' },
  { label: '在线', value: 'enabled' },
  { label: '失效', value: 'disabled' },
  { label: '受保护', value: 'protected' },
]
const sortOptions: FilterSelectOption[] = [
  { label: '更新时间 ↓', value: 'updated-desc' },
  { label: '更新时间 ↑', value: 'updated-asc' },
  { label: '点击量 ↓', value: 'clicks-desc' },
  { label: '优先级 ↑', value: 'priority-asc' },
]

const optionSettings = computed(() => props.options || defaultSoftwareOptions)
const rows = computed(() =>
  buildDownloadAssetRows(props.assets, props.apps, optionSettings.value, props.versions),
)
const pageStats = computed(() => buildDownloadAssetStats(props.assets))
const stats = computed<DownloadAssetStats>(
  () =>
    props.stats || {
      ...pageStats.value,
      protectedCount: pageStats.value.protected,
    },
)
const appFilterOptions = computed<FilterSelectOption[]>(() => [
  { label: '全部软件', value: '' },
  ...props.apps.map((app) => ({
    label: appOptionLabel(app),
    value: app.metadata?.name || '',
    disabled: !app.metadata?.name,
  })),
])
const typeFilterOptions = computed<FilterSelectOption[]>(() => [
  { label: '全部类型', value: '' },
  ...Array.from(new Set(rows.value.map((row) => row.typeValue).filter(Boolean))).reduce(
    (options, type) => ensureCurrentOption(options, type),
    toFilterOptions(optionSettings.value.downloadTypes),
  ),
])
const hasFilters = computed(() =>
  Boolean(keyword.value || selectedStatus.value || selectedType.value || selectedAppName.value),
)
const filteredRows = computed(() =>
  props.remote
    ? rows.value
    : sortDownloadAssetRows(
        filterDownloadAssetRows(rows.value, {
          keyword: keyword.value,
          appName: selectedAppName.value,
          type: selectedType.value,
          status: selectedStatus.value,
        }),
        selectedSort.value,
      ),
)
const pagedRows = computed(() => {
  if (props.remote) {
    return filteredRows.value
  }
  const start = (page.value - 1) * size.value
  return filteredRows.value.slice(start, start + size.value)
})
const effectiveTotal = computed(() => (props.remote ? props.total || 0 : filteredRows.value.length))
const selectedRow = computed(() => {
  if (!selectedRowName.value) {
    return undefined
  }
  return rows.value.find((row) => row.name === selectedRowName.value)
})
const selectedAsset = computed(() => selectedRow.value?.source)

function selectRow(row: DownloadAssetRow) {
  selectedRowName.value = row.name
}

function appOptionLabel(app: SoftwareApp) {
  return app.spec.displayName || app.metadata?.name || '未命名软件'
}

function clearFilters() {
  selectedSort.value = 'updated-desc'
  keyword.value = ''
  selectedAppName.value = ''
  selectedType.value = ''
  selectedStatus.value = ''
  page.value = 1
}

function clearSelection() {
  selectedNames.value = []
}

function statDelta(value: number) {
  if (!value) {
    return '0'
  }
  return `+${formatDownloadNumber(value)}`
}

function createForCurrentApp() {
  emit('create', selectedAppName.value || selectedRow.value?.appName)
}

function selectedAssetTitles() {
  const titleByName = new Map(rows.value.map((row) => [row.name, row.title]))
  return selectedNames.value.map((name) => titleByName.get(name) || name)
}

watch([debouncedKeyword, selectedAppName, selectedType, selectedStatus, selectedSort, size], () => {
  page.value = 1
})

watch(
  [page, size, debouncedKeyword, selectedAppName, selectedType, selectedStatus, selectedSort],
  () => {
    if (props.remote) {
      emit('query-change', {
        page: page.value,
        size: size.value,
        keyword: debouncedKeyword.value,
        appName: selectedAppName.value,
        type: selectedType.value,
        status: selectedStatus.value,
        sort: selectedSort.value,
      })
    }
  },
)

watch(effectiveTotal, (value) => {
  const lastPage = Math.max(1, Math.ceil(value / size.value))
  if (page.value > lastPage) {
    page.value = lastPage
  }
})

watch(
  () => pagedRows.value.map((row) => row.name).join(','),
  () => {
    const visible = new Set(rows.value.map((row) => row.name))
    selectedNames.value = selectedNames.value.filter((name) => visible.has(name))
    if (selectedRowName.value && !visible.has(selectedRowName.value)) {
      selectedRowName.value = ''
    }
  },
)

watch(
  [selectedNames, () => rows.value.map((row) => `${row.name}:${row.title}`).join(',')],
  () => {
    emit('selection-change', {
      count: selectedNames.value.length,
      names: [...selectedNames.value],
      titles: selectedAssetTitles(),
    })
  },
  { immediate: true },
)

defineExpose({
  createForCurrentApp,
  clearSelection,
})

const columns = [
  { id: 'select', header: '', meta: { width: 44, align: 'center' } },
  { id: 'app', header: '软件名称', meta: { minWidth: 224 } },
  { id: 'version', header: '下载版本', meta: { width: 120 } },
  { id: 'platform', header: '平台', meta: { width: 96 } },
  { id: 'url', header: '下载地址', meta: { width: 196 } },
  { id: 'status', header: '状态', meta: { width: 96 } },
  { id: 'clicks', header: '点击量', meta: { align: 'right', width: 84 } },
  { id: 'updated', header: '更新时间', meta: { width: 160 } },
  { id: 'actions', header: '操作', meta: { align: 'right', width: 136 } },
] satisfies TableColumn<(typeof pagedRows.value)[number]>[]
</script>

<template>
  <ConsolePageScaffold class="download-manager">
    <ConsoleStatsGrid>
      <ConsoleStatCard
        tone="mint"
        label="总链接数"
        :value="formatDownloadNumber(stats.total)"
        :meta="
          remote
            ? `当前页 ${formatDownloadNumber(rows.length)}`
            : `当前筛选 ${formatDownloadNumber(filteredRows.length)}`
        "
      >
        <template #icon>
          <IconLink />
        </template>
      </ConsoleStatCard>
      <ConsoleStatCard
        tone="green"
        label="在线中"
        :value="formatDownloadNumber(stats.enabled)"
        :meta="`启用 +${formatDownloadNumber(stats.enabled)}`"
      >
        <template #icon>
          <IconCheckboxCircle />
        </template>
      </ConsoleStatCard>
      <ConsoleStatCard
        tone="orange"
        label="已失效"
        :value="formatDownloadNumber(stats.disabled)"
        :meta="`需处理 ${formatDownloadNumber(stats.disabled)}`"
      >
        <template #icon>
          <IconTimerLine />
        </template>
      </ConsoleStatCard>
      <ConsoleStatCard
        tone="blue"
        label="累计点击"
        :value="formatDownloadNumber(stats.downloads)"
        :meta="`本页 ${statDelta(filteredRows.reduce((sum, row) => sum + row.downloadCount, 0))}`"
      >
        <template #icon>
          <IconArrowDownCircleLine />
        </template>
      </ConsoleStatCard>
    </ConsoleStatsGrid>

    <div class="download-workspace" :class="{ 'without-detail': !selectedRow }">
      <ConsoleTableCard class="download-table-panel">
        <template #toolbar>
          <ConsoleToolbar
            v-model="keyword"
            label="下载源"
            name="download-asset-keyword"
            placeholder="搜索软件 / 链接 / URL"
            :loading="loading"
            v-model:selection="selectedNames"
            :selectable-names="pagedRows.map((row) => row.name)"
            :deleting="!!deletingName"
            @delete="emit('batch-delete')"
            @reset="clearFilters"
            @refresh="emit('refresh')"
          >
            <ConsoleListFilter label="软件" v-model="selectedAppName" :options="appFilterOptions" />
            <ConsoleListFilter
              label="下载类型"
              v-model="selectedType"
              :options="typeFilterOptions"
            />
            <ConsoleListFilter label="状态" v-model="selectedStatus" :options="statusOptions" />
            <ConsoleListFilter label="排序" v-model="selectedSort" :options="sortOptions" />
          </ConsoleToolbar>
        </template>

        <VTable
          :data="pagedRows"
          :columns="columns"
          row-key="name"
          @row-click="selectRow"
          :ui="{ tr: 'cursor-pointer' }"
          :loading="loading"
        >
          <template #empty>
            <VEmpty :title="hasFilters ? '没有匹配的下载链接' : '暂无下载链接'">
              <template #actions>
                <VButton v-if="hasFilters" @click="clearFilters">重置筛选</VButton>
                <VButton
                  v-else
                  class="download-primary-action"
                  color="primary"
                  variant="solid"
                  @click="createForCurrentApp"
                >
                  <template #icon>
                    <IconAddCircle />
                  </template>
                  新建链接
                </VButton>
              </template>
            </VEmpty>
          </template>
          <template #loading>
            <VSkeleton width="100%" :height="96" />
          </template>
          <template #cell-select="{ original: row }">
            <input
              v-model="selectedNames"
              type="checkbox"
              :value="row.name"
              :aria-label="`选择 ${row.appLabel} ${row.title}`"
              @click.stop
            />
          </template>
          <template #cell-app="{ original: row }">
            <button
              type="button"
              class="asset-app-cell"
              :aria-pressed="selectedRow?.name === row.name"
              :aria-label="`查看 ${row.appLabel} ${row.title} 的下载源详情`"
              @click.stop="selectRow(row)"
            >
              <span class="asset-icon">
                <img
                  v-if="row.appIcon"
                  :src="row.appIcon"
                  alt=""
                  width="28"
                  height="28"
                  loading="lazy"
                  decoding="async"
                />
                <span v-else>{{ row.appInitial }}</span>
              </span>
              <span>
                <strong :title="row.appLabel">{{ row.appLabel }}</strong>
                <small :title="row.title">{{ row.title }}</small>
              </span>
            </button>
          </template>
          <template #cell-version="{ original: row }">
            <span class="asset-version" :title="row.versionLabel">{{ row.versionLabel }}</span>
          </template>
          <template #cell-platform="{ original: row }">
            <div class="platform-list">
              <span
                v-for="platform in row.platforms"
                :key="`${row.name}-${platform.label}`"
                class="platform-token"
                :class="platform.className"
              >
                {{ platform.shortLabel }}
              </span>
            </div>
          </template>
          <template #cell-url="{ original: row }">
            <button
              class="asset-url"
              type="button"
              title="复制下载地址"
              aria-label="复制下载地址"
              @click.stop="emit('copy', row.source)"
            >
              {{ row.displayUrl }}
            </button>
          </template>
          <template #cell-status="{ original: row }">
            <span class="download-status" :class="row.status.className">
              <i></i>
              {{ row.status.text }}
            </span>
          </template>
          <template #cell-clicks="{ original: row }">{{
            formatDownloadNumber(row.downloadCount)
          }}</template>
          <template #cell-updated="{ original: row }">{{
            formatAssetDate(row.updatedAt)
          }}</template>
          <template #cell-actions="{ original: row }">
            <div class="actions-col" @click.stop>
              <VSpace>
                <button
                  class="download-row-action"
                  type="button"
                  title="复制"
                  aria-label="复制下载源"
                  @click="emit('copy', row.source)"
                >
                  <IconClipboardLine />
                </button>
                <button
                  class="download-row-action"
                  type="button"
                  title="编辑"
                  aria-label="编辑下载源"
                  @click="emit('edit', row.source)"
                >
                  <IconRiPencilFill />
                </button>
                <button
                  class="download-row-action danger"
                  type="button"
                  title="删除"
                  aria-label="删除下载源"
                  :disabled="deletingName === row.name"
                  @click="emit('delete', row.source)"
                >
                  <IconDeleteBin />
                </button>
              </VSpace>
            </div>
          </template>
        </VTable>

        <template v-if="effectiveTotal" #footer>
          <div class="download-pagination">
            <span>共 {{ formatDownloadNumber(effectiveTotal) }} 条</span>
            <VPagination
              :show-total="false"
              v-model:page="page"
              v-model:size="size"
              :total="effectiveTotal"
              :size-options="[10, 20, 50]"
            />
          </div>
        </template>
      </ConsoleTableCard>

      <aside v-if="selectedRow" class="download-detail-panel">
        <button
          class="detail-close"
          type="button"
          title="关闭详情"
          aria-label="关闭详情"
          @click="selectedRowName = ''"
        >
          <IconClose />
        </button>
        <div class="detail-heading">
          <strong>{{ selectedRow.appLabel }}</strong>
          <span>{{ selectedRow.title }}</span>
          <span>{{ selectedRow.versionLabel }} · {{ selectedRow.typeLabel }}</span>
        </div>
        <span class="download-status detail-status" :class="selectedRow.status.className">
          <i></i>
          {{ selectedRow.status.text }}
        </span>

        <div class="detail-block">
          <small>原始地址</small>
          <div class="detail-copy-row">
            <span>{{ selectedRow.displayUrl }}</span>
            <button
              type="button"
              title="复制原始地址"
              aria-label="复制原始地址"
              @click="emit('copy', selectedRow.source)"
            >
              <IconClipboardLine />
            </button>
          </div>
        </div>

        <div class="detail-block">
          <small>访问保护</small>
          <div class="detail-line">
            <IconShieldUser />
            <span>{{ selectedRow.protectionText }}</span>
          </div>
        </div>

        <div class="detail-block two-col">
          <div>
            <small>创建时间</small>
            <strong>{{ formatAssetDate(selectedRow.source.metadata?.creationTimestamp) }}</strong>
          </div>
          <div>
            <small>更新时间</small>
            <strong>{{ formatAssetDate(selectedRow.updatedAt) }}</strong>
          </div>
        </div>

        <div class="detail-actions">
          <VButton :disabled="!selectedAsset" @click="selectedAsset && emit('edit', selectedAsset)">
            <template #icon>
              <IconRiPencilFill />
            </template>
            编辑
          </VButton>
          <VButton
            color="primary"
            variant="solid"
            :disabled="!selectedAsset"
            @click="
              selectedAsset && emit('toggle', selectedAsset, selectedAsset.spec.enabled === false)
            "
          >
            {{ selectedAsset?.spec.enabled === false ? '设为在线' : '设为失效' }}
          </VButton>
        </div>
      </aside>
    </div>
  </ConsolePageScaffold>
</template>

<style scoped lang="scss">
@layer halo-plugins.software {
  .download-manager {
    --download-accent: var(--ui-color-primary);
    --download-text: var(--ui-color-foreground);
    --download-muted: var(--ui-color-foreground-muted);
    --download-line: var(--ui-color-border);
    --download-soft-line: var(--ui-color-border);

    position: relative;
  }

  .download-row-action svg,
  .detail-copy-row svg,
  .detail-line svg {
    width: 17px;
    height: 17px;
  }

  .download-workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(282px, 310px);
    gap: 16px;
    align-items: start;
  }

  .download-workspace.without-detail {
    grid-template-columns: minmax(0, 1fr);
  }

  .download-detail-panel {
    border: 1px solid var(--download-line);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-color-surface);
    box-shadow: var(--ui-shadow-sm);
  }

  .download-table-panel {
    overflow: hidden;
    min-width: 0;
  }

  .asset-app-cell {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    align-items: center;
    gap: 11px;
    width: 100%;
    min-width: 0;
    text-align: left;
    cursor: pointer;
  }

  .asset-app-cell[aria-pressed='true'] {
    color: var(--ui-color-primary-strong);
  }

  .asset-app-cell:focus-visible {
    outline: 2px solid var(--ui-color-ring);
    outline-offset: 2px;
  }

  .asset-icon {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    overflow: hidden;
    border-radius: var(--ui-radius-md);
    background: var(--ui-color-primary);
    color: var(--ui-color-primary-foreground);
    font-size: 14px;
    font-weight: 800;
  }

  .asset-icon img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .asset-app-cell strong,
  .asset-app-cell small {
    display: block;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .asset-app-cell strong {
    color: var(--ui-color-foreground);
    font-weight: 700;
  }

  .asset-app-cell small {
    display: -webkit-box;
    overflow: hidden;
    margin-top: 3px;
    color: var(--ui-color-foreground-muted);
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .asset-version {
    display: block;
    max-width: 88px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }

  .platform-list {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
  }

  .platform-token {
    min-width: 28px;
    border-radius: var(--ui-radius-md);
    padding: 3px 6px;
    background: var(--ui-color-border);
    color: var(--ui-color-foreground-muted);
    font-size: 10px;
    font-weight: 800;
    line-height: 1;
    text-align: center;
  }

  .platform-token.windows {
    color: var(--ui-color-foreground-muted);
  }

  .platform-token.macos,
  .platform-token.ios {
    color: var(--ui-color-foreground-secondary);
  }

  .platform-token.linux {
    color: var(--ui-color-foreground-secondary);
  }

  .asset-url {
    display: block;
    max-width: 164px;
    overflow: hidden;
    border: 0;
    padding: 0;
    background: transparent;
    color: var(--ui-color-primary-strong);
    font-size: 13px;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }

  .asset-url:hover {
    text-decoration: underline;
  }

  .asset-url:focus-visible,
  .download-row-action:focus-visible,
  .detail-close:focus-visible,
  .detail-copy-row button:focus-visible {
    outline: 2px solid var(--ui-color-ring);
    outline-offset: 2px;
  }

  .download-status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 58px;
    border-radius: 999px;
    padding: 5px 9px;
    font-size: 12px;
    font-weight: 700;
    line-height: 1;
  }

  .download-status i {
    width: 7px;
    height: 7px;
    border-radius: 999px;
  }

  .download-status.online {
    background: var(--ui-color-success-soft);
    color: var(--ui-color-success-strong);
  }

  .download-status.online i {
    background: var(--ui-color-success);
  }

  .download-status.failed {
    background: var(--ui-color-danger-soft);
    color: var(--ui-color-danger-strong);
  }

  .download-status.failed i {
    background: var(--ui-color-danger);
  }

  .actions-col {
    display: flex;
    justify-content: flex-end;
    white-space: nowrap;
  }

  .download-row-action {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: transparent;
    color: var(--ui-color-foreground-secondary);
    cursor: pointer;
  }

  .download-row-action:hover {
    background: var(--ui-color-success-soft);
    color: var(--download-accent);
  }

  .download-row-action.danger:hover {
    background: var(--ui-color-danger-soft);
    color: var(--ui-color-danger-strong);
  }

  .download-pagination {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    color: var(--download-muted);
    font-size: 13px;
  }

  .download-detail-panel {
    position: relative;
    min-height: 540px;
    padding: 18px 18px 16px;
  }

  .detail-close {
    position: absolute;
    top: 16px;
    right: 14px;
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: transparent;
    color: var(--ui-color-foreground-secondary);
    cursor: pointer;
  }

  .detail-close:hover {
    background: var(--ui-color-surface-muted);
  }

  .detail-heading {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding-right: 32px;
    overflow-wrap: anywhere;
  }

  .detail-heading strong {
    color: var(--ui-color-foreground);
    font-size: 15px;
  }

  .detail-heading span,
  .detail-muted {
    color: var(--download-muted);
    font-size: 12px;
  }

  .detail-status {
    margin-top: 12px;
  }

  .detail-block {
    border-top: 1px solid var(--download-soft-line);
    margin-top: 16px;
    padding-top: 14px;
  }

  .detail-block small {
    display: block;
    margin-bottom: 8px;
    color: var(--ui-color-foreground-secondary);
    font-size: 12px;
    font-weight: 700;
  }

  .detail-copy-row,
  .detail-line {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .detail-copy-row {
    justify-content: space-between;
  }

  .detail-copy-row span {
    overflow: hidden;
    color: var(--ui-color-foreground-secondary);
    font-size: 12px;
    line-height: 1.5;
    text-overflow: ellipsis;
  }

  .detail-copy-row button {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 1px solid var(--ui-color-input);
    border-radius: var(--ui-radius-md);
    background: var(--ui-color-surface);
    color: var(--ui-color-foreground-muted);
    cursor: pointer;
  }

  .detail-copy-row button:hover {
    border-color: color-mix(in srgb, var(--ui-color-primary) 35%, var(--ui-color-border));
    color: var(--download-accent);
  }

  .detail-line {
    color: var(--ui-color-foreground-secondary);
    font-size: 13px;
  }

  .two-col {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }

  .two-col strong {
    display: block;
    color: var(--ui-color-foreground-secondary);
    font-size: 12px;
    font-weight: 600;
    line-height: 1.5;
  }

  .detail-actions {
    display: flex;
    gap: 10px;
    border-top: 1px solid var(--download-soft-line);
    margin-top: 16px;
    padding-top: 14px;
  }

  @media (max-width: 1280px) {
    .download-workspace {
      grid-template-columns: minmax(0, 1fr);
    }

    .download-detail-panel {
      min-height: 0;
    }
  }

  @media (max-width: 640px) {
    .two-col {
      grid-template-columns: minmax(0, 1fr);
    }

    .download-pagination,
    .detail-actions {
      align-items: stretch;
      flex-direction: column;
    }
  }
}
</style>
