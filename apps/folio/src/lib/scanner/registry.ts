import type { IScannerProvider } from './types'

export class ScannerRegistry {
  private providers = new Map<string, IScannerProvider>()

  register(provider: IScannerProvider): void {
    this.providers.set(provider.id, provider)
  }

  get(id: string): IScannerProvider {
    const provider = this.providers.get(id)
    if (!provider) throw new Error(`Scanner provider "${id}" not found`)
    return provider
  }

  list(): IScannerProvider[] {
    return Array.from(this.providers.values())
  }

  getDefault(): IScannerProvider {
    const first = this.providers.values().next().value
    if (!first) throw new Error('No scanner providers registered')
    return first
  }
}
