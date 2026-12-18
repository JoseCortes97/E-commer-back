import { computeLinePricing, computeUnitPricing, PricingPromotion } from './pricing';
import { PromotionType } from './promotion.entity';

const now = new Date('2026-06-15T12:00:00Z');
const promo = (over: Partial<PricingPromotion>): PricingPromotion => ({
  id: 'p',
  name: 'Promo',
  type: PromotionType.PERCENTAGE,
  value: 10,
  buyQuantity: null,
  payQuantity: null,
  startsAt: new Date('2026-06-01T00:00:00Z'),
  endsAt: new Date('2026-06-30T23:59:59Z'),
  isActive: true,
  ...over,
});

describe('pricing', () => {
  it('sin promociones devuelve el precio base', () => {
    const u = computeUnitPricing(199.9, [], now);
    expect(u).toMatchObject({ basePrice: 199.9, finalPrice: 199.9, discountPercent: 0, onSale: false });
  });

  it('aplica porcentaje', () => {
    const u = computeUnitPricing(200, [promo({ value: 25 })], now);
    expect(u.finalPrice).toBe(150);
    expect(u.discountPercent).toBe(25);
    expect(u.activePromotions[0].label).toBe('25% OFF');
  });

  it('aplica monto fijo y nunca deja precio negativo', () => {
    expect(computeUnitPricing(100, [promo({ type: PromotionType.FIXED_AMOUNT, value: 30 })], now).finalPrice).toBe(70);
    expect(computeUnitPricing(20, [promo({ type: PromotionType.FIXED_AMOUNT, value: 30 })], now).finalPrice).toBe(0);
  });

  it('elige la mejor promo de precio sin acumular', () => {
    const u = computeUnitPricing(100, [
      promo({ id: 'a', value: 10 }),
      promo({ id: 'b', type: PromotionType.FIXED_AMOUNT, value: 25 }),
    ], now);
    expect(u.finalPrice).toBe(75);
  });

  it('ignora promos inactivas o fuera de vigencia', () => {
    const u = computeUnitPricing(100, [
      promo({ isActive: false, value: 50 }),
      promo({ startsAt: new Date('2026-07-01'), endsAt: new Date('2026-07-31'), value: 50 }),
    ], now);
    expect(u.finalPrice).toBe(100);
    expect(u.onSale).toBe(false);
  });

  it('3x2: cobra 2 de cada 3 y el resto a precio normal', () => {
    const p = promo({ type: PromotionType.BUY_X_PAY_Y, value: null, buyQuantity: 3, payQuantity: 2 });
    expect(computeLinePricing(50, 2, [p], now).total).toBe(100);
    expect(computeLinePricing(50, 3, [p], now)).toMatchObject({ subtotal: 150, discount: 50, total: 100 });
    expect(computeLinePricing(50, 7, [p], now).total).toBe(250); // 2 grupos (4 pagadas) + 1 suelta
  });

  it('3x2 no cambia el precio unitario mostrado pero sí marca onSale', () => {
    const p = promo({ type: PromotionType.BUY_X_PAY_Y, value: null, buyQuantity: 3, payQuantity: 2 });
    const u = computeUnitPricing(50, [p], now);
    expect(u.finalPrice).toBe(50);
    expect(u.onSale).toBe(true);
    expect(u.activePromotions[0].label).toBe('3x2');
  });

  it('en la línea elige entre % y 3x2 lo que resulte más barato', () => {
    const pct = promo({ id: 'pct', value: 20 });
    const bundle = promo({ id: 'bx', type: PromotionType.BUY_X_PAY_Y, value: null, buyQuantity: 2, payQuantity: 1 });
    // 1 unidad: 2x1 no aplica, gana 20%
    expect(computeLinePricing(100, 1, [pct, bundle], now)).toMatchObject({ total: 80, appliedPromotion: expect.objectContaining({ id: 'pct' }) });
    // 2 unidades: 2x1 = 100 < 160
    expect(computeLinePricing(100, 2, [pct, bundle], now)).toMatchObject({ total: 100, appliedPromotion: expect.objectContaining({ id: 'bx' }) });
  });

  it('redondea correctamente en centavos', () => {
    const l = computeLinePricing(19.99, 3, [promo({ value: 15 })], now);
    expect(l.total).toBe(50.97); // 16.99 * 3
  });
});
