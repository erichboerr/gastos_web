// Acceso corto a los avisos breves: const toast = useToast(); toast.mostrar('Listo');
import { useContext } from 'react';
import { ToastContext } from './ToastContext.jsx';

export function useToast() {
  const valor = useContext(ToastContext);
  if (!valor) throw new Error('useToast se usa dentro de <ToastProvider>');
  return valor;
}
