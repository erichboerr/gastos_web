// Mapa de rutas de la app.
//   /login                  público
//   /cambiar-password       con sesión (suelta, sin navegación)
//   resto                   con sesión, dentro del marco con navegación
//   /usuarios, /catalogo    además exigen rol ADMIN
import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { RutaProtegida } from './components/RutaProtegida.jsx';
import Catalogo from './pages/Catalogo.jsx';
import CambiarPassword from './pages/CambiarPassword.jsx';
import Inicio from './pages/Inicio.jsx';
import Login from './pages/Login.jsx';
import Mas from './pages/Mas.jsx';
import NoEncontrada from './pages/NoEncontrada.jsx';
import Pendiente from './pages/Pendiente.jsx';
import Usuarios from './pages/Usuarios.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route element={<RutaProtegida />}>
        <Route path="/cambiar-password" element={<CambiarPassword />} />
        <Route element={<Layout />}>
          <Route index element={<Inicio />} />
          <Route path="/contado" element={<Pendiente titulo="Débito/Efectivo" sprint={13} texto="Los gastos que pagás en el mes, con el botón Pagar." />} />
          <Route path="/tarjetas" element={<Pendiente titulo="Tarjetas" sprint={13} texto="Tus tarjetas, sus resúmenes y el detalle de cada mes." />} />
          <Route path="/ingresos" element={<Pendiente titulo="Ingresos" sprint={15} texto="Sueldos y otros ingresos, mes a mes." />} />
          <Route path="/estadisticas" element={<Pendiente titulo="Estadísticas" sprint={15} texto="Resumen anual y gasto por categoría." />} />
          <Route path="/mas" element={<Mas />} />
        </Route>
      </Route>

      <Route element={<RutaProtegida rol="ADMIN" />}>
        <Route element={<Layout />}>
          <Route path="/usuarios" element={<Usuarios />} />
          <Route path="/catalogo" element={<Catalogo />} />
        </Route>
      </Route>

      <Route path="*" element={<NoEncontrada />} />
    </Routes>
  );
}
