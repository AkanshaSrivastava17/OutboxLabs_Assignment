import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Spinner } from './ui/Spinner';
import type { User } from '../types';

export function ProtectedRoute({
  children,
}: {
  children: (user: User) => ReactNode;
}) {
  const { data: user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center text-brand">
        <Spinner className="h-9 w-9" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children(user)}</>;
}
