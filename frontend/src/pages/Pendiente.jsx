// Pantalla provisoria de las secciones que se construyen en sprints siguientes.
import { Encabezado } from '../components/ui.jsx';

export default function Pendiente({ titulo, sprint, texto }) {
  return (
    <>
      <Encabezado titulo={titulo} />
      <p className="max-w-prose text-tinta-suave">{texto}</p>
      <p className="mt-2 text-sm text-tinta-suave">Se construye en el sprint {sprint}.</p>
    </>
  );
}
