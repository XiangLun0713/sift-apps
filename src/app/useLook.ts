import { useEffect } from 'react';
import { useSetting } from '../settings';

/** How Sift looks on this Mac: sizes, theme, and what is folded away. */
export function useLook() {
  const [text, setText] = useSetting('text', 13);
  const [code, setCode] = useSetting('code', 12);
  const [list, setList] = useSetting('list', true);
  const [theme, setTheme] = useSetting<'dark' | 'light'>('theme', 'dark');
  const [density, setDensity] = useSetting<'comfortable' | 'compact'>('density', 'comfortable');
  const [description, setDescription] = useSetting('description', false);
  useEffect(() => {
    const { style, dataset } = document.documentElement;
    style.setProperty('--t', `${text}px`);
    style.setProperty('--code', `${code}px`);
    dataset.theme = theme;
    dataset.density = density;
  }, [text, code, theme, density]);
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
    theme,
    setTheme,
    density,
    setDensity,
    description,
    setDescription,
    resize,
    flip,
  };
}
