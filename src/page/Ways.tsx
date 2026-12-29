type Props = { page: boolean; onTurn(to: 'page' | 'lines'): void };
/** The two ways to read a document. */
export const Ways = ({ page, onTurn }: Props) => (
  <fieldset className="seg readas" aria-label="Show this document as">
    <button type="button" aria-pressed={page} onClick={() => onTurn('page')}>
      Page
    </button>
    <button type="button" aria-pressed={!page} onClick={() => onTurn('lines')}>
      Lines
    </button>
  </fieldset>
);
