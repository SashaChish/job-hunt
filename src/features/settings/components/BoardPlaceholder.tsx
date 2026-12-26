import '@/features/settings/styles/settings-board.css';

interface BoardPlaceholderProps {
  title: string;
  text: string;
}

export const BoardPlaceholder = ({ title, text }: BoardPlaceholderProps) => (
  <section className="card settings-board">
    <h2>{title}</h2>
    <p className="section-note">{text}</p>
  </section>
);
