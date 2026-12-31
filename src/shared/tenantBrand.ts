import type { TenantRecord } from './tenants';

export const DEFAULT_BRAND_NAME = 'ZapSaaSPro';
export const DEFAULT_BRAND_SUBTITLE = 'WhatsApp IA';
export const MAX_BRAND_NAME_LENGTH = 40;
export const MAX_BRAND_SUBTITLE_LENGTH = 32;

export interface TenantBrandConfig {
  brandName: string;
  brandSubtitle: string;
}

export interface ResolvedTenantBrand extends TenantBrandConfig {
  isCustom: boolean;
  primaryPart: string;
  accentPart: string;
}

export function sanitizeBrandText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export type BrandValidationResult =
  | { valid: true; brand: TenantBrandConfig }
  | { valid: false; error: string };

export function validateTenantBrandInput(input: {
  brandName?: unknown;
  brandSubtitle?: unknown;
}): BrandValidationResult {
  const brandName = sanitizeBrandText(input.brandName, MAX_BRAND_NAME_LENGTH);
  const brandSubtitle = sanitizeBrandText(input.brandSubtitle, MAX_BRAND_SUBTITLE_LENGTH);

  if (input.brandName !== undefined && input.brandName !== '' && brandName.length < 2) {
    return {
      valid: false,
      error: 'O nome da marca precisa ter pelo menos 2 caracteres.',
    };
  }

  return {
    valid: true,
    brand: {
      brandName,
      brandSubtitle,
    },
  };
}

function splitBrandAccent(brandName: string): { primaryPart: string; accentPart: string } {
  if (brandName === 'ZapSaaSPro') {
    return { primaryPart: 'ZapSaaS', accentPart: 'Pro' };
  }
  const spaceIdx = brandName.lastIndexOf(' ');
  if (spaceIdx > 0 && spaceIdx < brandName.length - 1) {
    return {
      primaryPart: brandName.slice(0, spaceIdx + 1),
      accentPart: brandName.slice(spaceIdx + 1),
    };
  }
  return { primaryPart: brandName, accentPart: '' };
}

export function resolveTenantBrand(
  tenant?: Pick<TenantRecord, 'brandName' | 'brandSubtitle' | 'companyName'> | null,
  fallbackCompanyName?: string,
): ResolvedTenantBrand {
  const customName = sanitizeBrandText(tenant?.brandName, MAX_BRAND_NAME_LENGTH);
  const customSubtitle = sanitizeBrandText(tenant?.brandSubtitle, MAX_BRAND_SUBTITLE_LENGTH);

  const brandName = customName || DEFAULT_BRAND_NAME;
  const brandSubtitle = customSubtitle || DEFAULT_BRAND_SUBTITLE;
  const isCustom = Boolean(customName || customSubtitle);
  const { primaryPart, accentPart } = splitBrandAccent(brandName);

  // If tenant explicitly cleared custom brandName, still return default cleanly
  void fallbackCompanyName;

  return {
    brandName,
    brandSubtitle,
    isCustom,
    primaryPart,
    accentPart,
  };
}

export function formatWorkspaceDocumentTitle(
  sectionLabel: string,
  brandName: string,
): string {
  const safeBrand = sanitizeBrandText(brandName, MAX_BRAND_NAME_LENGTH) || DEFAULT_BRAND_NAME;
  const safeSection = sanitizeBrandText(sectionLabel, 60) || 'Dashboard';
  return `${safeSection} — ${safeBrand}`;
}

export function formatFriendlyOwnerFirstName(rawName?: string): string {
  const clean = (rawName ?? '').trim().replace(/\s+/g, ' ');
  if (!clean) return 'Gestor';
  const parts = clean.split(' ');
  const honorifics = new Set(['dr.', 'dra.', 'sr.', 'sra.', 'prof.', 'profa.']);
  if (parts.length >= 2 && honorifics.has(parts[0].toLowerCase())) {
    return `${parts[0]} ${parts[1].replace(/\.+$/, '')}`;
  }
  return parts[0].replace(/\.+$/, '') || 'Gestor';
}
