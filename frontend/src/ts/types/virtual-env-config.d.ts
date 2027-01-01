export type EnvConfig = {
  backendUrl: string;
  isDevelopment: boolean;
  /** See constants/site.ts */
  isStandalone: boolean;
  siteName: string;
  clientVersion: string;
  recaptchaSiteKey: string;
  quickLoginEmail: string | undefined;
  quickLoginPassword: string | undefined;
};

declare module "virtual:env-config" {
  export const envConfig: EnvConfig;
}
