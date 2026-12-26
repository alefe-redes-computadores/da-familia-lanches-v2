import { notFound } from 'next/navigation';
import { HmlCenter } from '@/components/hml/HmlCenter';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Centro de Homologação', robots: { index: false, follow: false } };
/** Existe só no build de homologação; em produção responde 404. */
export default function HmlPage() {
  if (!process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION || process.env.DFL_HML_SEED_ENABLED !== '1') notFound();
  return <HmlCenter />;
}
