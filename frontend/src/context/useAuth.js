// Acceso corto al contexto de sesión desde cualquier componente.
import { useContext } from 'react';
import { AuthContext } from './AuthContext.jsx';

export function useAuth() {
  const valor = useContext(AuthContext);
  if (!valor) throw new Error('useAuth se usa dentro de <AuthProvider>');
  return valor;
}
