# Copia los backups del servidor a esta PC (opción B del sprint 18.3). Se corre A MANO en PowerShell:
#   .\copiar-backups.ps1
#   .\copiar-backups.ps1 -Destino "D:\Respaldos\gastos_web"
# Usa scp y la clave SSH que ya se configuró en la guía 1. No borra nada: la PC conserva todos los backups
# aunque el servidor rote los suyos (guarda solo los últimos 10 días).
param(
    # Carpeta de esta PC donde quedan las copias (se crea si no existe)
    [string]$Destino = "$env:USERPROFILE\Documents\Respaldos_gastos_web",
    # Usuario y dirección del servidor
    [string]$Servidor = "erich@192.168.1.50",
    # Carpeta de backups en el servidor (BACKUP_DIR del .env)
    [string]$Origen = "/var/backups/gastos_web"
)

# Cualquier error corta el script
$ErrorActionPreference = 'Stop'

# 1. Crear la carpeta de destino
New-Item -ItemType Directory -Force -Path $Destino | Out-Null

# 2. Copiar todos los .dump (-p conserva la fecha del archivo; uno del mismo día pisa al anterior)
Write-Host "Copiando backups de $Servidor a $Destino ..."
scp -p "${Servidor}:${Origen}/*.dump" $Destino
if ($LASTEXITCODE -ne 0) {
    throw "No se pudo copiar. Revisá que el servidor esté prendido y que ssh $Servidor entre sin contraseña."
}

# 3. Verificar: mostrar los últimos archivos y avisar si falta uno reciente o hay uno vacío
$archivos = Get-ChildItem -Path $Destino -Filter "*.dump" | Sort-Object LastWriteTime -Descending
if (-not $archivos) { throw "La carpeta de destino no tiene ningún .dump: no se copió nada." }

$archivos | Select-Object -First 5 Name, @{N = 'KB'; E = { [math]::Round($_.Length / 1KB) }}, LastWriteTime | Format-Table -AutoSize

if (($archivos | Where-Object { $_.Length -eq 0 })) { Write-Warning "Hay archivos vacíos: no sirven para restaurar." }
if ($archivos[0].LastWriteTime -lt (Get-Date).AddDays(-2)) {
    Write-Warning "El backup más nuevo tiene más de 2 días: revisá la pantalla Respaldos en el servidor."
}
Write-Host "Listo: $($archivos.Count) archivos en $Destino"
