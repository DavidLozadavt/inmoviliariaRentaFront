import { describe, expect, it } from 'vitest'
import { inscribed, tiltFromGravity } from '@/utils/visor3d/camera'

describe('cámara guiada', () => {
  it('teléfono derecho en retrato = al horizonte y sin giro (Android e iOS)', () => {
    const a = tiltFromGravity(0, 9.8, 0, false)
    const i = tiltFromGravity(0, -1, 0, true)
    for (const t of [a, i]) { expect(Math.abs(t.pitch)).toBeLessThan(1); expect(Math.abs(t.roll)).toBeLessThan(1) }
  })
  it('pantalla arriba = cámara al piso; pantalla abajo = al techo', () => {
    expect(tiltFromGravity(0, 0, 9.8, false).pitch).toBeCloseTo(-90)
    expect(tiltFromGravity(0, 0, -9.8, false).pitch).toBeCloseTo(90)
  })
  it('detecta el giro y recorta 4:3 dentro de la foto girada', () => {
    expect(Math.abs(tiltFromGravity(Math.sin(0.1) * 9.8, Math.cos(0.1) * 9.8, 0, false).roll)).toBeCloseTo(5.73, 1)
    const r = inscribed(4000, 3000, 0)
    expect(r.w).toBeCloseTo(4000); expect(r.h).toBeCloseTo(3000)
    expect(inscribed(4000, 3000, 5).w).toBeLessThan(4000)
  })
})
