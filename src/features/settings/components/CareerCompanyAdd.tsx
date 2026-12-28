import { useState, type SubmitEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { TextField } from '@/components/TextField/TextField';
import type { CareerBoard } from '@/core/schemas/boards';
import type { CareerCompanyAddition } from '@/core/schemas/careerCompanies';
import '@/features/settings/styles/settings-companies.css';

interface CareerCompanyAddProps {
  board: CareerBoard;
  isDisabled: boolean;
  onAdd: (addition: CareerCompanyAddition) => Promise<boolean>;
}

export const CareerCompanyAdd = ({ board, isDisabled, onAdd }: CareerCompanyAddProps) => {
  const [token, setToken] = useState('');
  const [name, setName] = useState('');
  const canAdd = token.trim() !== '' && name.trim() !== '' && !isDisabled;

  const addCompany = async (): Promise<void> => {
    if (await onAdd({ board: board.key, token, name })) {
      setToken('');
      setName('');
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!canAdd) return;
    void addCompany();
  };

  return (
    <form className="settings-companies-add" onSubmit={handleSubmit}>
      <p className="section-note settings-companies-hint">
        Add a company by its token, the last part of the address of its page: {board.pageAddress}
        token.
      </p>
      <div className="settings-companies-add-fields">
        <TextField label="Token" value={token} isDisabled={isDisabled} onChange={setToken} />
        <TextField label="Company name" value={name} isDisabled={isDisabled} onChange={setName} />
        <Button type="submit" isDisabled={!canAdd}>
          Follow
        </Button>
      </div>
    </form>
  );
};
