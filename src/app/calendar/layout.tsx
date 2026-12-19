import { ROUTES } from '@/constants/routes';
import { pageMetadata } from '@/utils/siteMetadata';

export const metadata = pageMetadata(ROUTES.calendar);

export default function CalendarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
