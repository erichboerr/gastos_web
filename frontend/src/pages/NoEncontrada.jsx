// Ruta inexistente.
import { Link } from 'react-router-dom';

export default function NoEncontrada() {
  return (
    <div className="mx-auto max-w-md px-5 py-16">
      <h1 className="font-display text-2xl font-semibold">Esta página no existe</h1>
      <p className="mt-2 text-tinta-suave">Revisá la dirección o volvé al inicio.</p>
      <Link to="/" className="mt-6 inline-block font-semibold text-primario underline underline-offset-4">
        Ir al inicio
      </Link>
    </div>
  );
}
