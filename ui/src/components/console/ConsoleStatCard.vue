<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    value: string | number
    meta?: string
    tone?: 'blue' | 'green' | 'amber' | 'orange' | 'violet' | 'mint'
  }>(),
  {
    meta: '',
    tone: 'blue',
  },
)
</script>

<template>
  <article class="console-stat-card" :class="tone">
    <span class="console-stat-icon">
      <slot name="icon" />
    </span>
    <div class="console-stat-content">
      <small>{{ label }}</small>
      <strong>{{ value }}</strong>
      <p v-if="meta">{{ meta }}</p>
    </div>
  </article>
</template>

<style scoped lang="scss">
@layer halo-plugins.software {
  .console-stat-card {
    display: flex;
    gap: 14px;
    align-items: center;
    min-width: 0;
    border: 1px solid var(--ui-color-border);
    border-radius: var(--ui-radius-lg);
    background: var(--ui-color-surface);
    padding: 16px;
  }
  .console-stat-icon {
    display: grid;
    place-items: center;
    flex: none;
    height: 36px;
    width: 36px;
    border-radius: var(--ui-radius-md);
  }
  .console-stat-icon :deep(svg) {
    width: 20px;
    height: 20px;
  }
  .console-stat-content {
    min-width: 0;
  }

  .console-stat-card small,
  .console-stat-card p {
    color: var(--ui-color-foreground-muted);
    font-size: 13px;
  }

  .console-stat-card strong {
    display: block;
    margin-top: 6px;
    color: var(--ui-color-foreground);
    font-size: 24px;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
    font-weight: 700;
    line-height: 1;
  }

  .console-stat-card p {
    margin: 8px 0 0;
  }

  .console-stat-card.blue .console-stat-icon {
    background: var(--ui-color-primary-soft);
    color: var(--ui-color-primary-strong);
  }

  .console-stat-card.green .console-stat-icon,
  .console-stat-card.mint .console-stat-icon {
    background: var(--ui-color-success-soft);
    color: var(--ui-color-success-strong);
  }

  .console-stat-card.amber .console-stat-icon,
  .console-stat-card.orange .console-stat-icon {
    background: var(--ui-color-warning-soft);
    color: var(--ui-color-warning-strong);
  }

  .console-stat-card.violet .console-stat-icon {
    background: var(--ui-color-info-soft);
    color: var(--ui-color-info-strong);
  }

  @media (max-width: 720px) {
    .console-stat-card {
      padding: 12px;
      gap: 8px;
    }
    .console-stat-card strong {
      font-size: 20px;
    }
    .console-stat-icon {
      height: 28px;
      width: 28px;
    }
    .console-stat-icon :deep(svg) {
      width: 16px;
      height: 16px;
    }
  }
}
</style>
