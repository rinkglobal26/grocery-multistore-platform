import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';

export default function Index() {
  const token = cookies().get('goss_at')?.value;
  redirect(token ? '/dashboard' : '/login');
}
