import { Card } from '@/components/Card/Card';
import type { AskedBoard } from '@/core/schemas/boards';
import { BoardFacts } from './BoardFacts';
import '@/features/settings/styles/settings-board.css';

interface AskedBoardCardProps {
  board: AskedBoard;
}

export const AskedBoardCard = ({ board }: AskedBoardCardProps) => (
  <Card title={board.name} note={board.note} className="settings-board">
    <BoardFacts board={board} />
  </Card>
);
