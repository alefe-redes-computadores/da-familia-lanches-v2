/** Seleciona a configuração do Firebase do navegador. Produção por padrão; homologação só com marca explícita e projeto positivamente identificado. */
export type FirebaseWebConfig = { apiKey: string; authDomain: string; projectId: string; storageBucket?: string; messagingSenderId?: string; appId: string };
export const HML_FIREBASE_WEB_PROJECT = 'dfl-finance';
type Env = Partial<Record<'NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION' | 'NEXT_PUBLIC_FIREBASE_API_KEY' | 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN' | 'NEXT_PUBLIC_FIREBASE_PROJECT_ID' | 'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET' | 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID' | 'NEXT_PUBLIC_FIREBASE_APP_ID', string | undefined>>;
export function selectFirebaseConfig(production: FirebaseWebConfig, env: Env): FirebaseWebConfig {
  if (env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION !== '1') return production; // produção intacta
  const c = { apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY || '', authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '', projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '', storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '', messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '', appId: env.NEXT_PUBLIC_FIREBASE_APP_ID || '' };
  // Fail-closed: em build de homologação NUNCA cai para o Firebase de produção.
  if (!c.apiKey || !c.authDomain || !c.appId || c.projectId !== HML_FIREBASE_WEB_PROJECT) return { apiKey: 'hml-config-invalid', authDomain: 'hml-config-invalid.invalid', projectId: 'hml-config-invalid', appId: 'hml-config-invalid' };
  return c;
}
