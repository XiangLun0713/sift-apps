import { useState } from 'react';
import { BUILT } from '../../src/themes/built';
import { ColourField } from '../../src/themes/fields';
import { LookPic } from '../../src/themes/LookPic';
import '../../src/themes/themes.css';
import type { Part } from '../story';

function Colour({ start }: { start: string }) {
  const [hex, setHex] = useState(start);
  return <ColourField name="Ground" value={hex} onPick={setHex} />;
}

export const LOOKS: Part[] = [
  {
    id: 'colour-field',
    name: 'Colour field',
    group: 'Controls',
    use: 'For a colour of a look. You pick it, type it or paste it, and it is used as soon as it is whole.',
    not: 'For a colour in Sift itself. That has a name.',
    stories: [
      { id: 'rest', name: 'At rest', show: () => <Colour start="#f8f1e5" /> },
      { id: 'focus', name: 'Focus', on: '.field', state: 'focus', show: () => <Colour start="#f8f1e5" /> },
    ],
  },
  {
    id: 'look',
    name: 'Look in small',
    group: 'Lists',
    use: 'To choose a look by what it does to a brief, a risk, a check and code.',
    not: 'As a picture of a real pull request. The words in it are always the same.',
    stories: BUILT.map((l) => ({ id: l.id, name: l.name, show: () => <LookPic look={l} /> })),
  },
];
