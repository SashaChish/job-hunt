import type { AskedBoard } from '@/core/schemas/boards';
import { BoardFacts } from './BoardFacts';
import '@/features/settings/styles/settings-board.css';

interface AskedBoardCardProps {
  board: AskedBoard;
}

export const AskedBoardCard = ({ board }: AskedBoardCardProps) => (
  <section className="card settings-board">
    <h2>{board.name}</h2>
    <p className="section-note">{board.note}</p>
    <BoardFacts board={board} />
  </section>
);
