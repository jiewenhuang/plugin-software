<script setup lang="ts">
import { IconSearch, VButton, VListToolbar } from '@halo-dev/components'
import { computed } from 'vue'

const props = defineProps<{
  label: string
  placeholder: string
  name: string
  loading: boolean
  deleting?: boolean
  selectableNames?: string[]
}>()
const emit = defineEmits<{
  refresh: []
  reset: []
  delete: []
}>()

const keyword = defineModel<string>({ required: true })
const selection = defineModel<string[]>('selection', { default: () => [] })

// The action bar counts all selected rows. The checkbox only affects this page.
const visible = computed(() => new Set(props.selectableNames?.filter(Boolean)))
const selectedOnPage = computed(() => selection.value.filter((name) => visible.value.has(name)))
// VListToolbar derives its action-bar toggle from selectedCount >= itemCount.
const itemCount = computed(
  () => visible.value.size + selection.value.length - selectedOnPage.value.length,
)

function togglePage(checked: boolean) {
  if (props.loading || props.deleting || !props.selectableNames) {
    return
  }
  selection.value = checked
    ? [...new Set([...selection.value, ...visible.value])]
    : selection.value.filter((name) => !visible.value.has(name))
}
</script>

<template>
  <VListToolbar
    :selectable="!!selectableNames"
    :item-count="itemCount"
    :selected-count="selection.length"
    :refreshing="loading"
    batch-actions-placement="action-bar"
    @select-all-change="togglePage"
    @clear-selection="selection = []"
    @clear-filters="emit('reset')"
    @refresh="emit('refresh')"
  >
    <template #selection>
      <input
        type="checkbox"
        :aria-label="`选择当前页${label}`"
        :disabled="loading || deleting || !visible.size"
        :checked="!!visible.size && selectedOnPage.length === visible.size"
        :indeterminate="!!selectedOnPage.length && selectedOnPage.length < visible.size"
        @change="togglePage(($event.target as HTMLInputElement).checked)"
      />
    </template>
    <template #search>
      <label class="software-search">
        <IconSearch />
        <input
          v-model.trim="keyword"
          :name="name"
          :placeholder="placeholder"
          :aria-label="`搜索${label}`"
          type="search"
          autocomplete="off"
        />
      </label>
    </template>
    <template #filters>
      <slot />
    </template>
    <template v-if="selectableNames" #batchActions>
      <VButton
        color="danger"
        variant="soft"
        :disabled="loading || deleting"
        @click="emit('delete')"
      >
        批量删除
      </VButton>
    </template>
  </VListToolbar>
</template>

<style scoped lang="scss">
@layer halo-plugins.software {
  .software-search {
    display: flex;
    align-items: center;
    gap: var(--ui-control-gap-md);
    width: min(18rem, 100%);
    min-width: 0;
    height: var(--ui-control-height-md);
    padding-inline: var(--ui-control-padding-x-md);
    background: var(--ui-color-surface);
    border: 1px solid var(--ui-color-input);
    border-radius: var(--ui-radius);
    color: var(--ui-color-foreground-muted);
    font-size: var(--ui-control-font-size-md);
  }

  .software-search:focus-within {
    border-color: var(--ui-color-ring);
    outline: var(--ui-focus-ring-width) solid var(--ui-color-primary-soft);
  }

  .software-search svg {
    flex-shrink: 0;
    width: var(--ui-control-icon-size-md);
    height: var(--ui-control-icon-size-md);
  }

  .software-search input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: 0;
    outline: none;
    color: var(--ui-color-foreground);
  }
}
</style>
