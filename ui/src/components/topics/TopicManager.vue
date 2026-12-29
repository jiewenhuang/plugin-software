<script setup lang="ts">
import {
  IconAddCircle,
  IconArrowDownCircleLine,
  IconArrowDownLine,
  IconCheckboxCircle,
  IconClipboardLine,
  VModal,
  IconDeleteBin,
  IconLink,
  IconRiPencilFill,
  IconSave,
  IconArrowUpLine,
  VButton,
  VEmpty,
  VSkeleton,
  VTable,
  type TableColumn,
  VPagination,
  VSpace,
  VSwitch,
} from '@halo-dev/components'
import { computed, ref, watch } from 'vue'
import {
  emptyTopic,
  type SoftwareApp,
  type SoftwareTopic,
  type SoftwareTopicItem,
} from '@/api/software'
import ConsoleListFilter from '@/components/console/ConsoleListFilter.vue'
import type { FilterSelectOption } from '@/components/ConsoleFilterSelect.vue'
import ConsoleImagePicker from '@/components/console/ConsoleImagePicker.vue'
import ConsolePageScaffold from '@/components/console/ConsolePageScaffold.vue'
import ConsoleStatCard from '@/components/console/ConsoleStatCard.vue'
import ConsoleStatsGrid from '@/components/console/ConsoleStatsGrid.vue'
import ConsoleTableCard from '@/components/console/ConsoleTableCard.vue'
import ConsoleToolbar from '@/components/console/ConsoleToolbar.vue'
import { useDebouncedValue } from '@/composables/useDebouncedValue'
import ConsoleTokenSelector, {
  type TokenSelectorOption,
} from '@/components/console/ConsoleTokenSelector.vue'
import {
  buildTopicRows,
  buildTopicStats,
  filterTopicRows,
  formatTopicDate,
  formatTopicNumber,
  sortTopicRows,
  type TopicRow,
  type TopicSortKey,
  type TopicStatusFilter,
} from '@/views/topic-console'

const props = defineProps<{
  topics: SoftwareTopic[]
  loading: boolean
  saving: boolean
  deletingName: string
  editingName: string
  draft: SoftwareTopic
  apps: SoftwareApp[]
  appsLoading?: boolean
  createRequestKey?: number
  total?: number
  remote?: boolean
}>()

const emit = defineEmits<{
  refresh: []
  reset: []
  edit: [topic: SoftwareTopic]
  delete: [topic: SoftwareTopic]
  save: [topic: SoftwareTopic]
  'search-apps': [keyword: string]
  'selection-change': [selection: { count: number; names: string[]; titles: string[] }]
  'batch-delete': []
  'query-change': [
    query: {
      page: number
      size: number
      keyword: string
      status: TopicStatusFilter
      sort: TopicSortKey
    },
  ]
}>()

const page = ref(1)
const size = ref(20)
const keyword = ref('')
const debouncedKeyword = useDebouncedValue(keyword)
const selectedStatus = ref<TopicStatusFilter>('')
const selectedSort = ref<TopicSortKey>('created-desc')
const selectedNames = ref<string[]>([])
const composerOpen = ref(false)
const draftModel = ref<SoftwareTopic>(emptyTopic())
const statusOptions: FilterSelectOption[] = [
  { label: '全部', value: '' },
  { label: '已发布', value: 'published' },
  { label: '草稿', value: 'draft' },
  { label: '精选专题', value: 'featured' },
]
const sortOptions: FilterSelectOption[] = [
  { label: '创建时间 ↓', value: 'created-desc' },
  { label: '创建时间 ↑', value: 'created-asc' },
  { label: '优先级 ↑', value: 'priority-asc' },
  { label: '关联软件 ↓', value: 'apps-desc' },
  { label: '专题名称 ↑', value: 'title-asc' },
]

const rows = computed(() => buildTopicRows(props.topics))
const stats = computed(() => buildTopicStats(props.topics))
const hasFilters = computed(() => Boolean(keyword.value || selectedStatus.value))
const filteredRows = computed(() =>
  props.remote
    ? rows.value
    : sortTopicRows(
        filterTopicRows(rows.value, {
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
const canSaveDraft = computed(() =>
  Boolean(draftModel.value.spec.title?.trim() && draftModel.value.spec.slug?.trim()),
)
const composerTitle = computed(() => (props.editingName ? '编辑专题' : '新建专题'))
const selectedAppNames = computed(() =>
  (draftModel.value.spec.items || []).map((item) => item.appName).filter(Boolean),
)
const appOptions = computed<TokenSelectorOption[]>(() => {
  const optionMap = new Map<string, TokenSelectorOption>()
  props.apps.forEach((app) => {
    const name = app.metadata?.name
    if (!name) {
      return
    }
    optionMap.set(name, {
      label: app.spec.displayName || name,
      value: name,
      description: [
        app.spec.slug ? `/${app.spec.slug}` : '',
        app.spec.subtitle || app.spec.vendor || '',
      ]
        .filter(Boolean)
        .join(' · '),
    })
  })
  selectedAppNames.value.forEach((name) => {
    if (!optionMap.has(name)) {
      optionMap.set(name, {
        label: name,
        value: name,
      })
    }
  })
  return [...optionMap.values()]
})

function cloneTopic(topic: SoftwareTopic) {
  return JSON.parse(JSON.stringify(topic)) as SoftwareTopic
}

function openCreate() {
  emit('reset')
  draftModel.value = emptyTopic()
  composerOpen.value = true
  emit('search-apps', '')
}

function openEdit(row: TopicRow) {
  draftModel.value = cloneTopic(row.source)
  composerOpen.value = true
  emit('edit', row.source)
  emit('search-apps', '')
}

function closeComposer() {
  composerOpen.value = false
  emit('reset')
}

function saveDraft() {
  if (!canSaveDraft.value) {
    return
  }
  emit('save', topicPayload())
  composerOpen.value = false
}

function topicPayload() {
  const payload = cloneTopic(draftModel.value)
  payload.spec.items = (payload.spec.items || [])
    .filter((item) => item.appName)
    .map((item) => ({
      appName: item.appName,
      reason: item.reason?.trim() || undefined,
      priority: Number.isFinite(Number(item.priority)) ? Number(item.priority) : undefined,
    }))
  return payload
}

function setTopicAppNames(names: string[]) {
  const existingByName = new Map(
    (draftModel.value.spec.items || []).map((item) => [item.appName, item] as const),
  )
  draftModel.value.spec.items = names.filter(Boolean).map((name, index) => ({
    appName: name,
    reason: existingByName.get(name)?.reason || '',
    priority: existingByName.get(name)?.priority ?? (index + 1) * 10,
  }))
}

function topicAppLabel(appName: string) {
  return appOptions.value.find((option) => option.value === appName)?.label || appName
}

function topicAppDescription(appName: string) {
  return appOptions.value.find((option) => option.value === appName)?.description || appName
}

function updateTopicItem(appName: string, patch: Partial<SoftwareTopicItem>) {
  draftModel.value.spec.items = (draftModel.value.spec.items || []).map((item) =>
    item.appName === appName ? { ...item, ...patch } : item,
  )
}

function removeTopicItem(appName: string) {
  setTopicAppNames(selectedAppNames.value.filter((name) => name !== appName))
}

function moveTopicItem(index: number, direction: -1 | 1) {
  const items = [...(draftModel.value.spec.items || [])]
  const nextIndex = index + direction
  if (nextIndex < 0 || nextIndex >= items.length) {
    return
  }
  const [item] = items.splice(index, 1)
  items.splice(nextIndex, 0, item)
  draftModel.value.spec.items = items.map((current, currentIndex) => ({
    ...current,
    priority: (currentIndex + 1) * 10,
  }))
}

function clearFilters() {
  selectedSort.value = 'created-desc'
  keyword.value = ''
  selectedStatus.value = ''
  page.value = 1
}

function clearSelection() {
  selectedNames.value = []
}

function selectedTopicTitles() {
  const titleByName = new Map(rows.value.map((row) => [row.name, row.title]))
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
      draftModel.value = cloneTopic(draft)
      composerOpen.value = true
    }
  },
  { deep: true },
)

watch(
  () => props.createRequestKey,
  (key, oldKey) => {
    if (key === undefined || key === oldKey) {
      return
    }
    openCreate()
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
  [selectedNames, () => rows.value.map((row) => `${row.name}:${row.title}`).join(',')],
  () => {
    emit('selection-change', {
      count: selectedNames.value.length,
      names: [...selectedNames.value],
      titles: selectedTopicTitles(),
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
  { id: 'topic', header: '专题名称' },
  { id: 'status', header: '状态', meta: { minWidth: 100 } },
  { id: 'apps', header: '关联软件', meta: { align: 'right', minWidth: 90 } },
  { id: 'created', header: '创建时间', meta: { minWidth: 126 } },
  { id: 'actions', header: '操作', meta: { align: 'right', minWidth: 120 } },
] satisfies TableColumn<(typeof pagedRows.value)[number]>[]
</script>

<template>
  <ConsolePageScaffold class="topic-manager">
    <ConsoleStatsGrid>
      <ConsoleStatCard
        tone="mint"
        label="专题总数"
        :value="formatTopicNumber(remote ? effectiveTotal : stats.total)"
        :meta="`当前页 ${formatTopicNumber(rows.length)}`"
      >
        <template #icon>
          <IconClipboardLine />
        </template>
      </ConsoleStatCard>
      <ConsoleStatCard
        tone="green"
        label="已发布"
        :value="formatTopicNumber(stats.published)"
        :meta="remote ? '当前页公开专题' : '公开展示专题'"
      >
        <template #icon>
          <IconCheckboxCircle />
        </template>
      </ConsoleStatCard>
      <ConsoleStatCard
        tone="amber"
        label="草稿"
        :value="formatTopicNumber(stats.drafts)"
        :meta="remote ? '当前页未发布专题' : '待完善专题'"
      >
        <template #icon>
          <IconArrowDownCircleLine />
        </template>
      </ConsoleStatCard>
      <ConsoleStatCard
        tone="blue"
        label="关联软件"
        :value="formatTopicNumber(stats.linkedApps)"
        :meta="
          remote
            ? `当前页精选 ${formatTopicNumber(stats.featured)}`
            : `精选 ${formatTopicNumber(stats.featured)}`
        "
      >
        <template #icon>
          <IconLink />
        </template>
      </ConsoleStatCard>
    </ConsoleStatsGrid>

    <div class="topic-workspace">
      <ConsoleTableCard class="topic-table-panel">
        <template #toolbar>
          <ConsoleToolbar
            v-model="keyword"
            label="专题"
            name="topic-keyword"
            placeholder="输入关键词搜索"
            :loading="loading"
            v-model:selection="selectedNames"
            :selectable-names="pagedRows.map((row) => row.name)"
            :deleting="!!deletingName"
            @delete="emit('batch-delete')"
            @reset="clearFilters"
            @refresh="emit('refresh')"
          >
            <ConsoleListFilter label="状态" v-model="selectedStatus" :options="statusOptions" />
            <ConsoleListFilter label="排序" v-model="selectedSort" :options="sortOptions" />
          </ConsoleToolbar>
        </template>

        <VTable :data="pagedRows" :columns="columns" row-key="name" :loading="loading">
          <template #empty>
            <VEmpty :title="hasFilters ? '没有匹配的专题' : '暂无专题'">
              <template #actions>
                <VButton v-if="hasFilters" @click="clearFilters">重置筛选</VButton>
                <VButton
                  v-else
                  class="topic-primary-action"
                  color="primary"
                  variant="solid"
                  @click="openCreate"
                >
                  <template #icon>
                    <IconAddCircle />
                  </template>
                  新建专题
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
              :aria-label="`选择 ${row.title}`"
              @click.stop
            />
          </template>
          <template #cell-topic="{ original: row }">
            <div class="topic-name-cell">
              <span class="topic-cover" :class="row.tone">
                <img v-if="row.cover" :src="row.cover" alt="" />
                <span v-else>{{ row.initial }}</span>
              </span>
              <div>
                <strong>{{ row.title }}</strong>
                <small>/topics/{{ row.slug }} · {{ row.subtitle || row.name }}</small>
              </div>
            </div>
          </template>
          <template #cell-status="{ original: row }">
            <span class="topic-status" :class="row.status.className">
              <i></i>
              {{ row.status.text }}
            </span>
          </template>
          <template #cell-apps="{ original: row }">{{ formatTopicNumber(row.appCount) }}</template>
          <template #cell-created="{ original: row }">{{
            formatTopicDate(row.createdAt)
          }}</template>
          <template #cell-actions="{ original: row }">
            <div class="actions-col" @click.stop>
              <VSpace>
                <button class="topic-row-action" type="button" title="编辑" @click="openEdit(row)">
                  <IconRiPencilFill />
                </button>
                <button
                  class="topic-row-action danger"
                  type="button"
                  title="删除"
                  :disabled="deletingName === row.name"
                  @click="emit('delete', row.source)"
                >
                  <IconDeleteBin />
                </button>
              </VSpace></div
          ></template>
        </VTable>

        <template v-if="rows.length" #footer>
          <div class="topic-pagination">
            <span>共 {{ formatTopicNumber(effectiveTotal) }} 条</span>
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
    </div>

    <VModal
      v-if="composerOpen"
      :width="880"
      :title="composerTitle"
      layer-closable
      :before-close="() => !saving"
      @close="closeComposer"
    >
      <p class="modal-description">维护专题基本信息、封面、关联软件和前台路径</p>
      <div class="topic-form">
        <label class="topic-form-field full">
          <span>专题标题</span>
          <input v-model.trim="draftModel.spec.title" class="software-control" />
        </label>
        <label class="topic-form-field">
          <span>公开 slug</span>
          <input v-model.trim="draftModel.spec.slug" class="software-control" />
        </label>
        <label class="topic-form-field">
          <span>排序</span>
          <input v-model.number="draftModel.spec.priority" class="software-control" type="number" />
        </label>
        <label class="topic-form-field full">
          <span>副标题</span>
          <input v-model.trim="draftModel.spec.subtitle" class="software-control" />
        </label>
        <ConsoleImagePicker
          v-model="draftModel.spec.cover"
          class="topic-cover-picker"
          label="专题封面"
          description="用于专题列表和专题详情页展示。"
          empty-text="选择封面"
          preview-variant="cover"
        />
        <label class="switch-field">
          <VSwitch v-model="draftModel.spec.published" />
          <span>发布</span>
        </label>
        <label class="switch-field">
          <VSwitch v-model="draftModel.spec.featured" />
          <span>精选</span>
        </label>
        <label class="topic-form-field full">
          <span>描述</span>
          <textarea v-model.trim="draftModel.spec.description" class="software-control" rows="5" />
        </label>
      </div>

      <section class="topic-app-section">
        <div class="topic-app-heading">
          <div>
            <strong>关联软件</strong>
            <span>搜索软件后加入专题，可为每个软件填写推荐理由并调整展示顺序。</span>
          </div>
          <small>{{ formatTopicNumber(selectedAppNames.length) }} 个软件</small>
        </div>
        <ConsoleTokenSelector
          :model-value="selectedAppNames"
          :options="appOptions"
          :loading="appsLoading"
          placeholder="输入软件名称搜索"
          empty-text="没有匹配的软件"
          @update:model-value="setTopicAppNames"
          @search="emit('search-apps', $event)"
        />
        <div v-if="draftModel.spec.items?.length" class="topic-app-list">
          <article
            v-for="(item, index) in draftModel.spec.items"
            :key="item.appName"
            class="topic-app-item"
          >
            <div class="topic-app-main">
              <span class="topic-app-order">{{ index + 1 }}</span>
              <div>
                <strong>{{ topicAppLabel(item.appName) }}</strong>
                <small>{{ topicAppDescription(item.appName) }}</small>
              </div>
            </div>
            <label class="topic-app-reason">
              <span>推荐理由</span>
              <input
                :value="item.reason || ''"
                class="software-control"
                placeholder="例如：适合设计师的素材管理工具"
                @input="
                  updateTopicItem(item.appName, {
                    reason: ($event.target as HTMLInputElement).value,
                  })
                "
              />
            </label>
            <label class="topic-app-priority">
              <span>排序</span>
              <input
                :value="item.priority ?? 0"
                class="software-control"
                type="number"
                @input="
                  updateTopicItem(item.appName, {
                    priority: Number(($event.target as HTMLInputElement).value),
                  })
                "
              />
            </label>
            <div class="topic-app-actions">
              <button
                class="topic-row-action"
                type="button"
                title="上移"
                :disabled="index === 0"
                @click="moveTopicItem(index, -1)"
              >
                <IconArrowUpLine />
              </button>
              <button
                class="topic-row-action"
                type="button"
                title="下移"
                :disabled="index === draftModel.spec.items!.length - 1"
                @click="moveTopicItem(index, 1)"
              >
                <IconArrowDownLine />
              </button>
              <button
                class="topic-row-action danger"
                type="button"
                title="移除"
                @click="removeTopicItem(item.appName)"
              >
                <IconDeleteBin />
              </button>
            </div>
          </article>
        </div>
        <div v-else class="topic-app-empty">暂未添加软件</div>
      </section>

      <template #footer>
        <div class="modal-actions">
          <VButton :disabled="saving" @click="closeComposer">取消</VButton>
          <VButton
            class="topic-primary-action"
            color="primary"
            variant="solid"
            :disabled="!canSaveDraft"
            :loading="saving"
            @click="saveDraft"
          >
            <template #icon>
              <IconSave />
            </template>
            保存专题
          </VButton>
        </div>
      </template>
    </VModal>
  </ConsolePageScaffold>
</template>

<style scoped lang="scss">
@layer halo-plugins.software {
  .topic-manager {
    --topic-accent: var(--ui-color-primary);
    --topic-text: var(--ui-color-foreground);
    --topic-muted: var(--ui-color-foreground-muted);
    --topic-line: var(--ui-color-border);
    --topic-soft-line: var(--ui-color-border);

    position: relative;
  }

  .topic-row-action svg {
    width: 17px;
    height: 17px;
  }

  .topic-workspace {
    min-width: 0;
  }

  .topic-table-panel {
    overflow: hidden;
    min-width: 0;
  }

  .topic-name-cell {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .topic-cover {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    overflow: hidden;
    border-radius: var(--ui-radius-lg);
    color: var(--ui-color-primary-foreground);
    font-size: 17px;
    font-weight: 800;
  }

  .topic-cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .topic-cover.mint {
    background: var(--ui-color-success-soft);
    color: var(--ui-color-success-strong);
  }

  .topic-cover.blue {
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
  }

  .topic-cover.violet {
    background: var(--ui-color-info-soft);
    color: var(--ui-color-info-strong);
  }

  .topic-cover.amber {
    background: var(--ui-color-warning-soft);
    color: var(--ui-color-warning-strong);
  }

  .topic-cover.rose {
    background: var(--ui-color-danger-soft);
    color: var(--ui-color-danger-strong);
  }

  .topic-cover.slate {
    background: var(--ui-color-neutral-soft);
    color: var(--ui-color-neutral-strong);
  }

  .topic-name-cell strong,
  .topic-name-cell small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .topic-name-cell strong {
    color: var(--ui-color-foreground);
    font-weight: 700;
  }

  .topic-name-cell small {
    margin-top: 4px;
    color: var(--ui-color-foreground-muted);
  }

  .topic-status {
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

  .topic-status i {
    width: 7px;
    height: 7px;
    border-radius: 999px;
  }

  .topic-status.published {
    background: var(--ui-color-success-soft);
    color: var(--ui-color-success-strong);
  }

  .topic-status.published i {
    background: var(--ui-color-success);
  }

  .topic-status.draft {
    background: var(--ui-color-warning-soft);
    color: var(--ui-color-warning-strong);
  }

  .topic-status.draft i {
    background: var(--ui-color-warning);
  }

  .actions-col {
    display: flex;
    justify-content: flex-end;
    white-space: nowrap;
  }

  .topic-row-action {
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

  .topic-row-action:hover {
    background: var(--ui-color-primary-soft);
    color: var(--topic-accent);
  }

  .topic-row-action.danger:hover {
    background: var(--ui-color-danger-soft);
    color: var(--ui-color-danger-strong);
  }

  .topic-pagination {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    color: var(--topic-muted);
    font-size: 13px;
  }

  .modal-description {
    color: var(--topic-muted);
    font-size: 13px;
    line-height: 1.5;
  }

  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }

  .topic-form {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-top: 16px;
  }

  .topic-form-field {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .topic-form-field.full {
    grid-column: 1 / -1;
  }

  .topic-cover-picker {
    grid-column: 1 / -1;
  }

  .topic-form-field span,
  .switch-field span {
    color: var(--ui-color-foreground-secondary);
    font-size: 12px;
    font-weight: 700;
  }

  .switch-field {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 42px;
  }

  .topic-app-section {
    border-top: 1px solid var(--topic-soft-line);
    margin-top: 16px;
    padding-top: 16px;
  }

  .topic-app-heading {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 12px;
  }

  .topic-app-heading div {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 4px;
  }

  .topic-app-heading strong {
    color: var(--ui-color-foreground);
    font-size: 14px;
    font-weight: 700;
  }

  .topic-app-heading span,
  .topic-app-heading small {
    color: var(--topic-muted);
    font-size: 12px;
    line-height: 1.45;
  }

  .topic-app-heading small {
    flex: 0 0 auto;
  }

  .topic-app-list {
    display: grid;
    gap: 10px;
    margin-top: 12px;
  }

  .topic-app-item {
    display: grid;
    grid-template-columns: minmax(170px, 1.1fr) minmax(220px, 1.4fr) 92px auto;
    gap: 10px;
    align-items: end;
    border: 1px solid var(--ui-color-border);
    border-radius: var(--ui-radius-lg);
    padding: 12px;
    background: var(--ui-color-surface-subtle);
  }

  .topic-app-main {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    min-width: 0;
    padding-bottom: 3px;
  }

  .topic-app-order {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-color-primary-soft);
    color: var(--topic-accent);
    font-size: 12px;
    font-weight: 800;
  }

  .topic-app-main strong,
  .topic-app-main small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .topic-app-main strong {
    color: var(--ui-color-foreground);
    font-size: 13px;
    font-weight: 700;
  }

  .topic-app-main small {
    margin-top: 3px;
    color: var(--topic-muted);
    font-size: 12px;
  }

  .topic-app-reason,
  .topic-app-priority {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .topic-app-reason span,
  .topic-app-priority span {
    color: var(--ui-color-foreground-muted);
    font-size: 12px;
    font-weight: 700;
  }

  .topic-app-actions {
    display: flex;
    gap: 4px;
    justify-content: flex-end;
    padding-bottom: 5px;
  }

  .topic-app-actions .topic-row-action:disabled {
    cursor: not-allowed;
    opacity: 0.38;
  }

  .topic-app-empty {
    display: grid;
    place-items: center;
    min-height: 72px;
    border: 1px dashed var(--ui-color-input);
    border-radius: var(--ui-radius-lg);
    margin-top: 12px;
    background: var(--ui-color-surface-subtle);
    color: var(--topic-muted);
    font-size: 13px;
  }

  @media (max-width: 640px) {
    .topic-pagination {
      align-items: stretch;
      flex-direction: column;
    }

    .topic-form {
      grid-template-columns: 1fr;
    }

    .topic-app-heading {
      flex-direction: column;
    }

    .topic-app-item {
      grid-template-columns: 1fr;
    }

    .topic-app-actions {
      justify-content: flex-start;
      padding-bottom: 0;
    }

    .topic-modal-backdrop {
      align-items: end;
      padding: 14px;
    }

    .topic-modal-card {
      width: 100%;
      max-height: calc(100vh - 28px);
      padding: 18px;
    }
  }
}
</style>
