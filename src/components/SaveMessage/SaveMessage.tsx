import './save-message.css';

interface SaveMessageProps {
  text: string;
}

export const SaveMessage = ({ text }: SaveMessageProps) => {
  if (text === '') return null;
  return (
    <p className="save-message" role="alert">
      {text}
    </p>
  );
};
