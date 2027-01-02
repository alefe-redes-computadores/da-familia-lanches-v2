/**
 * Identidade de instalação por ambiente. A produção usa só os arquivos oficiais; a homologação tem nome,
 * manifesto e ícones próprios (public/hml) para nunca ser confundida com o app real.
 * Arte: `scripts/generate-identity-r06.py`.
 */
const IS_HML = process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION === "1";
const icon = (file: string) => `${IS_HML ? "/hml" : ""}/${file}?v=r06`;

export const APP_IDENTITY = {
  hml: IS_HML,
  manifest: IS_HML ? "/manifest-hml.json?v=r06" : "/manifest.json?v=r06",
  title: IS_HML ? "HML Família" : "Da Família",
  icon192: icon("icon-192x192.png"),
  icon512: icon("icon-512x512.png"),
  apple: icon("apple-touch-icon.png"),
  adminName: IS_HML ? "HML · DFL COMMAND" : "DFL COMMAND",
  adminTitle: IS_HML ? "HML COMMAND" : "DFL COMMAND",
  adminIcons: ([192, 512] as const).flatMap((size) => (["any", "maskable"] as const).map((purpose) => ({
    src: IS_HML
      ? `/hml/admin-icon${purpose === "maskable" ? "-maskable" : ""}-${size}x${size}.png?v=r17`
      : `/admin-icon${purpose === "maskable" ? "-maskable" : ""}-${size}x${size}.png?v=r17`,
    sizes: `${size}x${size}`, type: "image/png", purpose,
  }))),
  adminApple: IS_HML ? "/hml/admin-apple-touch-icon.png?v=r17" : "/admin-apple-touch-icon.png?v=r17",
} as const;

/** Telas de abertura do iPhone instalado, uma por tamanho de aparelho. */
const startupImages = (prefix: "ios" | "command") => ([[375, 667, 2], [414, 896, 2], [375, 812, 3], [390, 844, 3], [393, 852, 3], [402, 874, 3], [414, 896, 3], [428, 926, 3], [430, 932, 3], [440, 956, 3]] as const)
  .map(([width, height, ratio]) => ({
    url: `/splash/${prefix}-${width * ratio}x${height * ratio}.png`,
    media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
  }));
export const IOS_STARTUP_IMAGES = startupImages("ios");
export const COMMAND_STARTUP_IMAGES = startupImages("command");
