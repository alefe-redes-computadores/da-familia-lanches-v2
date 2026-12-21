/** Identidade do ambiente e da versão em execução. A SHA vem dos metadados reais do build (Vercel), nunca de texto fixo. */
export const IS_HML = process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION === '1';
export const BUILD_SHA = (process.env.NEXT_PUBLIC_DFL_BUILD_SHA || '').trim();
export const BUILD_SHORT_SHA = BUILD_SHA ? BUILD_SHA.slice(0, 7) : 'local';
export const buildLabel = () => (IS_HML ? `HML · versão ${BUILD_SHORT_SHA}` : `versão ${BUILD_SHORT_SHA}`);
