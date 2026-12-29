import { useHinglish } from '../hooks/useLanguage';
import { Icon } from './Icon';
import type { ComponentPropsWithoutRef } from 'react';
import { Button, type ButtonProps } from '@mantine/core';
import { useEditMode } from '../hooks/useEditMode';

export type EditButtonProps = ButtonProps &
  Omit<ComponentPropsWithoutRef<'button'>, keyof ButtonProps | 'onClick'> & {
    /** Runs straight away when editing is on, otherwise after the PIN is entered. */
    onClick: () => void;
  };

// A main "Add ..." or "Edit ..." button that is always shown.
// When edit mode is locked it carries a small lock and asks for the PIN first.
export function EditButton({ onClick, leftSection, title, ...rest }: EditButtonProps) {
  const hx = useHinglish();

  const { isUnlocked, requestUnlock } = useEditMode();
  return (
    <Button
      {...rest}
      leftSection={isUnlocked ? leftSection : <Icon name="lock" size={16} />}
      title={isUnlocked ? title : hx('Enter the PIN to make changes', 'Badlaav ke liye PIN daalein')}
      onClick={() => requestUnlock(onClick)}
    />
  );
}
