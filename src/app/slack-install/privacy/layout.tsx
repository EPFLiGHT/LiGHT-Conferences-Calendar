import { ROUTES } from '@/constants/routes';
import { pageMetadata } from '@/utils/siteMetadata';

export const metadata = pageMetadata(ROUTES.slackPrivacy);

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
