import { PromotionType } from './promotion.entity';

/**
 * Motor de precios. Funciones puras (sin base de datos) para poder probarlas aisladas.
 *
 * Reglas:
 *  - Solo cuentan promociones con isActive = true y dentro de su vigencia.
 *  - Las promociones NO se acumulan: por cada línea se elige la que deja el total más bajo.
 *  - PERCENTAGE y FIXED_AMOUNT bajan el precio unitario.
 *  - BUY_X_PAY_Y (3x2): por cada grupo completo de X unidades se pagan Y.
 *  - Todo se calcula en centavos (enteros) para evitar errores de redondeo.
 */

export interface PricingPromotion {
  id: string;
  name: string;
  type: PromotionType;
  value: number | null;
  buyQuantity: number | null;
  payQuantity: number | null;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
}

export interface PromotionSummary {
  id: string;
  name: string;
  type: PromotionType;
  /** Texto listo para mostrar: "20% OFF", "-$50.00", "3x2" */
  label: string;
  endsAt: Date;
}

export interface UnitPricing {
  basePrice: number;
  /** Precio unitario con la mejor promo de precio (% o monto). Las 3x2 no lo cambian. */
  finalPrice: number;
  discountPercent: number;
  onSale: boolean;
  activePromotions: PromotionSummary[];
}

export interface LinePricing {
  quantity: number;
  unitPrice: number;
  subtotal: number;
  discount: number;
  total: number;
  appliedPromotion: PromotionSummary | null;
}

export const toCents = (amount: number) => Math.round(amount * 100);
export const fromCents = (cents: number) => Math.round(cents) / 100;

export function isPromotionActive(p: PricingPromotion, now: Date = new Date()): boolean {
  return p.isActive && p.startsAt <= now && now <= p.endsAt;
}

export function promotionLabel(p: PricingPromotion): string {
  switch (p.type) {
    case PromotionType.PERCENTAGE:
      return `${Number(p.value)}% OFF`;
    case PromotionType.FIXED_AMOUNT:
      return `-$${Number(p.value).toFixed(2)}`;
    case PromotionType.BUY_X_PAY_Y:
      return `${p.buyQuantity}x${p.payQuantity}`;
  }
}

export function summarize(p: PricingPromotion): PromotionSummary {
  return { id: p.id, name: p.name, type: p.type, label: promotionLabel(p), endsAt: p.endsAt };
}

/** Precio unitario (en centavos) tras aplicar una promo de precio. */
function discountedUnitCents(baseCents: number, p: PricingPromotion): number {
  if (p.type === PromotionType.PERCENTAGE) {
    return Math.max(0, Math.round((baseCents * (100 - Number(p.value))) / 100));
  }
  if (p.type === PromotionType.FIXED_AMOUNT) {
    return Math.max(0, baseCents - toCents(Number(p.value)));
  }
  return baseCents;
}

/** Total (en centavos) de `qty` unidades bajo una promoción. */
function lineCentsWith(baseCents: number, qty: number, p: PricingPromotion): number {
  if (p.type === PromotionType.BUY_X_PAY_Y) {
    const buy = p.buyQuantity ?? 0;
    const pay = p.payQuantity ?? 0;
    if (buy <= 0 || pay <= 0 || pay >= buy) return baseCents * qty;
    const groups = Math.floor(qty / buy);
    const rest = qty % buy;
    return (groups * pay + rest) * baseCents;
  }
  return discountedUnitCents(baseCents, p) * qty;
}

export function computeUnitPricing(
  basePrice: number,
  promotions: PricingPromotion[] = [],
  now: Date = new Date(),
): UnitPricing {
  const baseCents = toCents(basePrice);
  const active = promotions.filter((p) => isPromotionActive(p, now));

  let bestCents = baseCents;
  for (const p of active) {
    if (p.type === PromotionType.BUY_X_PAY_Y) continue;
    bestCents = Math.min(bestCents, discountedUnitCents(baseCents, p));
  }

  const discountPercent =
    baseCents > 0 ? Math.round(((baseCents - bestCents) / baseCents) * 100) : 0;

  return {
    basePrice: fromCents(baseCents),
    finalPrice: fromCents(bestCents),
    discountPercent,
    onSale: active.length > 0,
    activePromotions: active.map(summarize),
  };
}

export function computeLinePricing(
  basePrice: number,
  quantity: number,
  promotions: PricingPromotion[] = [],
  now: Date = new Date(),
): LinePricing {
  const baseCents = toCents(basePrice);
  const subtotalCents = baseCents * quantity;

  let bestCents = subtotalCents;
  let applied: PricingPromotion | null = null;
  for (const p of promotions.filter((x) => isPromotionActive(x, now))) {
    const cents = lineCentsWith(baseCents, quantity, p);
    if (cents < bestCents) {
      bestCents = cents;
      applied = p;
    }
  }

  return {
    quantity,
    unitPrice: fromCents(baseCents),
    subtotal: fromCents(subtotalCents),
    discount: fromCents(subtotalCents - bestCents),
    total: fromCents(bestCents),
    appliedPromotion: applied ? summarize(applied) : null,
  };
}
