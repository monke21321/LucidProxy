import type { Metadata } from 'next';
import { SettingsView } from '@/components/views/SettingsView';

export const metadata: Metadata = {
  title: 'Settings',
  description: 'Theme, motion, sound and your saved data.',
};

export default function SettingsPage() {
  return <SettingsView />;
}
