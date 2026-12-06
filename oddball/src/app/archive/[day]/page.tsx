import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArchiveGameView } from '@/components/views/ArchiveGameView';

type Props = { params: Promise<{ day: string }> };

function parseDay(raw: string): number | null {
  if (!/^\d{1,5}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 ? n : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const day = parseDay((await params).day);
  return { title: day ? `Archive set #${day}` : 'Archive' };
}

export default async function ArchiveDayPage({ params }: Props) {
  const day = parseDay((await params).day);
  if (day === null) notFound();
  return <ArchiveGameView day={day} />;
}
