import type { Metadata } from 'next';
import { ArchiveView } from '@/components/views/ArchiveView';

export const metadata: Metadata = {
  title: 'Archive',
  description: 'Catch up on every past Oddball daily set.',
};

export default function ArchivePage() {
  return <ArchiveView />;
}
