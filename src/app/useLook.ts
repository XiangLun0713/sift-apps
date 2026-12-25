import { useEffect } from 'react';
import { useSetting } from '../settings';

/** How Sift looks on this Mac: sizes, theme, and what is folded away. */
export function useLook() {
  const [text, setText] = useSetting('text', 13);
  const [code, setCode] = useSetting('code', 12);
  const [list, setList] = useSetting('list', true);
  const [widths, setWidths] = useSetting('widths', { list: 300, brief: 450 });
  const [theme, setTheme] = useSetting<'dark' | 'light'>('theme', 'dark');
  const [description, setDescription] = useSetting('description', false);
  useEffect(() => {
    const { style, dataset } = document.documentElement;
    style.setProperty('--t', `${text}px`);
    style.setProperty('--code', `${code}px`);
    style.setProperty('--w1', `${widths.list}px`);
    style.setProperty('--w2', `${widths.brief}px`);
    dataset.theme = theme;
  }, [text, code, widths, theme]);
  /** Makes all text larger or smaller. Zero puts it back. */
  const resize = (by: number) => {
    setText((v) => (by ? Math.max(10, Math.min(18, v + by)) : 13));
    setCode((v) => (by ? Math.max(9, Math.min(18, v + by)) : 12));
  };
  const flip = () => setTheme((x) => (x === 'dark' ? 'light' : 'dark'));
  return {
    text,
    setText,
    code,
    setCode,
    list,
    setList,
    widths,
    setWidths,
    theme,
    setTheme,
    description,
    setDescription,
    resize,
    flip,
  };
}
