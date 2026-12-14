export const MEMBERSHIP_TIERS = {
  free: {
    tier: "free",
    name: "Free",
    price: 0,
    months: null,
    bonusCredits: 0,
    rentalDiscountPct: 0,
    purchaseDiscountPct: 0,
  },
  premium: {
    tier: "premium",
    name: "Premium",
    price: 499,
    months: 6,
    bonusCredits: 200,
    rentalDiscountPct: 20,
    purchaseDiscountPct: 0,
  },
  ultimate: {
    tier: "ultimate",
    name: "Ultimate",
    price: 999,
    months: 12,
    bonusCredits: 400,
    rentalDiscountPct: 35,
    purchaseDiscountPct: 35,
  },
};

export const DIGITAL_PLAN_META = {
  day: { days: 1, credits: 10 },
  week: { days: 7, credits: 50 },
  year: { days: 365, credits: 70 },
  lifetime: { days: 3650, credits: 150 },
};

export const getEffectiveTier = (user, now = new Date()) => {
  const mem = user?.membership;
  if (!mem || !mem.tier) return MEMBERSHIP_TIERS.free;

  if (mem.tier !== "free" && mem.expiresAt) {
    if (new Date(mem.expiresAt) < now) {
      return MEMBERSHIP_TIERS.free;
    }
  }

  return MEMBERSHIP_TIERS[mem.tier] || MEMBERSHIP_TIERS.free;
};

export const getPlanDiscountPct = (tierConfig, plan) => {
  if (!tierConfig) return 0;
  return plan === "lifetime"
    ? tierConfig.purchaseDiscountPct || 0
    : tierConfig.rentalDiscountPct || 0;
};

export const calculateBookAccessPricing = (book, plan, user, now = new Date()) => {
  const normalizedPlan = DIGITAL_PLAN_META[plan] ? plan : "week";
  const meta = DIGITAL_PLAN_META[normalizedPlan];

  const baseInrMap = {
    day: Number(book?.rentalPlans?.day?.inr ?? 20),
    week: Number(book?.rentalPlans?.week?.inr ?? 70),
    year: Number(book?.rentalPlans?.year?.inr ?? 299),
    lifetime: Number(book?.price ?? 349),
  };

  const baseInr = baseInrMap[normalizedPlan];
  const baseCredits = meta.credits;

  const tierConfig = getEffectiveTier(user, now);
  const discountPct = getPlanDiscountPct(tierConfig, normalizedPlan);

  const inr =
    discountPct > 0
      ? Math.max(1, Math.round((baseInr * (100 - discountPct)) / 100))
      : baseInr;
  const credits =
    discountPct > 0
      ? Math.max(1, Math.round((baseCredits * (100 - discountPct)) / 100))
      : baseCredits;

  return {
    plan: normalizedPlan,
    days: meta.days,
    tier: tierConfig.tier,
    tierName: tierConfig.name,
    discountPct,
    baseInr,
    inr,
    baseCredits,
    credits,
  };
};

export const calculateProratedUpgrade = (user, targetTier, now = new Date()) => {
  const targetPlan = MEMBERSHIP_TIERS[targetTier];
  if (!targetPlan || targetTier === "free") return { payableAmount: 0 };

  const effective = getEffectiveTier(user, now);
  const expiresAt = user?.membership?.expiresAt;

  if (targetTier === "ultimate" && effective.tier === "premium" && expiresAt) {
    const totalDays = (MEMBERSHIP_TIERS.premium.months || 6) * 30;
    const remainingMs = new Date(expiresAt).getTime() - now.getTime();
    const remainingDays = Math.max(0, Math.ceil(remainingMs / (1000 * 60 * 60 * 24)));
    const unusedRatio = Math.min(1, Math.max(0, remainingDays / totalDays));
    const credit = Math.round(MEMBERSHIP_TIERS.premium.price * unusedRatio);
    return { payableAmount: Math.max(1, targetPlan.price - credit) };
  }

  return { payableAmount: targetPlan.price };
};