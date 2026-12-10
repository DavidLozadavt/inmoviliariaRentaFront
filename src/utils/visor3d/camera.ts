/**
 * Inclinación del teléfono a partir de la gravedad (devicemotion, ejes de la pantalla).
 * pitch: 0 = cámara al horizonte, -90 = al piso, 90 = al techo. roll: giro sobre el eje de la cámara (0 = derecho).
 * iOS entrega la gravedad con el signo contrario a Android.
 */
export function tiltFromGravity(x: number, y: number, z: number, ios: boolean): { pitch: number; roll: number } {
  const s = ios ? -1 : 1
  const gx = x * s, gy = y * s, gz = z * s
  const deg = 180 / Math.PI
  // Android: pantalla arriba (cámara al piso) da z = +g
  const pitch = -Math.atan2(gz, Math.hypot(gx, gy)) * deg
  // Retrato derecho: gy = +g; horizontal: gx = ±g. Se toma el giro respecto al eje más cercano.
  let roll = Math.atan2(gx, gy) * deg
  while (roll > 45) roll -= 90
  while (roll < -45) roll += 90
  return { pitch, roll }
}

/** Rectángulo 4:3 (o 3:4) más grande que cabe dentro de un w×h girado `deg` grados, centrado. */
export function inscribed(w: number, h: number, deg: number): { w: number; h: number } {
  const a = Math.abs(deg) * Math.PI / 180
  const ratio = w >= h ? 4 / 3 : 3 / 4
  const c = Math.cos(a), s = Math.sin(a)
  // ancho máximo con alto = ancho / ratio, limitado por las dos restricciones del rectángulo girado
  const cw = Math.min(w / (c + s / ratio), h / (s + c / ratio))
  return { w: cw, h: cw / ratio }
}

/** Toma el cuadro del video, lo endereza `roll` grados y lo recorta a 4:3 centrado. */
export function straightenCrop(src: HTMLVideoElement, roll: number): Promise<Blob> {
  const W = src.videoWidth, H = src.videoHeight
  const r = inscribed(W, H, roll)
  const c = document.createElement('canvas')
  c.width = Math.round(r.w)
  c.height = Math.round(r.h)
  const ctx = c.getContext('2d')!
  ctx.translate(c.width / 2, c.height / 2)
  ctx.rotate(-roll * Math.PI / 180)
  ctx.drawImage(src, -W / 2, -H / 2)
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('toBlob'))), 'image/jpeg', 0.92))
}
