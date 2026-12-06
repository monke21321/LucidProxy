import type { Metadata } from 'next';
import { FreePlayView } from '@/components/views/FreePlayView';

export const metadata: Metadata = {
  title: 'Free play',
  description: 'Pick a category, set the clock and play as many Oddball prompts as you like.',
};

export default function PlayPage() {
  return <FreePlayView />;
}
