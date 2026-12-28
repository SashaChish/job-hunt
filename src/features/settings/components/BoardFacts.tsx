import { generalFieldOf, type SearchBoard } from '@/core/schemas/boards';
import '@/features/settings/styles/settings-board.css';

interface BoardFactsProps {
  board: SearchBoard;
}

export const BoardFacts = ({ board }: BoardFactsProps) => {
  const picked = board.picks.flatMap((id) => generalFieldOf(id) ?? []);
  return (
    <dl className="board-facts">
      <dt className="board-facts-term">Search for</dt>
      <dd className="board-facts-text">{board.search.text}</dd>
      {picked.length > 0 && (
        <>
          <dt className="board-facts-term">From the General tab</dt>
          <dd className="board-facts-text">
            {picked.map((field, index) => (
              <span key={field.id}>
                {index > 0 && (index === picked.length - 1 ? ' and ' : ', ')}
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
