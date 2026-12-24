// A row of mutually exclusive buttons, like radio buttons.

export type Option<T extends string> = readonly [value: T, text: string];

interface Props<T extends string> {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  className = '',
}: Props<T>) {
  return (
    <div className={`seg ${className}`} role="group" aria-label={label}>
      {options.map(([val, text]) => (
        <button
          key={val}
          type="button"
          aria-pressed={val === value}
          disabled={disabled}
          onClick={() => onChange(val)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
