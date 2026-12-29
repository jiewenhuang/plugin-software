import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import ConsoleFilterSelect from '../../ConsoleFilterSelect.vue'
import ConsoleImagePicker from '../ConsoleImagePicker.vue'
import ConsolePageScaffold from '../ConsolePageScaffold.vue'
import ConsoleStatCard from '../ConsoleStatCard.vue'
import ConsoleStatsGrid from '../ConsoleStatsGrid.vue'
import ConsoleTableCard from '../ConsoleTableCard.vue'
import ConsoleListFilter from '../ConsoleListFilter.vue'
import ConsoleToolbar from '../ConsoleToolbar.vue'

vi.mock('@halo-dev/components', async () => {
  const { defineComponent, h } = await import('vue')
  const IconStub = defineComponent({
    name: 'IconStub',
    setup() {
      return () => h('svg')
    },
  })
  return {
    IconArrowDownLine: IconStub,
    IconSearch: IconStub,
    VListToolbar: defineComponent({
      name: 'VListToolbar',
      props: ['selectable', 'selectedCount', 'itemCount', 'batchActionsPlacement'],
      emits: ['select-all-change', 'clear-selection', 'clear-filters', 'refresh'],
      setup(props, { slots }) {
        return () =>
          h('div', [
            props.selectable ? slots.selection?.() : null,
            slots.search?.(),
            slots.filters?.(),
            props.selectedCount ? slots.batchActions?.() : null,
          ])
      },
    }),
    VFilterDropdown: defineComponent({
      name: 'VFilterDropdown',
      props: ['modelValue', 'options', 'clearLabel', 'searchable'],
      emits: ['update:modelValue'],
      setup() {
        return () => h('button')
      },
    }),
    IconArrowUpDownLine: IconStub,
    IconDeleteBin: IconStub,
    IconImageAddLine: IconStub,
    IconLink: IconStub,
    IconUpload: IconStub,
    Toast: {
      error: vi.fn(),
      success: vi.fn(),
      warning: vi.fn(),
    },
    VButton: defineComponent({
      name: 'VButton',
      setup(_, { attrs, slots }) {
        return () => h('button', attrs, slots.default?.())
      },
    }),
    VCard: defineComponent({
      name: 'VCard',
      props: {
        bodyClass: {
          type: [String, Array],
          default: '',
        },
      },
      setup(props, { slots }) {
        return () =>
          h(
            'section',
            {
              class: 'v-card-stub',
              'data-body-class': Array.isArray(props.bodyClass)
                ? props.bodyClass.join(' ')
                : props.bodyClass,
            },
            [
              h('header', slots.header?.()),
              h('div', { class: 'v-card-body' }, slots.default?.()),
              h('footer', slots.footer?.()),
            ],
          )
      },
    }),
    VDropdown: defineComponent({
      name: 'VDropdown',
      setup(_, { slots }) {
        return () =>
          h('div', { class: 'v-dropdown-stub' }, [
            slots.default?.(),
            h('div', { class: 'v-dropdown-popper' }, slots.popper?.()),
          ])
      },
    }),
    VDropdownItem: defineComponent({
      name: 'VDropdownItem',
      props: {
        disabled: {
          type: Boolean,
          default: false,
        },
        selected: {
          type: Boolean,
          default: false,
        },
      },
      setup(props, { attrs, slots }) {
        return () =>
          h(
            'button',
            {
              ...attrs,
              disabled: props.disabled,
              'data-selected': props.selected ? 'true' : 'false',
            },
            slots.default?.(),
          )
      },
    }),
    VModal: defineComponent({
      name: 'VModal',
      props: {
        title: {
          type: String,
          default: '',
        },
      },
      setup(props, { slots }) {
        return () =>
          h('section', { class: 'v-modal-stub' }, [
            h('h2', props.title),
            h('div', slots.default?.()),
            h('footer', slots.footer?.()),
          ])
      },
    }),
    VSpace: defineComponent({
      name: 'VSpace',
      setup(_, { slots }) {
        return () => h('div', { class: 'v-space-stub' }, slots.default?.())
      },
    }),
  }
})

vi.mock('@halo-dev/api-client', () => ({
  consoleApiClient: {
    storage: {
      attachment: {
        uploadAttachmentForConsole: vi.fn(),
      },
    },
  },
}))

describe('console shared components', () => {
  it('renders the page scaffold with consistent content class', () => {
    const wrapper = mount(ConsolePageScaffold, {
      slots: {
        default: '<p>页面内容</p>',
      },
    })

    expect(wrapper.classes()).toContain('console-page-scaffold')
    expect(wrapper.text()).toContain('页面内容')
  })

  it('groups stat cards and renders stat content through a stable API', () => {
    const wrapper = mount(ConsoleStatsGrid, {
      slots: {
        default: `
          <ConsoleStatCard tone="blue" label="总数" value="12" meta="本页 4">
            <template #icon><span data-test="icon">i</span></template>
          </ConsoleStatCard>
        `,
      },
      global: {
        components: {
          ConsoleStatCard,
        },
      },
    })

    expect(wrapper.classes()).toContain('console-stats-grid')
    expect(wrapper.find('.console-stat-card').classes()).toContain('blue')
    expect(wrapper.text()).toContain('总数')
    expect(wrapper.text()).toContain('12')
    expect(wrapper.text()).toContain('本页 4')
    expect(wrapper.find('[data-test="icon"]').exists()).toBe(true)
  })

  it('renders a table card with header body footer and the shared body class', () => {
    const wrapper = mount(ConsoleTableCard, {
      props: {
        bodyClass: 'custom-body',
      },
      slots: {
        header: '<span>筛选栏</span>',
        default: '<table><tbody><tr><td>列表</td></tr></tbody></table>',
        footer: '<span>分页</span>',
      },
    })

    expect(wrapper.find('.v-card-stub').attributes('data-body-class')).toContain(
      'console-table-card-body',
    )
    expect(wrapper.find('.v-card-stub').attributes('data-body-class')).toContain('custom-body')
    expect(wrapper.text()).toContain('筛选栏')
    expect(wrapper.text()).toContain('列表')
    expect(wrapper.text()).toContain('分页')
  })

  const toolbarProps = {
    label: '软件',
    name: 'software-keyword',
    placeholder: '搜索软件',
    loading: false,
    modelValue: 'Halo',
    selectableNames: ['first', 'second'],
  }

  it('keeps search and filters visible during batch selection and forwards clear events', async () => {
    const wrapper = mount(ConsoleToolbar, {
      props: { ...toolbarProps, selection: ['first'] },
      slots: { default: '<span>状态</span>' },
    })
    const toolbar = wrapper.getComponent({ name: 'VListToolbar' })
    expect(toolbar.props('batchActionsPlacement')).toBe('action-bar')
    expect(wrapper.text()).toContain('状态')
    expect(wrapper.get('input[type=search]').element).toHaveProperty('value', 'Halo')
    const check = wrapper.get('input[type=checkbox]')
    expect(check.element).toHaveProperty('indeterminate', true)
    await check.setValue(true)
    expect(wrapper.emitted('update:selection')?.[0]).toEqual([['first', 'second']])
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('delete')).toHaveLength(1)
    toolbar.vm.$emit('clear-selection')
    toolbar.vm.$emit('clear-filters')
    expect(wrapper.emitted('update:selection')?.[1]).toEqual([[]])
    expect(wrapper.emitted('reset')).toHaveLength(1)
  })

  it('uses current-page selection for the checkbox and total selection for the action bar', async () => {
    const wrapper = mount(ConsoleToolbar, {
      props: { ...toolbarProps, selection: ['elsewhere', 'first', 'second'] },
    })
    const toolbar = wrapper.getComponent({ name: 'VListToolbar' })
    expect(toolbar.props('selectedCount')).toBe(3)
    expect(toolbar.props('itemCount')).toBe(3)
    await wrapper.get('input[type=checkbox]').setValue(false)
    expect(wrapper.emitted('update:selection')?.[0]).toEqual([['elsewhere']])
    await wrapper.setProps({ selection: ['elsewhere', 'first'] })
    expect(toolbar.props('selectedCount')).toBe(2)
    expect(toolbar.props('itemCount')).toBe(3)
    toolbar.vm.$emit('select-all-change', true)
    expect(wrapper.emitted('update:selection')?.[1]).toEqual([['elsewhere', 'first', 'second']])
    await wrapper.setProps({ selectableNames: undefined, selection: [] })
    expect(wrapper.find('input[type=checkbox]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('批量删除')
  })

  it.each(['', 'created-desc'])(
    'restores the API default %j when a filter is cleared',
    async (fallback) => {
      const options = [
        { label: '默认', value: fallback },
        { label: '其他', value: 'other' },
      ]
      const wrapper = mount(ConsoleListFilter, {
        props: { modelValue: fallback, label: '排序', options },
      })
      const dropdown = wrapper.getComponent({ name: 'VFilterDropdown' })
      expect(dropdown.props('modelValue')).toBeUndefined()
      expect(dropdown.props('options')).toEqual([options[1]])
      dropdown.vm.$emit('update:modelValue', 'other')
      expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['other'])
      await wrapper.setProps({ modelValue: 'other' })
      dropdown.vm.$emit('update:modelValue', undefined)
      expect(wrapper.emitted('update:modelValue')?.[1]).toEqual([fallback])
    },
  )

  it('renders long filter select menus through the shared popper content', async () => {
    const wrapper = mount(ConsoleFilterSelect, {
      props: {
        modelValue: '',
        options: [
          { label: '全部分类', value: '' },
          ...Array.from({ length: 48 }, (_, index) => ({
            label: `测试分类 ${index + 1}`,
            value: `category-${index + 1}`,
          })),
        ],
      },
    })

    expect(wrapper.find('.console-filter-select-menu').exists()).toBe(true)
    expect(wrapper.findAll('.v-dropdown-popper button')).toHaveLength(49)

    await wrapper.findAll('.v-dropdown-popper button')[12].trigger('click')

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['category-12'])
  })

  it('opens an explicit image source chooser before selecting media', async () => {
    const wrapper = mount(ConsoleImagePicker, {
      props: {
        label: '软件图标',
        modelValue: '/upload/icon.png',
      },
      global: {
        components: {
          AttachmentSelectorModal: {
            name: 'AttachmentSelectorModal',
            emits: ['select', 'close'],
            template: '<div class="attachment-selector-stub" />',
          },
        },
      },
    })

    await wrapper.find('.image-preview-action').trigger('click')

    expect(wrapper.find('.source-options').exists()).toBe(true)
    expect(wrapper.text()).toContain('直接上传')
    expect(wrapper.text()).toContain('从附件库选择')
    expect(wrapper.text()).toContain('输入图片地址')
    expect(wrapper.find('.attachment-selector-stub').exists()).toBe(false)

    const chooseAttachment = () =>
      wrapper.findAll('.source-option').find((option) => option.text().includes('从附件库选择'))!
    await chooseAttachment().trigger('click')
    expect(wrapper.find('.source-options').exists()).toBe(false)
    const selector = () => wrapper.getComponent({ name: 'AttachmentSelectorModal' })
    selector().vm.$emit('close')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.attachment-selector-stub').exists()).toBe(false)
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    await wrapper.get('.image-preview-action').trigger('click')
    await chooseAttachment().trigger('click')
    selector().vm.$emit('select', [{ status: { permalink: '/upload/new-icon.png' } }])
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('update:modelValue')).toEqual([['/upload/new-icon.png']])
    expect(wrapper.find('.attachment-selector-stub').exists()).toBe(false)
  })
})
