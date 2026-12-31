import type { ReactNode } from 'react';
import type { Sift } from '../app/useSift';
import { SettingPage } from '../pages/SettingPage';
import { asideOf, roomAt } from './rooms';
import type { Framed, Page } from './slots';
import './settings.css';

/** The tabs of the pages that share one line in the list. */
function Tabs({ pages, id, onOpen }: { pages: Page[]; id: string; onOpen(id: string): void }) {
  const all = roomAt(pages, id)?.pages ?? [];
  if (all.length < 2) return null;
  return (
    <nav className="roomtabs" aria-label="Pages here">
      {all.map((p) => (
        <button type="button" key={p.id} aria-current={p.id === id ? 'page' : undefined} onClick={() => onOpen(p.id)}>
          {p.name}
        </button>
      ))}
    </nav>
  );
}

/** Puts every page in the same frame: one centred page under its name, with what it shows inside it and not in a column that is mostly empty. */
export function framed(sift: Sift, pages: Page[]): Framed[] {
  return pages.map((page) => {
    const { code: right, ...rest } = page;
    const code = page.empty ? undefined : right;
    const aside = code ? asideOf(page.id) : 'alone';
    return {
      ...rest,
      // The same elements in every form, so that what you typed stays when a right side comes or goes.
      brief: () => (
        <div className={`frame f-${aside}`}>
          <Tabs pages={pages} id={page.id} onOpen={(id) => sift.moves.openPage(id)} />
          <div className="framed">
            <div className="main">
              <SettingPage key={page.id} sift={sift} name={page.name}>
                {(tools) => page.brief(tools)}
              </SettingPage>
            </div>
            {code && aside !== 'column' && <aside>{code()}</aside>}
          </div>
        </div>
      ),
      ...(aside === 'column' && { code }),
    };
  });
}

/** Settings that belong together, under one name. */
export const Group = ({ name, children }: { name: string; children: ReactNode }) => (
  <section className="setgroup" aria-label={name}>
    <h2>{name}</h2>
    {children}
  </section>
);
