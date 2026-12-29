<script setup lang="ts">
import { VCard } from '@halo-dev/components'
import { computed, useSlots } from 'vue'

const props = withDefaults(
  defineProps<{
    bodyClass?: string | string[]
  }>(),
  {
    bodyClass: '',
  },
)

const slots = useSlots()
const bodyClasses = computed(() =>
  [
    'console-table-card-body',
    ...(Array.isArray(props.bodyClass) ? props.bodyClass : [props.bodyClass]),
  ].filter(Boolean),
)
</script>

<template>
  <VCard flush class="console-table-card" :body-class="bodyClasses">
    <template v-if="slots.header" #header>
      <slot name="header" />
    </template>

    <template v-if="slots.toolbar" #toolbar>
      <slot name="toolbar" />
    </template>

    <slot />

    <template v-if="slots.footer" #footer>
      <slot name="footer" />
    </template>
  </VCard>
</template>
