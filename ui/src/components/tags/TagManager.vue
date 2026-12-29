<script setup lang="ts">
import {
  IconAddCircle,
  IconCheckboxCircle,
  IconClipboardLine,
  VModal,
  IconDeleteBin,
  IconLink,
  IconMore,
  IconRiPencilFill,
  IconSave,
  IconStopCircle,
  VButton,
  VDropdown,
  VDropdownItem,
  VEmpty,
  VSkeleton,
  VTable,
  type TableColumn,
  VPagination,
  VSwitch,
} from '@halo-dev/components'
import { computed, ref, watch } from 'vue'
import { emptyTag, type SoftwareTag } from '@/api/software'
import ConsoleListFilter from '@/components/console/ConsoleListFilter.vue'
import type { FilterSelectOption } from '@/components/ConsoleFilterSelect.vue'
import ConsolePageScaffold from '@/components/console/ConsolePageScaffold.vue'
import ConsoleStatCard from '@/components/console/ConsoleStatCard.vue'
import ConsoleStatsGrid from '@/components/console/ConsoleStatsGrid.vue'
import ConsoleTableCard from '@/components/console/ConsoleTableCard.vue'
import ConsoleToolbar from '@/components/console/ConsoleToolbar.vue'
import { useDebouncedValue } from '@/composables/useDebouncedValue'
import {
  buildTagRows,
  buildTagStats,
  filterTagRows,
  formatTagDate,
  formatTagNumber,
  normalizeTagColor,
  sortTagRows,
  type TagRow,
  type TagSortKey,
  type TagStatusFilter,
} from '@/views/tag-console'

const props = defineProps<{
  tags: SoftwareTag[]
  loading: boolean
  saving: boolean
  deletingName: string
  editingName: string
  draft: SoftwareTag
  total?: number
  remote?: boolean
}>()

const emit = defineEmits<{
  refresh: []
  reset: []
  edit: [tag: SoftwareTag]
  delete: [tag: SoftwareTag]
  save: [tag: SoftwareTag]
  'selection-change': [selection: { count: number; names: string[]; titles: string[] }]
  'batch-delete': []
  'query-change': [
    query: {
      page: number
      size: number
      keyword: string
      status: TagStatusFilter
      sort: TagSortKey
    },
  ]
}>()

const page = ref(1)
const size = ref(20)
const keyword = ref('')
const debouncedKeyword = useDebouncedValue(keyword)
const selectedStatus = ref<TagStatusFilter>('')
const selectedSort = ref<TagSortKey>('usage-desc')
const selectedNames = ref<string[]>([])
const composerOpen = ref(false)
const draftModel = ref<SoftwareTag>(emptyTag())
const statusOptions: FilterSelectOption[] = [
  { label: '全部', value: '' },
  { label: '已使用', value: 'used' },
  { label: '未使用', value: 'unused' },
  { label: '隐藏', value: 'hidden' },
]
const sortOptions: FilterSelectOption[] = [
  { label: '使用次数 ↓', value: 'usage-desc' },
  { label: '使用次数 ↑', value: 'usage-asc' },
  { label: '创建时间 ↓', value: 'created-desc' },
  { label: '创建时间 ↑', value: 'created-asc' },
  { label: '标签名称 ↑', value: 'name-asc' },
]
const tagColorPresets = [
  { label: '蓝色', value: '#2563eb' },
  { label: '绿色', value: '#10a76f' },
  { label: '橙色', value: '#f97316' },
  { label: '粉色', value: '#ec4899' },
  { label: '紫色', value: '#7c3aed' },
  { label: '灰色', value: '#64748b' },
]

const rows = computed(() => buildTagRows(props.tags))
const stats = computed(() => buildTagStats(props.tags))
const hasFilters = computed(() => Boolean(keyword.value || selectedStatus.value))
const filteredRows = computed(() =>
  props.remote
    ? rows.value
    : sortTagRows(
        filterTagRows(rows.value, {
          keyword: keyword.value,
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
const hasValidDraftColor = computed(
  () => !draftModel.value.spec.color || Boolean(normalizeTagColor(draftModel.value.spec.color)),
)
const canSaveDraft = computed(() =>
  Boolean(
    draftModel.value.spec.displayName?.trim() &&
    draftModel.value.spec.slug?.trim() &&
    hasValidDraftColor.value,
  ),
)
const composerTitle = computed(() => (props.editingName ? '编辑标签' : '新建标签'))
const draftColorValue = computed(() => normalizeTagColor(draftModel.value.spec.color) || '#2563eb')

function cloneTag(tag: SoftwareTag) {
  return JSON.parse(JSON.stringify(tag)) as SoftwareTag
}

function openCreate() {
  emit('reset')
  draftModel.value = emptyTag()
  composerOpen.value = true
}

function openEdit(row: TagRow) {
  draftModel.value = cloneTag(row.source)
  composerOpen.value = true
  emit('edit', row.source)
}

function closeComposer() {
  composerOpen.value = false
  emit('reset')
}

function saveDraft() {
  if (!canSaveDraft.value) {
    return
  }
  const payload = cloneTag(draftModel.value)
  const color = normalizeTagColor(payload.spec.color)
  if (color) {
    payload.spec.color = color
  } else {
    delete payload.spec.color
  }
  emit('save', payload)
  if (!props.editingName) {
    composerOpen.value = false
  }
}

function setDraftColor(value: string) {
  const color = normalizeTagColor(value)
  draftModel.value.spec.color = color || value.trim()
}

function setDraftColorFromInput(event: Event) {
  setDraftColor((event.target as HTMLInputElement).value)
}

function clearDraftColor() {
  delete draftModel.value.spec.color
}

function colorVariableStyle(color?: string) {
  return color ? { '--tag-row-color': color } : undefined
}

function clearFilters() {
  selectedSort.value = 'usage-desc'
  keyword.value = ''
  selectedStatus.value = ''
  page.value = 1
}

function clearSelection() {
  selectedNames.value = []
}

function selectedTagTitles() {
  const titleByName = new Map(rows.value.map((row) => [row.name, row.displayName]))
  return selectedNames.value.map((name) => titleByName.get(name) || name)
}

watch([debouncedKeyword, selectedStatus, selectedSort, size], () => {
  page.value = 1
})

watch([page, size, debouncedKeyword, selectedStatus, selectedSort], () => {
  if (props.remote) {
    emit('query-change', {
      page: page.value,
      size: size.value,
      keyword: debouncedKeyword.value,
      status: selectedStatus.value,
      sort: selectedSort.value,
    })
  }
})

watch(effectiveTotal, (value) => {
  const lastPage = Math.max(1, Math.ceil(value / size.value))
  if (page.value > lastPage) {
    page.value = lastPage
  }
})

watch(
  () => props.draft,
  (draft) => {
    if (props.editingName) {
      draftModel.value = cloneTag(draft)
      composerOpen.value = true
    }
  },
  { deep: true },
)

watch(
  () => props.editingName,
  (editingName) => {
    if (!editingName) {
      composerOpen.value = false
    }
  },
)

watch(
  () => rows.value.map((row) => row.name).join(','),
  () => {
    const visible = new Set(rows.value.map((row) => row.name))
    selectedNames.value = selectedNames.value.filter((name) => visible.has(name))
  },
)

watch(
  [selectedNames, () => rows.value.map((row) => `${row.name}:${row.displayName}`).join(',')],
  () => {
    emit('selection-change', {
      count: selectedNames.value.length,
      names: [...selectedNames.value],
      titles: selectedTagTitles(),
    })
  },
  { immediate: true },
)

defineExpose({
  openCreate,
  clearSelection,
})

const columns = [
  { id: 'select', header: '', meta: { width: 44, align: 'center' } },
  { id: 'tag', header: '标签名称' },
  { id: 'slug', header: 'Slug' },
  { id: 'usage', header: '使用次数', meta: { align: 'right', minWidth: 90 } },
  { id: 'apps', header: '关联软件数', meta: { align: 'right', minWidth: 90 } },
  { id: 'status', header: '状态', meta: { minWidth: 100 } },
  { id: 'created', header: '创建时间', meta: { minWidth: 126 } },
  { id: 'actions', header: '操作', meta: { align: 'right', minWidth: 120 } },
] satisfies TableColumn<(typeof pagedRows.value)[number]>[]
</script>

<template>
  <ConsolePageScaffold class="tag-manager">
    <ConsoleStatsGrid>
      <ConsoleStatCard
        tone="violet"
        label="标签总数"
        :value="formatTagNumber(remote ? effectiveTotal : stats.total)"
        :meta="remote ? `当前页 ${formatTagNumber(rows.length)}` : '所有标签的总数'"
      >
        <template #icon>
          <IconLink />
        </template>
      </ConsoleStatCard>
      <ConsoleStatCard
        tone="green"
        label="已使用"
        :value="formatTagNumber(stats.used)"
        :meta="remote ? '当前页已关联软件' : '已关联软件的标签'"
      >
        <template #icon>
          <IconCheckboxCircle />
        </template>
      </ConsoleStatCard>
      <ConsoleStatCard
        tone="orange"
        label="未使用"
        :value="formatTagNumber(stats.unused)"
        :meta="remote ? '当前页未关联软件' : '未关联软件的标签'"
      >
        <template #icon>
          <IconStopCircle />
        </template>
      </ConsoleStatCard>
      <ConsoleStatCard
        tone="blue"
        label="关联软件数"
        :value="formatTagNumber(stats.linkedApps)"
        :meta="remote ? '当前页关联总数' : '标签关联的软件总数'"
      >
        <template #icon>
          <IconClipboardLine />
        </template>
      </ConsoleStatCard>
    </ConsoleStatsGrid>

    <ConsoleTableCard class="tag-table-panel">
      <template #toolbar>
        <ConsoleToolbar
          v-model="keyword"
          label="标签"
          name="tag-keyword"
          placeholder="搜索标签名称 / slug"
          :loading="loading"
          v-model:selection="selectedNames"
          :selectable-names="pagedRows.map((row) => row.name)"
          :deleting="!!deletingName"
          @delete="emit('batch-delete')"
          @reset="clearFilters"
          @refresh="emit('refresh')"
        >
          <ConsoleListFilter label="排序" v-model="selectedSort" :options="sortOptions" />
          <ConsoleListFilter label="状态" v-model="selectedStatus" :options="statusOptions" />
        </ConsoleToolbar>
      </template>

      <VTable :data="pagedRows" :columns="columns" row-key="name" :loading="loading">
        <template #empty>
          <VEmpty :title="hasFilters ? '没有匹配的标签' : '暂无标签'">
            <template #actions>
              <VButton v-if="hasFilters" @click="clearFilters">重置筛选</VButton>
              <VButton
                v-else
                class="tag-primary-action"
                color="primary"
                variant="solid"
                @click="openCreate"
              >
                <template #icon>
                  <IconAddCircle />
                </template>
                新建标签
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
            :aria-label="`选择 ${row.displayName}`"
            @click.stop
          />
        </template>
        <template #cell-tag="{ original: row }">
          <div class="tag-name-cell" :style="colorVariableStyle(row.colorValue)">
            <span class="tag-dot" :class="row.colorClass"></span>
            <strong>{{ row.displayName }}</strong>
            <span class="tag-chip" :class="row.chipClass">{{
              formatTagNumber(row.usageCount)
            }}</span>
          </div>
        </template>
        <template #cell-slug="{ original: row }">
          <span class="slug-cell">{{ row.slug }}</span>
        </template>
        <template #cell-usage="{ original: row }">
          <span class="usage-count">{{ formatTagNumber(row.usageCount) }}</span>
        </template>
        <template #cell-apps="{ original: row }">
          <button class="linked-count" type="button">
            {{ formatTagNumber(row.linkedApps) }}
          </button>
        </template>
        <template #cell-status="{ original: row }">
          <span class="tag-status" :class="row.status.className">
            {{ row.status.text }}
          </span>
        </template>
        <template #cell-created="{ original: row }">{{ formatTagDate(row.createdAt) }}</template>
        <template #cell-actions="{ original: row }">
          <div class="actions-col" @click.stop>
            <VDropdown placement="bottom-end">
              <button class="tag-more-button" type="button" title="更多操作">
                <IconMore />
              </button>
              <template #popper>
                <VDropdownItem @click="openEdit(row)">
                  <template #prefix-icon>
                    <IconRiPencilFill />
                  </template>
                  编辑标签
                </VDropdownItem>
                <VDropdownItem
                  type="danger"
                  :disabled="deletingName === row.name"
                  @click="emit('delete', row.source)"
                >
                  <template #prefix-icon>
                    <IconDeleteBin />
                  </template>
                  删除标签
                </VDropdownItem>
              </template>
            </VDropdown>
          </div>
        </template>
      </VTable>

      <template v-if="rows.length" #footer>
        <div class="tag-pagination">
          <span>共 {{ formatTagNumber(effectiveTotal) }} 个标签</span>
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

    <VModal
      v-if="composerOpen"
      :width="640"
      :title="composerTitle"
      layer-closable
      :before-close="() => !saving"
      @close="closeComposer"
    >
      <p class="modal-description">维护标签名称、公开路径、颜色、可见状态和描述。</p>
      <div class="tag-form">
        <label class="tag-form-field">
          <span>标签名称</span>
          <input v-model.trim="draftModel.spec.displayName" class="software-control" />
        </label>
        <label class="tag-form-field">
          <span>公开 slug</span>
          <input v-model.trim="draftModel.spec.slug" class="software-control" />
        </label>
        <div class="tag-form-field full">
          <span>标签颜色</span>
          <div class="tag-color-row">
            <label class="tag-color-picker" :style="colorVariableStyle(draftColorValue)">
              <input
                class="tag-color-native"
                type="color"
                :value="draftColorValue"
                aria-label="选择标签颜色"
                @input="setDraftColorFromInput"
              />
            </label>
            <input
              v-model.trim="draftModel.spec.color"
              class="software-control tag-color-text"
              placeholder="#2563eb"
            />
            <button class="tag-color-clear" type="button" @click="clearDraftColor">清除</button>
          </div>
          <div class="tag-color-presets" aria-label="常用标签颜色">
            <button
              v-for="preset in tagColorPresets"
              :key="preset.value"
              class="tag-color-preset"
              :class="{ active: normalizeTagColor(draftModel.spec.color) === preset.value }"
              :style="colorVariableStyle(preset.value)"
              type="button"
              :title="preset.label"
              :aria-label="preset.label"
              @click="setDraftColor(preset.value)"
            ></button>
          </div>
          <span v-if="!hasValidDraftColor" class="tag-color-error"
            >请输入 #RRGGBB 格式的颜色值</span
          >
        </div>
        <label class="tag-form-field">
          <span>排序</span>
          <input v-model.number="draftModel.spec.priority" class="software-control" type="number" />
        </label>
        <label class="switch-field">
          <VSwitch v-model="draftModel.spec.visible" />
          <span>可见</span>
        </label>
        <label class="tag-form-field full">
          <span>描述</span>
          <textarea v-model.trim="draftModel.spec.description" class="software-control" rows="4" />
        </label>
      </div>

      <template #footer>
        <div class="modal-actions">
          <VButton :disabled="saving" @click="closeComposer">取消</VButton>
          <VButton
            class="tag-primary-action"
            color="primary"
            variant="solid"
            :disabled="!canSaveDraft"
            :loading="saving"
            @click="saveDraft"
          >
            <template #icon>
              <IconSave />
            </template>
            保存标签
          </VButton>
        </div>
      </template>
    </VModal>
  </ConsolePageScaffold>
</template>

<style scoped lang="scss">
@layer halo-plugins.software {
  .tag-manager {
    --tag-accent: var(--ui-color-primary-strong);
    --tag-text: var(--ui-color-foreground);
    --tag-muted: var(--ui-color-foreground-muted);
    --tag-line: var(--ui-color-border);
    --tag-soft-line: var(--ui-color-border);
  }

  .tag-more-button svg {
    width: 17px;
    height: 17px;
  }

  .tag-name-cell {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .tag-dot {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    flex: 0 0 auto;
  }

  .tag-dot.violet {
    background: var(--ui-color-info);
  }

  .tag-dot.emerald {
    background: var(--ui-color-success);
  }

  .tag-dot.orange {
    background: var(--ui-color-warning);
  }

  .tag-dot.blue {
    background: var(--ui-color-primary);
  }

  .tag-dot.pink {
    background: var(--ui-color-danger);
  }

  .tag-dot.slate {
    background: var(--ui-color-foreground-muted);
  }

  .tag-dot.custom {
    background: var(--tag-row-color);
  }

  .tag-name-cell strong {
    overflow: hidden;
    color: var(--ui-color-foreground);
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag-chip {
    border-radius: 999px;
    padding: 3px 9px;
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-info-strong);
    font-size: 12px;
    font-weight: 700;
  }

  .tag-chip.emerald {
    background: var(--ui-color-success-soft);
    color: var(--ui-color-success-strong);
  }

  .tag-chip.orange {
    background: var(--ui-color-warning-soft);
    color: var(--ui-color-warning-strong);
  }

  .tag-chip.blue {
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
  }

  .tag-chip.pink {
    background: var(--ui-color-danger-soft);
    color: var(--ui-color-danger-strong);
  }

  .tag-chip.slate,
  .tag-chip.muted {
    background: var(--ui-color-border);
    color: var(--ui-color-foreground-muted);
  }

  .tag-chip.custom {
    background: color-mix(in srgb, var(--tag-row-color) 14%, var(--ui-color-surface));
    color: var(--tag-row-color);
  }

  .slug-cell,
  .date-cell {
    color: var(--ui-color-foreground-muted);
  }

  .usage-count {
    color: var(--ui-color-foreground);
    font-weight: 700;
  }

  .linked-count {
    border: 0;
    padding: 0;
    background: transparent;
    color: var(--ui-color-primary-strong);
    cursor: pointer;
    font-weight: 700;
  }

  .tag-status {
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 700;
    line-height: 1;
  }

  .tag-status.used {
    background: var(--ui-color-success-soft);
    color: var(--ui-color-success-strong);
  }

  .tag-status.unused,
  .tag-status.hidden {
    background: var(--ui-color-border);
    color: var(--ui-color-foreground-muted);
  }

  .actions-col {
    display: flex;
    justify-content: flex-end;
    white-space: nowrap;
  }

  .tag-more-button {
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: transparent;
    color: var(--ui-color-foreground-secondary);
    cursor: pointer;
  }

  .tag-more-button:hover {
    background: var(--ui-color-success-soft);
    color: var(--tag-accent);
  }

  .tag-pagination {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    color: var(--tag-muted);
    font-size: 13px;
  }

  .modal-description {
    color: var(--tag-muted);
    font-size: 13px;
    line-height: 1.5;
  }

  .tag-form {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-top: 16px;
  }

  .tag-form-field {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .tag-form-field.full {
    grid-column: 1 / -1;
  }

  .tag-form-field span,
  .switch-field span {
    color: var(--ui-color-foreground-secondary);
    font-size: 12px;
    font-weight: 700;
  }

  .tag-color-row {
    display: grid;
    grid-template-columns: 46px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
  }

  .tag-color-picker {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 46px;
    height: var(--ui-control-height-md);
    border: 1px solid var(--ui-color-input);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-color-surface);
    cursor: pointer;
  }

  .tag-color-picker::before,
  .tag-color-preset::before {
    width: 24px;
    height: 24px;
    border: 1px solid var(--ui-color-border-strong);
    border-radius: 999px;
    background: var(--tag-row-color);
    content: '';
  }

  .tag-color-native {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }

  .tag-color-text {
    font-family:
      ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace;
  }

  .tag-color-clear {
    height: var(--ui-control-height-md);
    border: 1px solid var(--ui-color-input);
    border-radius: var(--ui-radius-lg);
    padding: 0 12px;
    background: var(--ui-color-surface);
    color: var(--ui-color-foreground-secondary);
    cursor: pointer;
    font-size: 13px;
    font-weight: 700;
  }

  .tag-color-clear:hover {
    border-color: color-mix(in srgb, var(--ui-color-primary) 35%, var(--ui-color-border));
    color: var(--tag-accent);
  }

  .tag-color-presets {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .tag-color-preset {
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--ui-color-input);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-color-surface);
    cursor: pointer;
  }

  .tag-color-preset.active {
    border-color: var(--tag-row-color);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--tag-row-color) 16%, transparent);
  }

  .tag-color-error {
    color: var(--ui-color-danger-strong);
    font-size: 12px;
  }

  .switch-field {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 42px;
  }

  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }

  @media (max-width: 640px) {
    .tag-pagination {
      align-items: stretch;
      flex-direction: column;
    }

    .tag-form {
      grid-template-columns: 1fr;
    }
  }
}
</style>
