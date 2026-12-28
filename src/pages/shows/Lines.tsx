import { Fragment, type ReactNode } from 'react';
import type { ChangedFile } from '../../model';
import { toRows } from '../../patch';
import { CodeRow } from '../../reading-aids/CodeRow';

/** The lines of a made-up file. `under` is what stands below a line, by its number in the new file. */
export const Lines = ({ file, under }: { file: ChangedFile; under?: (line: number) => ReactNode }) => (
  <div className="code">
    {toRows(file.patch!).map((row, i) =>
      'gap' in row ? null : (
        // eslint-disable-next-line react/no-array-index-key -- the lines never change
        <Fragment key={i}>
          <CodeRow
            {...{ row, name: `made-up ${i}`, id: undefined, className: 'l2', plain: false, names: undefined }}
            {...{ fixedLeft: true, guard: null, gone: false, on: false, canGuard: false }}
          />
          {row.right && under?.(row.right.new)}
        </Fragment>
      ),
    )}
  </div>
);
