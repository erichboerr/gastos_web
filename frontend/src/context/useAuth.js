// Acceso corto al contexto de sesión (React 19: `use` lee el contexto) desde cualquier componente.
import { use } from 'react';
import { AuthContext } from './AuthContext.jsx';

export function useAuth() {
  const valor = use(AuthContext);
  if (!valor) throw new Error('useAuth se usa dentro de <AuthProvider>');
  return valor;
}
