import type { Metadata } from 'next';
import { CollectionView } from '@/components/views/CollectionView';

export const metadata: Metadata = {
  title: 'Collection',
  description: 'Every answer you have found, prompt by prompt.',
};

export default function CollectionPage() {
  return <CollectionView />;
}
