// Inicio. Por ahora saluda; el resumen del mes (dashboard) se construye en el sprint 14.
import { Encabezado } from '../components/ui.jsx';
import { useAuth } from '../context/useAuth.js';
import { nombreDeMes, mesActual } from '../utils/fechas.js';

export default function Inicio() {
  const { usuario } = useAuth();
  return (
    <>
      <Encabezado titulo={`Hola, ${usuario.nombre}`} />
      <p className="text-tinta-suave">
        Acá va a estar el resumen de {nombreDeMes(mesActual())}: lo que vence, lo que consumís con cada
        tarjeta y cómo viene el balance.
      </p>
      <p className="mt-2 text-sm text-tinta-suave">Se construye en el sprint 14.</p>
    </>
  );
}
