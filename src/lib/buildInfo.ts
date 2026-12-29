/** Identidade do ambiente e da versão em execução. A SHA vem dos metadados reais do build (Vercel), nunca de texto fixo. */
// `process` pode não existir em bundles de laboratório; o Next substitui os literais process.env.NEXT_PUBLIC_* no build.
const hmlFlag = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION : undefined;
const sha = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_DFL_BUILD_SHA : undefined;
export const IS_HML = hmlFlag === '1';
export const BUILD_SHA = (sha || '').trim();
export const BUILD_SHORT_SHA = BUILD_SHA ? BUILD_SHA.slice(0, 12) : 'local';
export const buildLabel = () => (IS_HML ? `HML · versão ${BUILD_SHORT_SHA}` : `versão ${BUILD_SHORT_SHA}`);
