export const MEMBERSHIP_TIERS = {
  free: {
    tier: "free",
    name: "Free",
    badge: "Free",
    price: 0,
    durationMonths: null,
    bonusCredits: 0,
    rentalDiscountPct: 0,
    purchaseDiscountPct: 0,
    maxBooks: Infinity,
    maxIssueDays: Infinity,
  },
  premium: {
    tier: "premium",
    name: "Premium",
    badge: "Premium",
    price: 499,
    durationMonths: 6,
    bonusCredits: 200,
    rentalDiscountPct: 20,
    purchaseDiscountPct: 0,
    maxBooks: Infinity,
    maxIssueDays: Infinity,
  },
  ultimate: {
    tier: "ultimate",
    name: "Ultimate",
    badge: "Ultimate",
    price: 999,
    durationMonths: 12,
    bonusCredits: 400,
    rentalDiscountPct: 35,
    purchaseDiscountPct: 35,
    maxBooks: Infinity,
    maxIssueDays: Infinity,
  },
};

export const getEffectiveTier = (user) => {
  const mem = user?.membership;
  if (!mem || !mem.tier) return MEMBERSHIP_TIERS.free;

  if (mem.tier !== "free" && mem.expiresAt) {
    if (new Date(mem.expiresAt) < new Date()) {
      return MEMBERSHIP_TIERS.free;
    }
  }

  return MEMBERSHIP_TIERS[mem.tier] || MEMBERSHIP_TIERS.free;
};

export const getUserTierConfig = (user) => getEffectiveTier(user);
