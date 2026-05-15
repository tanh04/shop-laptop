import { useMemo } from 'react';

const useAuth = () => {
  const token = localStorage.getItem('auth_token');
  const userJson = localStorage.getItem('auth_user');

  const user = useMemo(() => {
    if (!userJson) {
      return null;
    }

    try {
      return JSON.parse(userJson) as { name: string; email: string };
    } catch {
      return null;
    }
  }, [userJson]);

  return { user, isAuthenticated: Boolean(token && user) };
};

export default useAuth;
