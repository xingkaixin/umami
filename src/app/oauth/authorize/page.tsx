import { AuthorizePage } from './AuthorizePage';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Authorize access | Umami' };

export default function Page() {
  if (process.env.DISABLE_LOGIN || process.env.CLOUD_MODE) return null;
  return <AuthorizePage />;
}
