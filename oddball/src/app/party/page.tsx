import type { Metadata } from 'next';
import { PartyView } from '@/components/views/PartyView';

export const metadata: Metadata = {
  title: 'Party mode',
  description: 'Pass-and-play Oddball for two to six players on one device.',
};

export default function PartyPage() {
  return <PartyView />;
}
