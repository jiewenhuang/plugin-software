<script setup lang="ts">
import {
  Dialog,
  IconAddCircle,
  IconArrowDownCircleLine,
  IconCheckboxCircle,
  IconClipboardLine,
  IconDeleteBin,
  IconGrid,
  IconLink,
  IconListSettings,
  IconRiPencilFill,
  IconSave,
  Toast,
  VButton,
  VEmpty,
  VLoading,
  VSkeleton,
  VTable,
  type TableColumn,
  VModal,
  VPagination,
  VSpace,
  VStatusDot,
  VSwitch,
} from '@halo-dev/components'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  createCategory,
  deleteCategory,
  emptyCategory,
  listAllCategories,
  listCategories,
  updateCategory,
  type SoftwareCategory,
} from '@/api/software'
import ConsoleListFilter from '@/components/console/ConsoleListFilter.vue'
import type { FilterSelectOption } from '@/components/ConsoleFilterSelect.vue'
import ConsolePageScaffold from '@/components/console/ConsolePageScaffold.vue'
import ConsoleStatCard from '@/components/console/ConsoleStatCard.vue'
import ConsoleStatsGrid from '@/components/console/ConsoleStatsGrid.vue'
import ConsoleTableCard from '@/components/console/ConsoleTableCard.vue'
import ConsoleToolbar from '@/components/console/ConsoleToolbar.vue'
import {
  buildCategoryRows,
  buildCategoryStats,
  buildCategoryTree,
  formatCategoryDate,
  sortCategoryRows,
  type CategorySortKey,
  type CategoryStatusFilter,
  type CategoryTreeNode,
} from '@/views/category-console'

type CategoryDropPosition = 'before' | 'inside' | 'after'

const page = ref(1)
const size = ref(20)
const total = ref(0)
const keyword = ref('')
const selectedParent = ref('')
const selectedStatus = ref<CategoryStatusFilter>('')
const selectedSort = ref<CategorySortKey>('created-desc')
const items = ref<SoftwareCategory[]>([])
const catalog = ref<SoftwareCategory[]>([])
const loading = ref(false)
const saving = ref(false)
const sortSaving = ref(false)
const deletingName = ref('')
const editingName = ref('')
const composerOpen = ref(false)
const draft = ref<SoftwareCategory>(emptyCategory())
const draggingName = ref('')
const dropTargetName = ref('')
const dropPosition = ref<CategoryDropPosition>('after')
let fetchSequence = 0
let searchTimer: ReturnType<typeof setTimeout> | undefined

const rows = computed(() => buildCategoryRows(catalog.value))
const pageRows = computed(() => buildCategoryRows(items.value))
const stats = computed(() => buildCategoryStats(catalog.value))
const treeItems = computed(() => flattenTree(buildCategoryTree(catalog.value)))
const isEditing = computed(() => Boolean(editingName.value))
const composerTitle = computed(() => (isEditing.value ? '编辑分类' : '新建分类'))
const canSave = computed(() =>
  Boolean(draft.value.spec.displayName?.trim() && draft.value.spec.slug?.trim()),
)
const parentOptions = computed<FilterSelectOption[]>(() => [
  { label: '全部分类', value: '' },
  ...rows.value
    .filter((row) => !row.parentName)
    .sort((left, right) => left.displayName.localeCompare(right.displayName))
    .map((row) => ({ label: row.displayName, value: row.name })),
])
const statusOptions: FilterSelectOption[] = [
  { label: '全部状态', value: '' },
  { label: '启用', value: 'enabled' },
  { label: '停用', value: 'disabled' },
]
const sortOptions: FilterSelectOption[] = [
  { label: '创建时间 ↓', value: 'created-desc' },
  { label: '创建时间 ↑', value: 'created-asc' },
  { label: '优先级 ↓', value: 'priority-desc' },
  { label: '优先级 ↑', value: 'priority-asc' },
]

async function fetchCategories(refreshCatalog = false) {
  const sequence = ++fetchSequence
  loading.value = true
  try {
    const [result, catalogResult] = await Promise.all([
      listCategories({
        page: page.value,
        size: size.value,
        keyword: keyword.value || undefined,
        visible:
          selectedStatus.value === 'enabled'
            ? true
            : selectedStatus.value === 'disabled'
              ? false
              : undefined,
        parentName: selectedParent.value || undefined,
        sort: sortParameter(selectedSort.value),
      }),
      refreshCatalog || !catalog.value.length ? listAllCategories() : Promise.resolve(undefined),
    ])
    if (sequence !== fetchSequence) {
      return
    }
    items.value = result.items
    total.value = result.total
    if (catalogResult) {
      catalog.value = catalogResult.items
    }
    if (!result.items.length && result.total > 0 && page.value > 1) {
      page.value -= 1
    }
  } finally {
    if (sequence === fetchSequence) {
      loading.value = false
    }
  }
}

function openCreate() {
  editingName.value = ''
  draft.value = emptyCategory()
  composerOpen.value = true
}

function openEdit(category: SoftwareCategory) {
  editingName.value = category.metadata?.name || ''
  draft.value = cloneCategory(category)
  composerOpen.value = true
}

function closeComposer() {
  if (saving.value) {
    return
  }
  editingName.value = ''
  draft.value = emptyCategory()
  composerOpen.value = false
}

async function save() {
  if (!canSave.value) {
    Toast.warning('分类名称和 slug 必填')
    return
  }
  if (
    draft.value.spec.parentName &&
    editingName.value &&
    (draft.value.spec.parentName === editingName.value ||
      isDescendant(draft.value.spec.parentName, editingName.value))
  ) {
    Toast.warning('不能将分类设置为自身或子分类的下级')
    return
  }

  const payload = cloneCategory(draft.value)
  payload.spec.parentName = payload.spec.parentName || undefined
  saving.value = true
  try {
    if (editingName.value) {
      await updateCategory(editingName.value, payload)
    } else {
      await createCategory(payload)
    }
    Toast.success('保存成功')
    closeComposerAfterSave()
    await fetchCategories(true)
  } finally {
    saving.value = false
  }
}

function confirmDelete(category: SoftwareCategory) {
  const name = category.metadata?.name
  if (!name) {
    return
  }
  Dialog.warning({
    title: '删除分类',
    description: `确定删除「${category.spec.displayName}」吗？`,
    confirmType: 'danger',
    onConfirm: async () => {
      deletingName.value = name
      try {
        await deleteCategory(name)
        if (editingName.value === name) {
          closeComposerAfterSave()
        }
        Toast.success('删除成功')
        await fetchCategories(true)
      } finally {
        deletingName.value = ''
      }
    },
  })
}

function clearFilters() {
  keyword.value = ''
  selectedParent.value = ''
  selectedStatus.value = ''
  selectedSort.value = 'created-desc'
  page.value = 1
}

function selectParent(name: string) {
  selectedParent.value = name
}

function startDrag(node: CategoryTreeNode, event: DragEvent) {
  if (sortSaving.value) {
    event.preventDefault()
    return
  }
  draggingName.value = node.name
  dropTargetName.value = ''
  event.dataTransfer?.setData('text/plain', node.name)
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
  }
}

function handleDragOver(node: CategoryTreeNode, event: DragEvent) {
  if (!canDropOn(node.name)) {
    return
  }
  event.preventDefault()
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const offsetY = event.clientY - bounds.top
  dropPosition.value =
    offsetY < bounds.height * 0.28 ? 'before' : offsetY > bounds.height * 0.72 ? 'after' : 'inside'
  dropTargetName.value = node.name
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }
}

async function dropOn(node: CategoryTreeNode, event: DragEvent) {
  event.preventDefault()
  if (!canDropOn(node.name)) {
    clearDragState()
    return
  }
  const draggedRow = rowByName(draggingName.value)
  const targetRow = rowByName(node.name)
  if (!draggedRow || !targetRow) {
    clearDragState()
    return
  }

  const targetParent = dropPosition.value === 'inside' ? targetRow.name : targetRow.parentName || ''
  const siblings = sortCategoryRows(
    rows.value.filter(
      (row) => (row.parentName || '') === targetParent && row.name !== draggedRow.name,
    ),
    'priority-asc',
  )
  const targetIndex =
    dropPosition.value === 'inside'
      ? 0
      : siblings.findIndex((candidate) => candidate.name === targetRow.name)
  if (targetIndex < 0) {
    clearDragState()
    return
  }
  const insertIndex =
    dropPosition.value === 'inside'
      ? 0
      : dropPosition.value === 'before'
        ? targetIndex
        : targetIndex + 1
  const nextRows = [...siblings]
  nextRows.splice(insertIndex, 0, { ...draggedRow, parentName: targetParent })

  sortSaving.value = true
  try {
    await Promise.all(
      nextRows.map((row, index) => {
        const source = cloneCategory(row.source)
        source.spec.parentName =
          row.name === draggedRow.name ? targetParent || undefined : row.parentName || undefined
        source.spec.priority = (index + 1) * 10
        return updateCategory(row.name, source)
      }),
    )
    Toast.success(dropPosition.value === 'inside' ? '分类层级已更新' : '分类顺序已更新')
    await fetchCategories(true)
  } catch {
    Toast.warning('分类顺序更新失败，请稍后重试')
  } finally {
    sortSaving.value = false
    clearDragState()
  }
}

function canDropOn(targetName: string) {
  return Boolean(
    draggingName.value &&
    draggingName.value !== targetName &&
    !isDescendant(targetName, draggingName.value),
  )
}

function clearDragState() {
  draggingName.value = ''
  dropTargetName.value = ''
  dropPosition.value = 'after'
}

function isParentOptionDisabled(name: string) {
  return Boolean(
    editingName.value && (name === editingName.value || isDescendant(name, editingName.value)),
  )
}

function isDescendant(targetName: string, ancestorName: string) {
  const rowsByName = new Map(rows.value.map((row) => [row.name, row]))
  let current = rowsByName.get(targetName)
  while (current?.parentName) {
    if (current.parentName === ancestorName) {
      return true
    }
    current = rowsByName.get(current.parentName)
  }
  return false
}

function rowByName(name: string) {
  return rows.value.find((row) => row.name === name)
}

function flattenTree(nodes: CategoryTreeNode[]): CategoryTreeNode[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children)])
}

function closeComposerAfterSave() {
  editingName.value = ''
  draft.value = emptyCategory()
  composerOpen.value = false
}

function cloneCategory(category: SoftwareCategory) {
  return JSON.parse(JSON.stringify(category)) as SoftwareCategory
}

function sortParameter(sort: CategorySortKey) {
  return {
    'created-desc': 'metadata.creationTimestamp,desc',
    'created-asc': 'metadata.creationTimestamp,asc',
    'priority-desc': 'spec.priority,desc',
    'priority-asc': 'spec.priority,asc',
  }[sort]
}

function parentLabel(name: string) {
  return name ? rowByName(name)?.displayName || name : '全部分类'
}

function formatNumber(value?: number) {
  return new Intl.NumberFormat('zh-CN').format(value || 0)
}

function indent(depth: number) {
  return `${depth * 20}px`
}

watch(keyword, () => {
  if (searchTimer) {
    clearTimeout(searchTimer)
  }
  searchTimer = setTimeout(() => {
    if (page.value === 1) {
      void fetchCategories()
    } else {
      page.value = 1
    }
  }, 250)
})

watch([selectedParent, selectedStatus, selectedSort, size], () => {
  if (page.value === 1) {
    void fetchCategories()
  } else {
    page.value = 1
  }
})

watch(page, () => void fetchCategories())

onMounted(() => void fetchCategories(true))
onBeforeUnmount(() => {
  if (searchTimer) {
    clearTimeout(searchTimer)
  }
  fetchSequence += 1
})

defineExpose({ openCreate })

const columns = [
  { id: 'category', header: '分类名称' },
  { id: 'apps', header: '软件数', meta: { align: 'right', minWidth: 90 } },
  { id: 'status', header: '状态', meta: { minWidth: 100 } },
  { id: 'created', header: '创建时间', meta: { minWidth: 126 } },
  { id: 'actions', header: '操作', meta: { align: 'right', minWidth: 120 } },
] satisfies TableColumn<(typeof pageRows.value)[number]>[]
</script>

<template>
  <ConsolePageScaffold class="category-console">
    <ConsoleTableCard>
      <template #toolbar>
        <ConsoleToolbar
          v-model="keyword"
          label="分类"
          name="category-keyword"
          placeholder="搜索分类名称"
          :loading="loading"
          @reset="clearFilters"
          @refresh="fetchCategories(true)"
        >
          <ConsoleListFilter label="父级分类" v-model="selectedParent" :options="parentOptions" />
          <ConsoleListFilter label="状态" v-model="selectedStatus" :options="statusOptions" />
          <ConsoleListFilter label="排序" v-model="selectedSort" :options="sortOptions" />
        </ConsoleToolbar>
      </template>
    </ConsoleTableCard>

    <div class="category-main-grid">
      <ConsoleTableCard>
        <div class="category-panel-heading">
          <div class="panel-title">
            <IconGrid />
            <strong>分类树</strong>
          </div>
          <button class="tree-add" type="button" title="新建分类" @click="openCreate">
            <IconAddCircle />
          </button>
        </div>

        <VLoading v-if="loading && !catalog.length" />
        <VEmpty v-else-if="!treeItems.length" title="暂无分类" />
        <div v-else class="category-tree">
          <div
            class="tree-node"
            :class="{ active: !selectedParent }"
            role="button"
            tabindex="0"
            @click="selectParent('')"
            @keydown.enter="selectParent('')"
            @keydown.space.prevent="selectParent('')"
          >
            <span class="tree-drag-placeholder" aria-hidden="true"></span>
            <span class="tree-icon"></span>
            <span>全部分类</span>
            <em>{{ stats.total }}</em>
          </div>
          <div
            v-for="node in treeItems"
            :key="node.name"
            class="tree-node"
            :class="{
              active: selectedParent === node.name,
              muted: !node.visible,
              root: node.depth === 0,
              dragging: draggingName === node.name,
              'drop-before': dropTargetName === node.name && dropPosition === 'before',
              'drop-after': dropTargetName === node.name && dropPosition === 'after',
              'drop-inside': dropTargetName === node.name && dropPosition === 'inside',
            }"
            role="button"
            tabindex="0"
            :style="{ '--tree-indent': indent(node.depth) }"
            @click="selectParent(node.name)"
            @dragover="handleDragOver(node, $event)"
            @dragleave="dropTargetName = dropTargetName === node.name ? '' : dropTargetName"
            @drop="dropOn(node, $event)"
            @keydown.enter="selectParent(node.name)"
            @keydown.space.prevent="selectParent(node.name)"
          >
            <span class="tree-line" aria-hidden="true"></span>
            <span
              class="tree-drag-handle"
              draggable="true"
              title="拖拽调整顺序"
              aria-label="拖拽调整顺序"
              @click.stop
              @dragend="clearDragState"
              @dragstart.stop="startDrag(node, $event)"
            >
              <IconListSettings />
            </span>
            <span class="tree-icon"></span>
            <span class="tree-label">{{ node.label }}</span>
            <em>{{ node.count }}</em>
          </div>
        </div>
        <div class="tree-hint">拖到节点中部设为子分类，上下边缘调整同级顺序</div>
      </ConsoleTableCard>

      <div class="category-content">
        <ConsoleTableCard>
          <div class="category-panel-heading">
            <div class="panel-title">
              <IconClipboardLine />
              <strong>分类概览</strong>
            </div>
          </div>
          <ConsoleStatsGrid class="category-stats">
            <ConsoleStatCard
              tone="blue"
              label="总分类数"
              :value="formatNumber(stats.total)"
              meta="所有分类数量"
            >
              <template #icon>
                <IconGrid />
              </template>
            </ConsoleStatCard>
            <ConsoleStatCard
              tone="green"
              label="启用数"
              :value="formatNumber(stats.enabled)"
              meta="已启用分类"
            >
              <template #icon>
                <IconCheckboxCircle />
              </template>
            </ConsoleStatCard>
            <ConsoleStatCard
              tone="amber"
              label="停用数"
              :value="formatNumber(stats.disabled)"
              meta="已停用分类"
            >
              <template #icon>
                <IconArrowDownCircleLine />
              </template>
            </ConsoleStatCard>
            <ConsoleStatCard
              tone="violet"
              label="未分类数"
              :value="formatNumber(stats.uncategorizedApps)"
              meta="未分配软件"
            >
              <template #icon>
                <IconLink />
              </template>
            </ConsoleStatCard>
          </ConsoleStatsGrid>
        </ConsoleTableCard>

        <ConsoleTableCard>
          <div class="category-table-heading">
            <strong>分类列表</strong>
            <span>当前筛选：{{ parentLabel(selectedParent) }}</span>
          </div>
          <VSkeleton v-if="loading" width="100%" :height="128" />
          <VEmpty v-else-if="!pageRows.length" title="没有匹配的分类">
            <template #actions>
              <VButton @click="clearFilters">重置筛选</VButton>
            </template>
          </VEmpty>
          <VTable v-else :data="pageRows" :columns="columns" row-key="name">
            <template #cell-category="{ original: row }">
              <div class="category-name-cell">
                <span class="category-folder"></span>
                <div>
                  <strong>{{ row.displayName }}</strong>
                  <small>/{{ row.slug }} / {{ row.name }}</small>
                </div>
              </div>
            </template>
            <template #cell-apps="{ original: row }">{{ formatNumber(row.appCount) }}</template>
            <template #cell-status="{ original: row }">
              <VStatusDot
                :color="row.visible ? 'success' : 'neutral'"
                :text="row.visible ? '启用' : '停用'"
              />
            </template>
            <template #cell-created="{ original: row }">{{
              formatCategoryDate(row.createdAt)
            }}</template>
            <template #cell-actions="{ original: row }">
              <div class="actions-col" @click.stop>
                <VSpace>
                  <button
                    class="table-icon-button"
                    type="button"
                    title="编辑"
                    @click="openEdit(row.source)"
                  >
                    <IconRiPencilFill />
                  </button>
                  <button
                    class="table-icon-button danger"
                    type="button"
                    title="删除"
                    :disabled="deletingName === row.name"
                    @click="confirmDelete(row.source)"
                  >
                    <IconDeleteBin />
                  </button>
                </VSpace></div
            ></template>
          </VTable>
          <template #footer>
            <div class="category-pagination">
              <span>共 {{ total }} 条</span>
              <VPagination
                :show-total="false"
                v-model:page="page"
                v-model:size="size"
                :total="total"
                :size-options="[10, 20, 50]"
              />
            </div>
          </template>
        </ConsoleTableCard>
      </div>
    </div>
  </ConsolePageScaffold>

  <VModal
    :before-close="() => !saving"
    v-if="composerOpen"
    :title="composerTitle"
    :width="720"
    @close="closeComposer"
  >
    <p class="modal-description">维护分类名称、公开路径、父级关系和展示状态。</p>
    <div class="category-form-grid">
      <label>
        <span>分类名称</span>
        <input v-model.trim="draft.spec.displayName" class="software-control" />
      </label>
      <label>
        <span>公开 slug</span>
        <input v-model.trim="draft.spec.slug" class="software-control" />
      </label>
      <label>
        <span>父级分类</span>
        <select v-model="draft.spec.parentName" class="software-control">
          <option value="">无父级</option>
          <option
            v-for="item in rows"
            :key="item.name"
            :value="item.name"
            :disabled="isParentOptionDisabled(item.name)"
          >
            {{ item.displayName }}
          </option>
        </select>
      </label>
      <label>
        <span>图标</span>
        <input v-model.trim="draft.spec.icon" class="software-control" />
      </label>
      <label>
        <span>排序</span>
        <input
          v-model.number="draft.spec.priority"
          class="software-control"
          type="number"
          min="0"
        />
      </label>
      <label class="switch-field category-switch">
        <VSwitch v-model="draft.spec.visible" />
        <span>启用</span>
      </label>
      <label class="category-form-full">
        <span>描述</span>
        <textarea v-model.trim="draft.spec.description" class="software-control" rows="4" />
      </label>
    </div>
    <template #footer>
      <VSpace>
        <VButton :disabled="saving" @click="closeComposer">取消</VButton>
        <VButton
          color="primary"
          variant="solid"
          :disabled="!canSave"
          :loading="saving"
          @click="save"
        >
          <template #icon>
            <IconSave />
          </template>
          {{ isEditing ? '保存修改' : '新建分类' }}
        </VButton>
      </VSpace>
    </template>
  </VModal>
</template>

<style scoped lang="scss">
@layer halo-plugins.software {
  .category-main-grid {
    display: grid;
    grid-template-columns: minmax(280px, 360px) minmax(0, 1fr);
    gap: 22px;
  }

  .category-content {
    display: flex;
    flex-direction: column;
    gap: 18px;
    min-width: 0;
  }

  .category-panel-heading,
  .category-table-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 18px 20px;
  }

  .category-panel-heading {
    border-bottom: 1px solid var(--ui-color-border);
  }

  .category-table-heading {
    padding-bottom: 12px;
  }

  .category-table-heading strong,
  .panel-title strong {
    color: var(--ui-color-foreground);
    font-size: 16px;
    font-weight: 700;
  }

  .category-table-heading span {
    color: var(--ui-color-foreground-muted);
    font-size: 12px;
  }

  .panel-title {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .panel-title svg {
    width: 18px;
    height: 18px;
    color: var(--ui-color-foreground-secondary);
  }

  .tree-add,
  .table-icon-button {
    display: inline-grid;
    place-items: center;
    border: 0;
    border-radius: var(--ui-radius-lg);
    background: transparent;
    color: var(--ui-color-foreground-secondary);
    cursor: pointer;
  }

  .tree-add {
    width: 30px;
    height: 30px;
  }

  .tree-add:hover,
  .table-icon-button:hover {
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
  }

  .category-tree {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px 16px;
  }

  .tree-node {
    position: relative;
    display: grid;
    grid-template-columns: 20px auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    border: 0;
    border-radius: var(--ui-radius-lg);
    padding: 0 10px 0 calc(8px + var(--tree-indent, 0px));
    background: transparent;
    color: var(--ui-color-foreground);
    font-size: 14px;
    cursor: pointer;
  }

  .tree-node:hover,
  .tree-node.active {
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
  }

  .tree-node.muted {
    color: var(--ui-color-foreground-muted);
  }

  .tree-node.dragging {
    opacity: 0.48;
  }

  .tree-node.drop-inside {
    background: var(--ui-color-primary-soft);
    box-shadow: inset 0 0 0 1px var(--ui-color-primary-soft);
  }

  .tree-node.drop-before::before,
  .tree-node.drop-after::after {
    content: '';
    position: absolute;
    left: calc(8px + var(--tree-indent, 0px));
    right: 10px;
    height: 2px;
    border-radius: 999px;
    background: var(--ui-color-primary);
  }

  .tree-node.drop-before::before {
    top: -3px;
  }

  .tree-node.drop-after::after {
    bottom: -3px;
  }

  .tree-drag-handle,
  .tree-drag-placeholder {
    display: inline-grid;
    place-items: center;
    width: 20px;
    height: 28px;
    color: var(--ui-color-foreground-subtle);
  }

  .tree-drag-handle {
    border-radius: var(--ui-radius-md);
    cursor: grab;
  }

  .tree-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tree-node em {
    min-width: 28px;
    border-radius: 999px;
    padding: 3px 8px;
    background: var(--ui-color-surface-muted);
    color: var(--ui-color-foreground-secondary);
    font-size: 12px;
    font-style: normal;
    text-align: center;
  }

  .tree-icon,
  .category-folder {
    position: relative;
    width: 16px;
    height: 13px;
    border: 1.6px solid currentColor;
    border-radius: var(--ui-radius-xs);
  }

  .tree-icon::before,
  .category-folder::before {
    content: '';
    position: absolute;
    top: -4px;
    left: 1px;
    width: 8px;
    height: 5px;
    border: 1.6px solid currentColor;
    border-bottom: 0;
    border-radius: 3px 3px 0 0;
    background: inherit;
  }

  .tree-line {
    position: absolute;
    top: -8px;
    bottom: 18px;
    left: calc(18px + var(--tree-indent, 0px));
    width: 1px;
    background: var(--ui-color-input);
  }

  .tree-node.root .tree-line,
  .tree-node:first-child .tree-line {
    display: none;
  }

  .tree-hint {
    border-top: 1px solid var(--ui-color-border);
    padding: 14px 16px;
    color: var(--ui-color-foreground-subtle);
    font-size: 12px;
    text-align: center;
  }

  .category-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    padding: 0 20px 20px;
  }

  .category-name-cell {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--ui-color-primary-strong);
  }

  .category-name-cell strong,
  .category-name-cell small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .category-name-cell strong {
    color: var(--ui-color-foreground);
  }

  .category-name-cell small {
    margin-top: 2px;
    color: var(--ui-color-foreground-muted);
    font-size: 12px;
  }

  .table-icon-button {
    width: 30px;
    height: 30px;
  }

  .table-icon-button.danger {
    color: var(--ui-color-danger-strong);
  }

  .actions-col {
    display: flex;
    justify-content: flex-end;
    white-space: nowrap;
  }

  .category-pagination {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 18px;
    width: 100%;
    color: var(--ui-color-foreground-muted);
    font-size: 13px;
  }

  .modal-description {
    margin: 0 0 16px;
    color: var(--ui-color-foreground-muted);
    font-size: 13px;
  }

  .category-form-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
  }

  .category-form-grid label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    color: var(--ui-color-foreground-secondary);
    font-size: 13px;
  }

  .category-form-full {
    grid-column: 1 / -1;
  }

  .switch-field {
    align-items: center;
    justify-content: center;
  }

  @media (max-width: 1100px) {
    .category-main-grid {
      grid-template-columns: 1fr;
    }

    .category-form-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 720px) {
    .category-form-grid {
      grid-template-columns: 1fr;
    }

    .category-stats {
      padding: 0 12px 12px;
    }
    .category-table-heading,
    .category-pagination {
      align-items: stretch;
      flex-direction: column;
    }
  }
}
</style>
