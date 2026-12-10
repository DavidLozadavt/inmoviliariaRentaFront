import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import GuidedCamera from '@/components/visor3d/admin/GuidedCamera.vue'

vi.mock('@/utils/visor3d/camera', async (orig) => ({
  ...(await orig<typeof import('@/utils/visor3d/camera')>()),
  straightenCrop: vi.fn(async () => new Blob(['x'], { type: 'image/jpeg' })),
}))

function motion(x: number, y: number, z: number) {
  const e = new Event('devicemotion') as DeviceMotionEvent
  Object.defineProperty(e, 'accelerationIncludingGravity', { value: { x, y, z } })
  window.dispatchEvent(e)
}

describe('GuidedCamera', () => {
  const stop = vi.fn()
  beforeEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => Object.assign(new MediaStream(), { getTracks: () => [{ stop }] })) },
    })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 4000 })
  })
  afterEach(() => vi.restoreAllMocks())

  it('recorre las superficies, bloquea el disparo si el teléfono está torcido y emite cada foto', async () => {
    const w = mount(GuidedCamera, { props: { queue: ['front', 'floor'] }, attachTo: document.body })
    await flushPromises()
    const shutter = () => w.get('button.shutter')

    motion(0, 9.8, 9.8 * Math.tan(Math.PI / 6)) // 30° hacia abajo
    await flushPromises()
    expect(shutter().attributes('disabled')).toBeDefined()
    expect(w.text()).toContain('Sube un poco')

    motion(Math.sin(0.2) * 9.8, Math.cos(0.2) * 9.8, 0) // derecho pero girado ~11°
    await flushPromises()
    expect(shutter().attributes('disabled')).toBeDefined()

    motion(0, 9.8, 0) // pared bien
    await flushPromises()
    expect(w.text()).toContain('toma la foto')
    await shutter().trigger('click')
    await flushPromises()
    expect(w.emitted('capture')![0][0]).toBe('front')
    expect(w.emitted('capture')![0][1]).toBeInstanceOf(File)

    expect(w.text()).toContain('2 de 2')
    expect(shutter().attributes('disabled')).toBeDefined() // sigue derecho: no sirve para el piso
    motion(0, 0, 9.8) // pantalla arriba = cámara al piso
    await flushPromises()
    await shutter().trigger('click')
    await flushPromises()
    expect(w.emitted('capture')![1][0]).toBe('floor')
    expect(w.emitted('close')).toBeTruthy()
    w.unmount()
    expect(stop).toHaveBeenCalled() // apaga la cámara
  })

  it('sin getUserMedia pide la cámara normal', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
    const w = mount(GuidedCamera, { props: { queue: ['front'] } })
    expect(w.emitted('fallback')).toBeTruthy()
  })
})
