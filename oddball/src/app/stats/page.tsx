import type { Metadata } from 'next';
import { StatsView } from '@/components/views/StatsView';

export const metadata: Metadata = {
  title: 'Stats',
  description: 'Your Oddball streaks, scores and tier breakdown.',
};

export default function StatsPage() {
  return <StatsView />;
}
