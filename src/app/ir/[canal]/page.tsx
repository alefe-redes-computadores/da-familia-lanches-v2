import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { channelCode, channelDestination } from "@/lib/channelRoutes";
import { countChannelHit, readOfficialChannels } from "@/lib/integration/server/channelRedirect";
import styles from "@/components/product/CampaignLinkContext.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Canal oficial", robots: { index: false, follow: false } };

export default async function ChannelRoute({ params }: { params: Promise<{ canal: string }> }) {
  const { canal } = await params;
  const target = channelDestination(await readOfficialChannels(), canal);
  if (target.url !== null) {
    await countChannelHit(channelCode(target.id), (await headers()).get("user-agent") || "");
    redirect(target.url);
  }
  return <main className={styles.closed}>
    <span>Canal oficial</span>
    <h1>{target.reason === "unavailable" ? "Este canal está indisponível por enquanto." : "Não encontramos este canal."}</h1>
    <p>{target.note || "Você pode pedir direto pelo nosso cardápio."}</p>
    <Link className={styles.menuLink} href="/">Ver o cardápio</Link>
  </main>;
}
