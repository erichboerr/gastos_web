// Mapa de rutas de la app.
//   /login                  público
//   /cambiar-password       con sesión (suelta, sin navegación)
//   resto                   con sesión, dentro del marco con navegación
//   /usuarios, /catalogo, /respaldos    además exigen rol ADMIN
import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { RutaProtegida } from './components/RutaProtegida.jsx';
import Ahorro from './pages/Ahorro.jsx';
import CajaDetalle from './pages/CajaDetalle.jsx';
import Catalogo from './pages/Catalogo.jsx';
import Contado from './pages/Contado.jsx';
import DetalleTarjeta from './pages/DetalleTarjeta.jsx';
import CambiarPassword from './pages/CambiarPassword.jsx';
import Estadisticas from './pages/Estadisticas.jsx';
import Etiquetas from './pages/Etiquetas.jsx';
import Ingresos from './pages/Ingresos.jsx';
import Inicio from './pages/Inicio.jsx';
import Login from './pages/Login.jsx';
import Mas from './pages/Mas.jsx';
import NoEncontrada from './pages/NoEncontrada.jsx';
import Respaldos from './pages/Respaldos.jsx';
import TarjetaResumenes from './pages/TarjetaResumenes.jsx';
import Tarjetas from './pages/Tarjetas.jsx';
import Usuarios from './pages/Usuarios.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route element={<RutaProtegida />}>
        <Route path="/cambiar-password" element={<CambiarPassword />} />
        <Route element={<Layout />}>
          <Route index element={<Inicio />} />
          <Route path="/contado" element={<Contado />} />
          <Route path="/tarjetas" element={<Tarjetas />} />
          <Route path="/tarjetas/:id" element={<TarjetaResumenes />} />
          <Route path="/tarjetas/:id/detalle/:resumenId" element={<DetalleTarjeta />} />
          <Route path="/ingresos" element={<Ingresos />} />
          <Route path="/ahorro" element={<Ahorro />} />
          <Route path="/ahorro/:id" element={<CajaDetalle />} />
          <Route path="/estadisticas" element={<Estadisticas />} />
          <Route path="/etiquetas" element={<Etiquetas />} />
          <Route path="/mas" element={<Mas />} />
        </Route>
      </Route>

      <Route element={<RutaProtegida rol="ADMIN" />}>
        <Route element={<Layout />}>
          <Route path="/usuarios" element={<Usuarios />} />
          <Route path="/catalogo" element={<Catalogo />} />
          <Route path="/respaldos" element={<Respaldos />} />
        </Route>
      </Route>

      <Route path="*" element={<NoEncontrada />} />
    </Routes>
  );
}
