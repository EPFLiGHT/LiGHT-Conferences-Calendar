import { ROUTES } from '@/constants/routes';
import { pageMetadata } from '@/utils/siteMetadata';

export const metadata = pageMetadata(ROUTES.slackInstall);

export default function SlackInstallLayout({ children }: { children: React.ReactNode }) {
  return children;
}
