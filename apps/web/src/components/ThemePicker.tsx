import { THEME_CHOICES, THEME_LABELS, type ThemeChoice } from '../lib/theme';
import { SegmentedControl } from './SegmentedControl';

interface ThemePickerProps {
  value: ThemeChoice;
  onChange: (choice: ThemeChoice) => void;
}

export function ThemePicker({ value, onChange }: ThemePickerProps) {
  return <SegmentedControl kind="radio" label="Darstellung" options={THEME_CHOICES.map((c) => [c, THEME_LABELS[c]] as const)} value={value} onChange={onChange} small />;
}
