import type { SearchBoard } from '@/core/schemas/boards';
import { BoardFacts } from './BoardFacts';
import '@/features/settings/styles/settings-board.css';

interface SearchBoardCardProps {
  board: SearchBoard;
}

export const SearchBoardCard = ({ board }: SearchBoardCardProps) => (
  <section className="card settings-board">
    <h2>{board.name}</h2>
    <p className="section-note">{board.note}</p>
    <BoardFacts board={board} />
  </section>
);
