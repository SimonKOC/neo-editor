import { bindValue, NeoEditor as Editor, type NeoEditorOptions } from '@neo-editor/ui';
import { createElement, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties } from 'react';

// 부모가 ref를 쓰기 전에 편집기가 있어야 하므로 layout effect에서 만든다. 서버에서는 경고가 나지 않게 바꾼다.
const useSetupEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

export interface NeoEditorProps extends Omit<NeoEditorOptions, 'content'> {
  value?: string;
  /** 입력이 잠깐 멈추거나 편집기를 벗어날 때 불린다. */
  onChange?: (html: string) => void;
  onReady?: (editor: Editor) => void;
  className?: string;
  style?: CSSProperties;
}

/**
 * value와 readOnly는 바꾸면 바로 반영된다. 나머지 옵션은 처음 만들 때만 쓰이므로,
 * 바꾸려면 key를 바꿔 새로 만든다.
 */
export const NeoEditor = forwardRef<Editor | null, NeoEditorProps>(function NeoEditor(props, ref) {
  const { value = '', onChange, onReady, className, style, readOnly = false, ...options } = props;
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor | null>(null);
  const binding = useRef<ReturnType<typeof bindValue> | null>(null);
  /** 편집기에 마지막으로 넣은 value */
  const applied = useRef(value);
  const latest = useRef({ onChange, onReady, uploadImage: options.uploadImage });
  latest.current = { onChange, onReady, uploadImage: options.uploadImage };

  useSetupEffect(() => {
    const instance = Editor.create(host.current!, {
      ...options,
      readOnly,
      content: value,
      // 함수는 렌더링마다 새로 만들어질 수 있으므로 항상 최신 것을 부른다.
      uploadImage:
        typeof options.uploadImage === 'function'
          ? (file) => (latest.current.uploadImage as typeof options.uploadImage & ((file: File) => Promise<{ url: string }>))(file)
          : options.uploadImage,
    });
    const bound = bindValue(instance, (html) => latest.current.onChange?.(html));
    applied.current = value;
    editor.current = instance;
    binding.current = bound;
    latest.current.onReady?.(instance);
    return () => {
      bound.dispose();
      instance.destroy();
      editor.current = binding.current = null;
    };
  }, []);

  useEffect(() => {
    // 만들 때 이미 넣은 값을 다시 넣으면, 공동 편집에서는 함께 쓰는 문서를 덮어쓴다.
    if (applied.current === value) return;
    applied.current = value;
    binding.current?.setValue(value);
  }, [value]);
  useEffect(() => editor.current?.setReadOnly(readOnly), [readOnly]);
  useImperativeHandle(ref, () => editor.current!, []);

  return createElement('div', { ref: host, className, style });
});

export type { NeoEditorOptions } from '@neo-editor/ui';
export type EditorInstance = Editor;
