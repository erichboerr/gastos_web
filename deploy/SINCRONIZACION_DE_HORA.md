# Sincronización de hora del servidor

El servidor no tiene salida a internet, así que `chrony` no puede corregir el reloj solo: hay que sincronizarlo dentro de una ventana de internet. Los comandos se corren en el servidor, por SSH.

La hora importa porque los backups diarios se nombran y se programan con el reloj local.

## 1. Revisar qué está mal

Muestra la hora, la zona horaria y el desfase que detecta `chrony`:

```bash
timedatectl
chronyc tracking
```

## 2. Corregir la zona horaria

Solo si `timedatectl` no muestra `America/Argentina/Buenos_Aires` (es lo habitual cuando el error es de horas exactas). No necesita internet:

```bash
sudo timedatectl set-timezone America/Argentina/Buenos_Aires
```

## 3. Sincronizar el reloj

Reinicia `chrony` para que vuelva a buscar servidores NTP, espera la sincronización y corrige la hora de golpe:

```bash
sudo ventana-internet bash -c 'systemctl restart chrony && chronyc waitsync 15 && chronyc makestep'
```

La espera puede tardar un par de minutos.

## 4. Guardar la hora y reiniciar la API

```bash
# Persiste la hora en el reloj de la placa para el próximo arranque
sudo hwclock --systohc

# Reprograma el backup de medianoche con la hora correcta
pm2 restart gastos-api

# Verificación
timedatectl
```

## Si algo falla

| Síntoma | Qué revisar |
| --- | --- |
| `Sin conexión después de 20s` | Que el router tenga internet y que la puerta de enlace en `/etc/default/ventana-internet` sea la correcta. |
| La ventana abre pero `waitsync` falla | Que el router o el proveedor no bloqueen NTP (UDP 123). Ver las fuentes con `chronyc sources -v`. |
| La hora se pierde cada vez que se apaga o desenchufa el equipo | Probablemente esté agotada la pila de la placa: hay que cambiarla. |
