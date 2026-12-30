import { LoginForm } from '@/components/auth/LoginForm';
import { getEnvReadiness } from '@/lib/env';

interface LoginPageProps {
  searchParams: Promise<{ error?: string; next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const readiness = getEnvReadiness();
  const params = await searchParams;

  return (
    <LoginForm
      readiness={readiness}
      initialError={params.error}
      nextPath={params.next}
    />
  );
}
