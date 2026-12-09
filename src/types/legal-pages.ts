export type LegalPageKind = "terms" | "privacy";
export type LegalPageSource = "TEMPLATE" | "CUSTOM";

/** GET /public/legal/:tenantCode/:kind */
export type PublicLegalPage = {
  kind: LegalPageKind;
  title: string;
  source: LegalPageSource;
  /** Already sanitized on the server. */
  html: string;
  updatedAt: string | null;
  tenant: {
    code: string;
    name: string;
    logoUrl: string | null;
    primaryColor: string | null;
    supportNumber: string | null;
    email: string | null;
  };
};

export type PlatformLegalPageState = {
  customEnabled: boolean;
  customHtml: string;
  activeSource: LegalPageSource;
  templateHtml: string;
  publicPath: string;
};

/** GET/PUT /platform/tenants/:tenantId/legal-pages */
export type PlatformLegalPages = {
  tenantCode: string;
  modules: Record<string, boolean | number | string | string[]>;
  terms: PlatformLegalPageState;
  privacy: PlatformLegalPageState;
  updatedAt: string | null;
  updatedBy: string | null;
};

export type PlatformLegalPagesInput = {
  tenantId: string;
  terms?: { customEnabled?: boolean; customHtml?: string };
  privacy?: { customEnabled?: boolean; customHtml?: string };
};
