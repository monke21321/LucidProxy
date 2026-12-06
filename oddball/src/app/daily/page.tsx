import type { Metadata } from 'next';
import { DailyView } from '@/components/views/DailyView';

export const metadata: Metadata = {
  title: 'Daily set',
  description: "Today's six Oddball prompts — the same for everyone.",
};

export default function DailyPage() {
  return <DailyView />;
}
