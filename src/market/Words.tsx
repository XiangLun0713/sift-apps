import type { ReactNode } from 'react';
import { keyed } from '../keyed';
import { type Block, type Span, toBlocks } from './forms';

function One({ span }: { span: Span }): ReactNode {
  if ('text' in span) return span.text;
  if ('bold' in span) return <b>{span.bold}</b>;
  if ('code' in span) return <code>{span.code}</code>;
  // The address stands beside the words, so that they cannot say another one.
  return (
    <>
      <a href={span.to}>{span.link}</a>
      {span.link !== span.to && <small className="mid"> ({span.to})</small>}
    </>
  );
}
const Line = ({ spans }: { spans: Span[] }) =>
  keyed(spans, (s) => JSON.stringify(s)).map(([key, s]) => <One key={key} span={s} />);

function Part({ block }: { block: Block }) {
  if ('heading' in block)
    return (
      <h3>
        <Line spans={block.heading} />
      </h3>
    );
  if ('code' in block) return <pre>{block.code}</pre>;
  if ('quote' in block)
    return (
      <blockquote>
        <Line spans={block.quote} />
      </blockquote>
    );
  if ('words' in block)
    return (
      <p>
        <Line spans={block.words} />
      </p>
    );
  const List = block.numbered ? 'ol' : 'ul';
  return (
    <List>
      {keyed(block.list, (row) => JSON.stringify(row)).map(([key, row]) => (
        <li key={key}>
          <Line spans={row} />
        </li>
      ))}
    </List>
  );
}

/** What someone wrote about an item, drawn as words and nothing else. */
export const OwnersWords = ({ text }: { text: string }) =>
  keyed(toBlocks(text), (b) => JSON.stringify(b)).map(([key, b]) => <Part key={key} block={b} />);
