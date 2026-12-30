import { type SyntheticEvent, useState } from 'react';
import { useTheme } from '../../themes/store';
import { PICTURES } from './pictures';

/** The file for this name: its own, or the one of the theme you are in. */
export const fileOf = (name: string, theme: string) => (name in PICTURES ? name : `${name}-${theme}`);

type Props = { name: string; alt: string; now?: boolean };
/** A picture of Sift. A tiny blurred copy stands in its place until it is there, so nothing is empty and nothing moves. */
export function Picture({ name, alt, now }: Props) {
  const { theme } = useTheme();
  const file = fileOf(name, theme);
  const [ready, setReady] = useState('');
  const [width, height, small] = PICTURES[file]!.split(' ');
  const done = ({ currentTarget: at }: SyntheticEvent<HTMLImageElement>) => {
    const show = () => setReady(file);
    // Loaded is not drawn yet. Without this wait, the place is empty for a moment.
    at.decode().then(show, show);
  };
  return (
    <img
      key={file}
      src={`/told/${file}.webp`}
      alt={alt}
      width={width}
      height={height}
      loading={now ? 'eager' : 'lazy'}
      decoding="async"
      data-soon={ready === file ? undefined : ''}
      style={ready === file ? undefined : { backgroundImage: `url(data:image/webp;base64,${small})` }}
      onLoad={done}
    />
  );
}
