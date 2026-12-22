import { ChipGroup } from '@/components/ui';

import { phrases, type PhraseKind } from './phrases';

/** En vez de un campo de texto, en un grupo sin mensajes: se elige una frase neutra. */
export function PhrasePicker({
  kind,
  label,
  value,
  onChange,
}: {
  kind: PhraseKind;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <ChipGroup
      label={label}
      options={phrases(kind).map((p) => ({ value: p, label: p }))}
      value={value}
      onChange={onChange}
    />
  );
}
