import type { Metadata } from 'next';
import { CustomerAppCenter } from '@/components/home/CustomerAppCenter';
export const metadata: Metadata = { title: 'Sobre o aplicativo', description: 'Instale Da Família Lanches e saiba como o cardápio é atualizado.',alternates:{canonical:"/atualizacoes"},robots:{index:false,follow:true} };
export default function ClienteUpdatesPage() { return <CustomerAppCenter/>; }
