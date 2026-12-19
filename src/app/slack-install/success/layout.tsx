import { ROUTES } from '@/constants/routes';
import { pageMetadata } from '@/utils/siteMetadata';

export const metadata = pageMetadata(ROUTES.slackSuccess);

export default function SuccessLayout({ children }: { children: React.ReactNode }) {
  return children;
}
