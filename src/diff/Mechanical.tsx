import { useEffect, useState } from 'react';
import { mechanicalFile } from '../mechanical';
import type { ChangedFile } from '../model';

/** Says that a file cannot behave differently. Finding that out takes longer than drawing the file, so in a PR with hundreds of files the code comes first, and you can already press a key between two of them. */
export function Mechanical({ file }: { file: ChangedFile }) {
  const [found, setFound] = useState<{ file: ChangedFile; how: string | null }>();
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    // A timer alone can run before the code is painted, and then all of these would hold it up.
    const drawn = requestAnimationFrame(() => {
      t = setTimeout(() => {
        const how = mechanicalFile(file);
        if (how) setFound({ file, how });
      });
    });
    return () => {
      cancelAnimationFrame(drawn);
      clearTimeout(t);
    };
  }, [file]);
  return found?.file === file && <span title={`This file cannot behave differently: ${found.how}`}>Mechanical</span>;
}
