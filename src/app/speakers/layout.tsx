import { ROUTES } from '@/constants/routes';
import { pageMetadata } from '@/utils/siteMetadata';

export const metadata = pageMetadata(ROUTES.speakers);

export default function SpeakersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
