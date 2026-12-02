// Se carga antes de cada archivo de test (node --import): fuerza el entorno de pruebas
// para que la configuración use la base gastos_web_test y nunca la real.
// Se hace acá (y no en el script de npm) para que funcione igual en Windows, Linux y Mac.
process.env.NODE_ENV = 'test';

// Cada proceso de test usa su propia carpeta de respaldos en la carpeta temporal del sistema
// (el servicio la crea al usarla; los tests que la usan la borran al terminar). Nunca la real.
import os from 'node:os';
import path from 'node:path';
process.env.BACKUP_DIR ||= path.join(os.tmpdir(), `gastos-respaldos-test-${process.pid}`);
