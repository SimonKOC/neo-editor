import { bindValue, OfficeEditor as Editor, type OfficeEditorOptions } from '@my-editor/ui';
import { defineComponent, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type PropType } from 'vue';

/**
 * <OfficeEditor v-model="html" :options="{ height: 400 }" />
 * options는 처음 만들 때만 쓰인다. 바꾸려면 key를 바꿔 새로 만든다.
 */
export const OfficeEditor = defineComponent({
  name: 'OfficeEditor',
  props: {
    modelValue: { type: String, default: '' },
    readOnly: { type: Boolean, default: false },
    options: { type: Object as PropType<Omit<OfficeEditorOptions, 'content' | 'readOnly'>>, default: () => ({}) },
  },
  emits: {
    'update:modelValue': (_html: string) => true,
    ready: (_editor: Editor) => true,
  },
  setup(props, { emit, expose }) {
    const host = ref<HTMLElement>();
    const editor = shallowRef<Editor | null>(null);
    let binding: ReturnType<typeof bindValue> | null = null;

    onMounted(() => {
      const instance = Editor.create(host.value!, { ...props.options, content: props.modelValue, readOnly: props.readOnly });
      binding = bindValue(instance, (html) => emit('update:modelValue', html));
      editor.value = instance;
      emit('ready', instance);
    });
    watch(() => props.modelValue, (html) => binding?.setValue(html));
    watch(() => props.readOnly, (value) => editor.value?.setReadOnly(value));
    onBeforeUnmount(() => {
      binding?.dispose();
      editor.value?.destroy();
      editor.value = null;
    });
    expose({ editor });
    return () => h('div', { ref: host });
  },
});

export type { OfficeEditorOptions } from '@my-editor/ui';
export type EditorInstance = Editor;
