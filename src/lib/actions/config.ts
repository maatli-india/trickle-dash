"use server";

import { revalidatePath } from "next/cache";
import { apiPatch } from "../api";
import type { EffectiveConfig, ParcelPricingTier } from "../types";

export type ActionState = { error?: string; success?: boolean } | undefined;

export async function updateFeatureFlagsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await apiPatch<EffectiveConfig>("/v1/admin/config/feature-flags", {
      userKYCAadhaar: formData.get("userKYCAadhaar") === "on",
      userPhotoVerification: formData.get("userPhotoVerification") === "on",
      referralProgramEnabled: formData.get("referralProgramEnabled") === "on",
      roundTripCreationEnabled: formData.get("roundTripCreationEnabled") === "on",
      multiDayTripCreationEnabled: formData.get("multiDayTripCreationEnabled") === "on",
      nearbyVisibilityEnabled: formData.get("nearbyVisibilityEnabled") === "on",
      boardingPassScanEnabled: formData.get("boardingPassScanEnabled") === "on",
      multiLanguageEnabled: formData.get("multiLanguageEnabled") === "on",
      tripWaypointsEnabled: formData.get("tripWaypointsEnabled") === "on",
      supportBotEnabled: formData.get("supportBotEnabled") === "on",
      walkingModeEnabled: formData.get("walkingModeEnabled") === "on",
      forceUpdateEnabled: formData.get("forceUpdateEnabled") === "on",
      updatePromptEnabled: formData.get("updatePromptEnabled") === "on",
      ratingPromptEnabled: formData.get("ratingPromptEnabled") === "on",
      decentroPayoutsEnabled: formData.get("decentroPayoutsEnabled") === "on",
      upiPayoutsEnabled: formData.get("upiPayoutsEnabled") === "on",
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not update feature flags." };
  }
  revalidatePath("/dashboard/config");
  return { success: true };
}

export async function updateParcelSafetyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const num = (key: string) => {
    const value = formData.get(key);
    return value ? Number(value) : undefined;
  };
  try {
    await apiPatch<EffectiveConfig>("/v1/admin/config/parcel-safety", {
      maxDeclaredValue: num("maxDeclaredValue"),
      maxWeightKg: num("maxWeightKg"),
      cashInstrumentThresholdINR: num("cashInstrumentThresholdINR"),
      urgentReportSLAMinutes: num("urgentReportSLAMinutes"),
      handoffGeofenceRadiusMeters: num("handoffGeofenceRadiusMeters"),
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not update parcel safety settings." };
  }
  revalidatePath("/dashboard/config");
  return { success: true };
}

export async function updateParcelPricingTiersAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const raw = String(formData.get("tiersJson") || "[]");
  let parsed: ParcelPricingTier[];
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Could not read the tier list — try again." };
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { error: "Add at least one pricing tier." };
  }
  const tiers = parsed.map((tier) => ({
    minAmount: Number(tier.minAmount) || 0,
    maxAmount: tier.maxAmount === null || tier.maxAmount === undefined || tier.maxAmount === ("" as unknown) ? null : Number(tier.maxAmount),
    markupAmount: Number(tier.markupAmount) || 0,
  }));
  for (const tier of tiers) {
    if (tier.minAmount < 0 || tier.markupAmount < 0) {
      return { error: "Amounts must be zero or greater." };
    }
    if (tier.maxAmount !== null && tier.maxAmount < tier.minAmount) {
      return { error: "A tier's max amount must be at or above its min amount." };
    }
  }
  try {
    await apiPatch<EffectiveConfig>("/v1/admin/config/parcel-pricing-tiers", { tiers });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not update the pricing tiers." };
  }
  revalidatePath("/dashboard/config");
  return { success: true };
}

// updatePricingPercentagesAction is storage/API only today — nothing in the
// pricing calculation reads these values yet (see transitorder's
// AppConfigPricingPercentages doc comment).
export async function updatePricingPercentagesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const num = (key: string) => {
    const value = formData.get(key);
    return value ? Number(value) : undefined;
  };
  const senderPricePercentage = num("senderPricePercentage");
  const travelerPricePercentage = num("travelerPricePercentage");
  for (const value of [senderPricePercentage, travelerPricePercentage]) {
    if (value !== undefined && (value < 0 || value > 100)) {
      return { error: "Pricing percentages must be between 0 and 100." };
    }
  }
  try {
    await apiPatch<EffectiveConfig>("/v1/admin/config/pricing-percentages", {
      senderPricePercentage,
      travelerPricePercentage,
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not update pricing percentages." };
  }
  revalidatePath("/dashboard/config");
  return { success: true };
}

// Android versionCode from the form; blank or invalid means "not set" (0).
function buildNumber(value: FormDataEntryValue | null): number {
  const n = Number.parseInt(String(value || "").trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export async function updateAppVersionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await apiPatch<EffectiveConfig>("/v1/admin/config/app-version", {
      minSupportedVersion: String(formData.get("minSupportedVersion") || "").trim(),
      latestVersion: String(formData.get("latestVersion") || "").trim(),
      androidMinBuild: buildNumber(formData.get("androidMinBuild")),
      androidLatestBuild: buildNumber(formData.get("androidLatestBuild")),
      forceUpdate: formData.get("forceUpdate") === "on",
      updateMessage: String(formData.get("updateMessage") || "").trim(),
      iosStoreUrl: String(formData.get("iosStoreUrl") || "").trim(),
      androidStoreUrl: String(formData.get("androidStoreUrl") || "").trim(),
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not update the app-version settings." };
  }
  revalidatePath("/dashboard/config");
  return { success: true };
}

export async function updateProhibitedCategoriesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const raw = String(formData.get("categories") || "");
  const categories = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [key, ...rest] = line.split("|");
      return { key: key.trim(), label: rest.join("|").trim() || key.trim() };
    });
  if (categories.length === 0) {
    return { error: "Add at least one category (one per line, key | label)." };
  }
  try {
    await apiPatch<EffectiveConfig>("/v1/admin/config/prohibited-categories", { categories });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not update the category list." };
  }
  revalidatePath("/dashboard/config");
  return { success: true };
}
