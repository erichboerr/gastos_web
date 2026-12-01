// Se carga antes de cada archivo de test (node --import): fuerza el entorno de pruebas
// para que la configuración use la base gastos_web_test y nunca la real.
// Se hace acá (y no en el script de npm) para que funcione igual en Windows, Linux y Mac.
process.env.NODE_ENV = 'test';
