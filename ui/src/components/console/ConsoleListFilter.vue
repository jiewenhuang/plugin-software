<script setup lang="ts">
import { VFilterDropdown } from '@halo-dev/components'
import { computed } from 'vue'
import type { FilterSelectOption } from '../ConsoleFilterSelect.vue'

const props = defineProps<{
  label: string
  options: FilterSelectOption[]
  disabled?: boolean
}>()
const value = defineModel<string>({ required: true })

// Halo uses undefined for an inactive filter. Each list puts its default first,
// including sort orders, whose default is a non-empty API value.
const fallback = computed(() => props.options[0]?.value ?? '')
const choices = computed(() => props.options.slice(1))
</script>

<template>
  <VFilterDropdown
    :model-value="value === fallback ? undefined : value"
    :label="label"
    :aria-label="`筛选${label}`"
    :disabled="disabled"
    :options="choices"
    :searchable="choices.length > 10"
    :clear-label="props.options[0]?.label"
    show-clear-option
    @update:model-value="value = String($event ?? fallback)"
  />
</template>
