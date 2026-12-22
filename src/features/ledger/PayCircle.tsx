import { CircleFace, LivingCircle } from '@/components/brand';
import { type CurrencyCode, formatCents } from '@/domain';
import { t } from '@/i18n';

interface Props {
  size: number;
  from: string;
  to: string;
  cents: number;
  currency: CurrencyCode;
  /** `draft` y `review` esperan tu confirmación; `partial` queda algo por pagar; `cleared` cierra el círculo. */
  stage: 'draft' | 'review' | 'partial' | 'cleared';
  flight?: { id: string; back?: string };
}

/** Un pago: arriba quien paga, abajo quien cobra. Solo se cierra si salda toda la deuda entre los dos. */
export function PayCircle({ size, from, to, cents, currency, stage, flight }: Props) {
  const c = t.circle;
  const done = stage === 'cleared' || stage === 'partial';
  return (
    <LivingCircle
      size={size}
      flight={flight}
      open={stage === 'cleared' ? 0 : stage === 'draft' ? 1 : stage === 'review' ? 0.55 : 0.4}
      shift={stage === 'draft' ? 1 : stage === 'cleared' ? 0 : 0.4}
      top={{
        label: `${done ? c.paid(from) : c.pays(from)}: ${formatCents(cents, currency)}`,
        children: (
          <CircleFace
            size={size}
            height={size / 2}
            side="top"
            label={done ? c.paid(from) : c.pays(from)}
            cents={cents}
            currency={currency}
          />
        ),
      }}
      bottom={{
        label: stage === 'cleared' ? c.pairSquare(from, to) : `${c.gets} ${to}`,
        children: (
          <CircleFace
            size={size}
            height={size / 2}
            side="bottom"
            label={stage === 'cleared' ? c.pairSquare(from, to) : c.gets}
            word={stage === 'cleared' ? t.design.square : to}
          />
        ),
      }}
    />
  );
}
