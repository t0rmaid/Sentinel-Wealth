import React from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * ADR-082 — linguaggio visivo unico per `Impostazioni`.
 *
 * Grammatica:
 * - SettingsSection: icona accent 16px + titolo 15px + eventuale descrizione/meta/azione;
 * - SettingsCard: una sola superficie `--bg-surface` con bordo hairline e raggio 16px;
 * - SettingsRow / SettingsListRow: righe con titolo 14px, descrizione 12px e controlli a destra;
 * - SettingsNotice: blocchi inseriti nella scheda (`--bg-canvas` o tinta semantica);
 * - SettingsButton / SettingsSwitch / SettingsBadge / SettingsSegmented: controlli condivisi,
 *   con area tocco minima 44px su mobile.
 */

type DataAttrs = Record<string, string | undefined>;

export type SettingsTone = 'neutral' | 'accent' | 'positive' | 'warning' | 'negative';

const toneStyles: Record<
  SettingsTone,
  { backgroundColor: string; color: string; borderColor: string }
> = {
  neutral: {
    backgroundColor: 'var(--bg-elevated)',
    color: 'var(--text-secondary)',
    borderColor: 'var(--border-hairline)',
  },
  accent: {
    backgroundColor: 'var(--accent-soft)',
    color: 'var(--accent-primary)',
    borderColor: 'var(--accent-primary)',
  },
  positive: {
    backgroundColor: 'var(--semantic-positive-soft)',
    color: 'var(--semantic-positive)',
    borderColor: 'var(--semantic-positive)',
  },
  warning: {
    backgroundColor: 'var(--semantic-warning-soft)',
    color: 'var(--semantic-warning)',
    borderColor: 'var(--semantic-warning)',
  },
  negative: {
    backgroundColor: 'var(--semantic-negative-soft)',
    color: 'var(--semantic-negative)',
    borderColor: 'var(--semantic-negative)',
  },
};

export const settingsInputStyle: React.CSSProperties = {
  backgroundColor: 'var(--bg-input)',
  border: '1px solid var(--border-hairline)',
  color: 'var(--text-primary)',
};

export const settingsInputClass =
  'min-h-11 w-full rounded-xl px-3 py-2 text-[13px] outline-none focus:border-[var(--accent-primary)] sm:min-h-9 sm:py-1.5';

export const settingsTriggerStyle: React.CSSProperties = {
  ...settingsInputStyle,
  borderRadius: '12px',
};

export const settingsTriggerClass =
  'min-h-11 w-full px-3 py-2 text-[13px] font-medium sm:min-h-9 sm:py-1.5';

interface SettingsSectionProps {
  icon: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  dataAttrs?: DataAttrs;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  icon,
  title,
  description,
  meta,
  action,
  children,
  className = '',
  dataAttrs,
}) => (
  <section
    {...dataAttrs}
    data-settings-section
    className={`space-y-2.5 ${className}`.trim()}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-flex shrink-0 items-center justify-center"
            style={{ color: 'var(--accent-primary)' }}
          >
            {icon}
          </span>
          <h2
            className="min-w-0 truncate text-[15px] leading-tight font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            {title}
          </h2>
        </div>
        {description ? (
          <p
            className="mt-1 text-[12px] leading-relaxed"
            style={{ color: 'var(--text-muted)' }}
          >
            {description}
          </p>
        ) : null}
      </div>
      {meta || action ? (
        <div className="flex shrink-0 items-center gap-2">
          {meta}
          {action}
        </div>
      ) : null}
    </div>
    {children}
  </section>
);

interface SettingsCardProps {
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
  divided?: boolean;
  dataAttrs?: DataAttrs;
}

export const SettingsCard: React.FC<SettingsCardProps> = ({
  children,
  className = '',
  padded = false,
  divided = false,
  dataAttrs,
}) => (
  <div
    {...dataAttrs}
    data-settings-card
    className={`overflow-hidden rounded-2xl ${
      divided ? 'divide-y divide-[var(--border-hairline)]' : ''
    } ${padded ? 'p-3.5 sm:p-4' : ''} ${className}`.trim()}
    style={{
      backgroundColor: 'var(--bg-surface)',
      border: '1px solid var(--border-hairline)',
    }}
  >
    {children}
  </div>
);

interface SettingsRowProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  descriptionTone?: 'default' | 'muted' | 'warning';
  trailing?: React.ReactNode;
  leading?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  dataAttrs?: DataAttrs;
}

const rowDescriptionColor: Record<NonNullable<SettingsRowProps['descriptionTone']>, string> = {
  default: 'var(--text-secondary)',
  muted: 'var(--text-muted)',
  warning: 'var(--semantic-warning)',
};

export const SettingsRow: React.FC<SettingsRowProps> = ({
  title,
  description,
  descriptionTone = 'default',
  trailing,
  leading,
  children,
  className = '',
  dataAttrs,
}) => (
  <div {...dataAttrs} className={`px-4 py-3.5 ${className}`.trim()}>
    <div className="flex items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        {leading ? <div className="shrink-0">{leading}</div> : null}
        <div className="min-w-0">
          <div
            className="min-w-0 text-[14px] leading-snug font-semibold"
            style={{ color: 'var(--text-primary)' }}
          >
            {title}
          </div>
          {description ? (
            <div
              className="mt-0.5 text-[12px] leading-relaxed"
              style={{ color: rowDescriptionColor[descriptionTone] }}
            >
              {description}
            </div>
          ) : null}
        </div>
      </div>
      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </div>
    {children ? <div className="mt-3">{children}</div> : null}
  </div>
);

interface SettingsListRowProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  leading?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
  disabled?: boolean;
  showChevron?: boolean;
  dense?: boolean;
  children?: React.ReactNode;
  className?: string;
  dataAttrs?: DataAttrs;
  buttonDataAttrs?: DataAttrs;
}

export const SettingsListRow: React.FC<SettingsListRowProps> = ({
  title,
  description,
  leading,
  meta,
  actions,
  onClick,
  ariaLabel,
  disabled = false,
  showChevron = true,
  dense = false,
  children,
  className = '',
  dataAttrs,
  buttonDataAttrs,
}) => {
  const content = (
    <>
      {leading ? <span className="shrink-0">{leading}</span> : null}
      <span className="min-w-0 flex-1">
        <span
          className={`block min-w-0 truncate ${
            dense ? 'text-[13px] font-medium' : 'text-[14px] font-semibold'
          }`}
          style={{ color: 'var(--text-primary)' }}
        >
          {title}
        </span>
        {description ? (
          <span
            className="mt-0.5 block truncate text-[12px]"
            style={{ color: 'var(--text-secondary)' }}
          >
            {description}
          </span>
        ) : null}
      </span>
      {meta ? (
        <span className="shrink-0 text-right text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {meta}
        </span>
      ) : null}
      {onClick && showChevron ? (
        <ChevronRight
          size={15}
          strokeWidth={1.6}
          aria-hidden="true"
          style={{ color: 'var(--text-muted)' }}
        />
      ) : null}
    </>
  );

  return (
    <div {...dataAttrs} className={className}>
      <div className="flex items-center gap-1 px-3.5">
        {onClick ? (
          <button
            type="button"
            {...buttonDataAttrs}
            onClick={onClick}
            disabled={disabled}
            aria-label={ariaLabel}
            className={`flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left transition-colors hover:bg-[var(--bg-elevated)] disabled:cursor-default disabled:opacity-60 ${
              dense ? 'min-h-11 py-2' : 'min-h-[56px] py-3'
            }`}
          >
            {content}
          </button>
        ) : (
          <div className={`flex min-w-0 flex-1 items-center gap-3 ${dense ? 'min-h-11 py-2' : 'min-h-[56px] py-3'}`}>
            {content}
          </div>
        )}
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>
      {children ? <div>{children}</div> : null}
    </div>
  );
};

interface SettingsNoticeProps {
  children: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'positive' | 'warning' | 'negative';
  className?: string;
  dataAttrs?: DataAttrs;
}

const noticeTones: Record<
  NonNullable<SettingsNoticeProps['tone']>,
  { backgroundColor: string; color: string; borderColor: string }
> = {
  neutral: {
    backgroundColor: 'var(--bg-canvas)',
    color: 'var(--text-secondary)',
    borderColor: 'var(--border-hairline)',
  },
  accent: {
    backgroundColor: 'var(--accent-soft)',
    color: 'var(--text-primary)',
    borderColor: 'var(--accent-primary)',
  },
  positive: {
    backgroundColor: 'var(--semantic-positive-soft)',
    color: 'var(--semantic-positive)',
    borderColor: 'var(--semantic-positive)',
  },
  warning: {
    backgroundColor: 'var(--semantic-warning-soft)',
    color: 'var(--text-secondary)',
    borderColor: 'var(--semantic-warning)',
  },
  negative: {
    backgroundColor: 'var(--semantic-negative-soft)',
    color: 'var(--semantic-negative)',
    borderColor: 'var(--semantic-negative)',
  },
};

export const SettingsNotice: React.FC<SettingsNoticeProps> = ({
  children,
  icon,
  tone = 'neutral',
  className = '',
  dataAttrs,
}) => {
  const palette = noticeTones[tone];
  return (
    <div
      {...dataAttrs}
      className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12px] leading-relaxed ${className}`.trim()}
      style={{
        backgroundColor: palette.backgroundColor,
        color: palette.color,
        border: `1px solid ${palette.borderColor}`,
      }}
    >
      {icon ? <span className="mt-0.5 shrink-0">{icon}</span> : null}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
};

interface SettingsBadgeProps {
  children: React.ReactNode;
  tone?: SettingsTone;
  className?: string;
  dataAttrs?: DataAttrs;
}

export const SettingsBadge: React.FC<SettingsBadgeProps> = ({
  children,
  tone = 'neutral',
  className = '',
  dataAttrs,
}) => {
  const palette = toneStyles[tone];
  return (
    <span
      {...dataAttrs}
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] leading-tight font-semibold ${className}`.trim()}
      style={{
        backgroundColor: palette.backgroundColor,
        color: palette.color,
        border: `1px solid ${palette.borderColor}`,
      }}
    >
      {children}
    </span>
  );
};

interface SettingsIconTileProps {
  children: React.ReactNode;
  tone?: SettingsTone | 'transfer';
}

export const SettingsIconTile: React.FC<SettingsIconTileProps> = ({
  children,
  tone = 'neutral',
}) => {
  const palette =
    tone === 'transfer'
      ? {
          backgroundColor: 'var(--semantic-transfer-soft)',
          color: 'var(--semantic-transfer)',
          borderColor: 'var(--semantic-transfer)',
        }
      : toneStyles[tone];
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
      style={{ backgroundColor: palette.backgroundColor, color: palette.color }}
    >
      {children}
    </span>
  );
};

export const SettingsEmptyState: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    data-settings-card
    className="rounded-2xl border border-dashed px-4 py-6 text-center text-[13px]"
    style={{
      backgroundColor: 'var(--bg-surface)',
      borderColor: 'var(--border-hairline)',
      color: 'var(--text-muted)',
    }}
  >
    {children}
  </div>
);

type SettingsButtonVariant = 'primary' | 'soft' | 'outline' | 'ghost' | 'danger' | 'positive';

const buttonVariants: Record<
  SettingsButtonVariant,
  { backgroundColor: string; color: string; borderColor: string; hoverClass: string }
> = {
  primary: {
    backgroundColor: 'var(--accent-fill)',
    color: 'var(--on-accent)',
    borderColor: 'transparent',
    hoverClass: 'hover:brightness-110',
  },
  soft: {
    backgroundColor: 'var(--accent-soft)',
    color: 'var(--accent-primary)',
    borderColor: 'var(--accent-primary)',
    hoverClass: 'hover:brightness-110',
  },
  outline: {
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--text-primary)',
    borderColor: 'var(--border-strong)',
    hoverClass: 'hover:bg-[var(--bg-elevated)]',
  },
  ghost: {
    backgroundColor: 'transparent',
    color: 'var(--text-secondary)',
    borderColor: 'transparent',
    hoverClass: 'hover:bg-[var(--bg-elevated)]',
  },
  danger: {
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--semantic-negative)',
    borderColor: 'var(--border-hairline)',
    hoverClass: 'hover:bg-[var(--bg-elevated)]',
  },
  positive: {
    backgroundColor: 'var(--semantic-positive-soft)',
    color: 'var(--semantic-positive)',
    borderColor: 'var(--semantic-positive)',
    hoverClass: 'hover:brightness-110',
  },
};

interface SettingsButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style'> {
  variant?: SettingsButtonVariant;
  size?: 'md' | 'sm' | 'icon';
  shape?: 'rounded' | 'circle';
  fullWidth?: boolean;
  className?: string;
  style?: React.CSSProperties;
  dataAttrs?: DataAttrs;
}

export const SettingsButton: React.FC<SettingsButtonProps> = ({
  variant = 'outline',
  size = 'md',
  shape = 'rounded',
  fullWidth = false,
  className = '',
  style,
  dataAttrs,
  type = 'button',
  children,
  ...rest
}) => {
  const palette = buttonVariants[variant];
  const sizeClass =
    size === 'icon'
      ? 'h-11 w-11 sm:h-9 sm:w-9'
      : size === 'sm'
        ? 'min-h-11 px-3 py-2 text-[12px] sm:min-h-8'
        : 'min-h-11 px-3.5 py-2 text-[13px] sm:min-h-9';
  return (
    <button
      {...dataAttrs}
      {...rest}
      type={type}
      className={`m3-pressable inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        shape === 'circle' ? 'rounded-full' : 'rounded-xl'
      } ${sizeClass} ${fullWidth ? 'w-full' : ''} ${palette.hoverClass} ${className}`.trim()}
      style={{
        backgroundColor: palette.backgroundColor,
        color: palette.color,
        border: `1px solid ${palette.borderColor}`,
        ...style,
      }}
    >
      {children}
    </button>
  );
};

interface SettingsSwitchProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
  dataAttrs?: DataAttrs;
}

export const SettingsSwitch: React.FC<SettingsSwitchProps> = ({
  checked,
  onChange,
  label,
  disabled = false,
  dataAttrs,
}) => (
  <button
    {...dataAttrs}
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-colors hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-40 sm:h-9 sm:w-11"
  >
    <span
      aria-hidden="true"
      className="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors"
      style={{
        backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-elevated)',
        borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
      }}
    >
      <span
        className="inline-block h-3.5 w-3.5 rounded-full transition-transform"
        style={{
          backgroundColor: checked ? '#F8FAFC' : 'var(--text-secondary)',
          transform: checked ? 'translateX(17px)' : 'translateX(2px)',
        }}
      />
    </span>
  </button>
);

interface SettingsSegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface SettingsSegmentedProps<T extends string> {
  options: ReadonlyArray<SettingsSegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  className?: string;
  buttonDataAttrs?: (id: T) => DataAttrs;
  dataAttrs?: DataAttrs;
}

export function SettingsSegmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  className = '',
  buttonDataAttrs,
  dataAttrs,
}: SettingsSegmentedProps<T>) {
  return (
    <div
      {...dataAttrs}
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex gap-1 rounded-xl p-1 ${
        fullWidth ? 'flex w-full' : ''
      } ${className}`.trim()}
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            {...(buttonDataAttrs ? buttonDataAttrs(opt.id) : {})}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`min-h-11 cursor-pointer rounded-lg px-3 text-[12px] font-semibold transition-colors sm:min-h-8 ${
              fullWidth ? 'flex-1' : ''
            }`}
            style={{
              backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
              border: `1px solid ${active ? 'var(--accent-primary)' : 'transparent'}`,
              color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
