import type { TagStyle } from '../../config';
import { ThreadBox } from '../../diff/ThreadBox';
import { posted } from '../../talk';
import { Drawing, Shows } from '../Beside';
import { REFUND, SAID } from '../made-up';
import { Lines } from './Lines';

/** Two made-up comments, word for word as GitHub would get them. */
export const Posted = ({ tags }: { tags: TagStyle }) => (
  <Shows name="As others read it on GitHub">
    <Drawing className="posted">
      <p className="mono">{REFUND.path}</p>
      <Lines
        file={REFUND}
        under={(at) =>
          SAID.filter((s) => s.line === at).map(({ line, tag, text }) => (
            <ThreadBox
              key={line}
              t={{
                ...{ id: `made-up-${line}`, isResolved: false, path: REFUND.path, line },
                comments: {
                  nodes: [
                    {
                      author: { login: 'you' },
                      bodyText: posted({ id: '', path: REFUND.path, line, side: 'RIGHT', tag, text }, tags),
                      createdAt: '',
                    },
                  ],
                },
              }}
            />
          ))
        }
      />
    </Drawing>
  </Shows>
);
