export const MEMBERSHIP_TIERS = {
  free: {
    tier: "free",
    name: "Free",
    badge: "Free",
    color: "#757575",
    durationMonths: null,
    price: 0,
    bonusCredits: 0,
    rentalDiscountPct: 0,
    purchaseDiscountPct: 0,
    discountLabel: "Standard Pricing",
    perks: [
      "Browse & search entire e-book catalog",
      "Pay-as-you-go rentals & lifetime purchases",
      "Unlimited simultaneous rentals & purchases",
      "100 Free Starter Credits on signup",
    ],
  },
  premium: {
    tier: "premium",
    name: "Premium",
    badge: "Premium",
    color: "#6366f1",
    durationMonths: 6,
    price: 499,
    bonusCredits: 200,
    rentalDiscountPct: 20,
    purchaseDiscountPct: 0,
    discountLabel: "20% Off Rentals",
    perks: [
      "200 Free Store Credits included",
      "20% Discount on all e-book rentals (INR & Credits)",
      "Unlimited simultaneous rentals & purchases",
      "+5 Bonus Credits on Early Returns",
      "Valid for 6 Full Months",
    ],
  },
  ultimate: {
    tier: "ultimate",
    name: "Ultimate",
    badge: "Ultimate",
    color: "#f59e0b",
    durationMonths: 12,
    price: 999,
    bonusCredits: 400,
    rentalDiscountPct: 35,
    purchaseDiscountPct: 35,
    discountLabel: "35% Off Storewide",
    perks: [
      "400 Free Store Credits included",
      "35% Discount on all rentals & lifetime purchases",
      "Unlimited simultaneous rentals & purchases",
      "VIP early access to new releases & bestsellers",
      "Valid for 1 Full Year",
    ],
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

export const getPlanDiscountPct = (tierConfig, plan) => {
  if (!tierConfig) return 0;
  return plan === "lifetime"
    ? tierConfig.purchaseDiscountPct || 0
    : tierConfig.rentalDiscountPct || 0;
};

export const calculateBookAccessPricing = (book, plan, user) => {
  const normalizedPlan = ["day", "week", "year", "lifetime"].includes(plan) ? plan : "week";

  const baseInrMap = {
    day: Number(book?.rentalPlans?.day?.inr ?? 20),
    week: Number(book?.rentalPlans?.week?.inr ?? 70),
    year: Number(book?.rentalPlans?.year?.inr ?? 299),
    lifetime: Number(book?.price ?? 349),
  };

  const baseCreditsMap = {
    day: 10,
    week: 50,
    year: 70,
    lifetime: 150,
  };

  const baseInr = baseInrMap[normalizedPlan];
  const baseCredits = baseCreditsMap[normalizedPlan];

  const tierConfig = getEffectiveTier(user);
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
    tier: tierConfig.tier,
    tierName: tierConfig.name,
    discountPct,
    baseInr,
    inr,
    baseCredits,
    credits,
  };
};

/**
 * Model B: Client-side Prorated Upgrade Calculation
 */
export const calculateProratedUpgrade = (user, targetTierKey) => {
  const targetPlan = MEMBERSHIP_TIERS[targetTierKey];
  if (!targetPlan) return { payableAmount: 0, credit: 0, remainingDays: 0 };

  const currentTierConfig = getEffectiveTier(user);

  if (currentTierConfig.tier === "free" || !user?.membership?.expiresAt) {
    return {
      payableAmount: targetPlan.price,
      credit: 0,
      remainingDays: 0,
      originalPrice: targetPlan.price,
    };
  }

  if (currentTierConfig.tier === targetTierKey) {
    return {
      payableAmount: 0,
      credit: 0,
      remainingDays: 0,
      originalPrice: targetPlan.price,
    };
  }

  const currentPlan = MEMBERSHIP_TIERS[currentTierConfig.tier];
  const now = new Date();
  const expiresAt = new Date(user.membership.expiresAt);
  const totalDays = (currentPlan.durationMonths || 6) * 30;
  const remainingMs = expiresAt.getTime() - now.getTime();
  const remainingDays = Math.max(0, Math.ceil(remainingMs / (1000 * 60 * 60 * 24)));

  const unusedRatio = Math.min(1, Math.max(0, remainingDays / totalDays));
  const credit = Math.round(currentPlan.price * unusedRatio);

  const payableAmount = Math.max(1, targetPlan.price - credit);

  return {
    payableAmount,
    credit,
    remainingDays,
    originalPrice: targetPlan.price,
  };
};
