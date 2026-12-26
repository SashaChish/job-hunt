import { generalFieldOf, type Board } from '@/core/schemas/boards';
import '@/features/settings/styles/settings-board.css';

interface BoardFactsProps {
  board: Board;
}

/**
 * The lines under the fields of a board: what a run searches for when the board takes nothing, and what else a run
 * asks the board for from the General tab.
 */
export const BoardFacts = ({ board }: BoardFactsProps) => {
  const search = board.search;
  const alsoAsked = board.alsoAsked.flatMap((id) => generalFieldOf(id) ?? []);
  if (search.kind !== 'none' && alsoAsked.length === 0) return null;

  return (
    <dl className="board-facts">
      {search.kind === 'none' && (
        <>
          <dt className="board-facts-term">Search for</dt>
          <dd className="board-facts-text">{search.text}</dd>
        </>
      )}
      {alsoAsked.length > 0 && (
        <>
          <dt className="board-facts-term">Also asked</dt>
          <dd className="board-facts-text">
            from the General tab:{' '}
            {alsoAsked.map((field, index) => (
              <span key={field.id}>
                {index > 0 && (index === alsoAsked.length - 1 ? ' and ' : ', ')}
                <a className="board-facts-link" href={field.href}>
                  {field.label}
                </a>
              </span>
            ))}
          </dd>
        </>
      )}
    </dl>
  );
};
