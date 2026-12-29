<template>
  <section class="console-page-scaffold">
    <slot />
  </section>
</template>

<style scoped lang="scss">
@layer halo-plugins.software {
  .console-page-scaffold {
    display: flex;
    box-sizing: border-box;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }
}
</style>
