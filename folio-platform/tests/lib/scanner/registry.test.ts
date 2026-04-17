import { describe, it, expect, vi } from 'vitest'
import { ScannerRegistry } from '@/lib/scanner/registry'
import type { IScannerProvider } from '@/lib/scanner/types'

function createMockProvider(id: string): IScannerProvider {
  return {
    id,
    name: `Mock ${id}`,
    supportedFormats: ['pdf', 'jpg', 'png'],
    scan: vi.fn().mockResolvedValue({ transactions: [] }),
  }
}

describe('ScannerRegistry', () => {
  it('registers and retrieves a provider', () => {
    const registry = new ScannerRegistry()
    const provider = createMockProvider('gemini')
    registry.register(provider)
    expect(registry.get('gemini')).toBe(provider)
  })

  it('throws on unknown provider', () => {
    const registry = new ScannerRegistry()
    expect(() => registry.get('unknown')).toThrow('Scanner provider "unknown" not found')
  })

  it('lists all providers', () => {
    const registry = new ScannerRegistry()
    registry.register(createMockProvider('gemini'))
    registry.register(createMockProvider('minimax'))
    expect(registry.list()).toHaveLength(2)
  })

  it('returns default provider (first registered)', () => {
    const registry = new ScannerRegistry()
    const first = createMockProvider('gemini')
    registry.register(first)
    registry.register(createMockProvider('minimax'))
    expect(registry.getDefault()).toBe(first)
  })
})
