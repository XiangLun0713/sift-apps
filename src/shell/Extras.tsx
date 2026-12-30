import { inOrder, isPage, type Page } from './slots';

const DOOR = 'page:extras';
const extras = (pages: Page[]) => pages.filter((p) => p.group === 'Extras');

/** Puts one page in front of the extras. It says what each of them is for, so the list need not name them all. */
export function withDoor(pages: Page[], onOpen: (id: string) => void): Page[] {
  const all = inOrder(pages);
  const behind = extras(all);
  if (!behind.length) return all;
  const door: Page = {
    id: DOOR,
    name: 'Extras',
    group: 'Extras',
    brief: () => (
      <div className="setpage">
        <h1>Extras</h1>
        <p className="mid">None of this is needed for a review.</p>
        <ul className="extras">
          {behind.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onOpen(p.id)}>
                <b>{p.name}</b>
                <span>{p.about}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    ),
  };
  return [...all.filter((p) => p.group !== 'Extras'), door, ...behind];
}

export const isDoor = (p: Page) => p.id === DOOR;
/** The names that show. The extras do once you are at their door or on one of them. */
export const shownPages = (pages: Page[], selected: string | null) =>
  isPage(selected) && pages.some((p) => p.id === selected && p.group === 'Extras')
    ? pages
    : pages.filter((p) => p.group !== 'Extras' || isDoor(p));
