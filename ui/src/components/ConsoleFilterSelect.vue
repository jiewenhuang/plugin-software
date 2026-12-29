<script setup lang="ts">
import { IconArrowDownLine, VDropdown, VDropdownItem } from '@halo-dev/components'
import { computed } from 'vue'

export type FilterSelectOption = {
  label: string
  value: string
  disabled?: boolean
}

const props = withDefaults(
  defineProps<{
    modelValue: string
    options: FilterSelectOption[]
    disabled?: boolean
    ariaLabel?: string
  }>(),
  {
    disabled: false,
    ariaLabel: '筛选',
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const selectedOption = computed(
  () => props.options.find((option) => option.value === props.modelValue) || props.options[0],
)

function selectOption(option: FilterSelectOption) {
  if (props.disabled || option.disabled) {
    return
  }
  emit('update:modelValue', option.value)
}
</script>

<template>
  <VDropdown placement="bottom-start">
    <button
      class="console-filter-select"
      type="button"
      :disabled="disabled"
      :aria-label="ariaLabel"
    >
      <span>{{ selectedOption?.label || '请选择' }}</span>
      <IconArrowDownLine />
    </button>
    <template #popper>
      <div class="console-filter-select-menu">
        <VDropdownItem
          v-for="option in options"
          :key="option.value"
          :selected="option.value === modelValue"
          :disabled="option.disabled"
          @click="selectOption(option)"
        >
          {{ option.label }}
        </VDropdownItem>
      </div>
    </template>
  </VDropdown>
</template>

<style scoped lang="scss">
@layer halo-plugins.software {
  .console-filter-select {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    height: var(--ui-control-height-md);
    border: 1px solid var(--ui-color-input);
    border-radius: var(--ui-radius-md);
    padding: 0 11px;
    background: var(--ui-color-surface);
    color: var(--ui-color-foreground-secondary);
    cursor: pointer;
    font-size: var(--ui-control-font-size-md);
    font-weight: 400;
    line-height: 1;
    transition:
      border-color 0.15s ease,
      box-shadow 0.15s ease,
      color 0.15s ease,
      background-color 0.15s ease;
  }

  .console-filter-select:hover,
  .console-filter-select:focus-visible {
    border-color: color-mix(in srgb, var(--ui-color-primary) 35%, var(--ui-color-border));
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
  }

  .console-filter-select:focus-visible {
    outline: none;
    box-shadow: 0 0 0 var(--ui-focus-ring-width) var(--ui-color-primary-soft);
  }

  .console-filter-select:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .console-filter-select span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .console-filter-select svg {
    width: 16px;
    height: 16px;
    flex: 0 0 auto;
    color: var(--ui-color-foreground-muted);
  }

  .console-filter-select-menu {
    min-width: 150px;
    max-width: 260px;
    max-height: min(320px, calc(100vh - 96px));
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 4px;
    scrollbar-gutter: stable;
  }
}
</style>
