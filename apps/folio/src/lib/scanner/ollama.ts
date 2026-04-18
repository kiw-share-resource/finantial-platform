import type { IScannerProvider, PlatformScanConfig } from './types'
import type { ScanResult } from '@/types'

export class OllamaScanner implements IScannerProvider {
  id = 'ollama'
  name = 'Ollama'
  supportedFormats = ['jpg', 'png']

  constructor(private baseUrl: string = 'http://localhost:11434') {}

  async scan(files: Buffer[], config: PlatformScanConfig): Promise<ScanResult> {
    const images = files.map((file) => file.toString('base64'))

    const requestBody = {
      model: 'llava',
      prompt: config.prompt,
      images,
      format: 'json',
      stream: false,
    }

    const response = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Ollama API error ${response.status}: ${errorText}`)
    }

    const data = await response.json()
    const parsed = JSON.parse(data.response) as ScanResult

    return {
      transactions: parsed.transactions,
      holdings: parsed.holdings,
      cashBalances: parsed.cashBalances,
      metadata: parsed.metadata,
    }
  }
}
