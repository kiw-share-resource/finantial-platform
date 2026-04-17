import type { IScannerProvider, PlatformScanConfig } from './types'
import type { ScanResult } from '@/types'

export class GeminiScanner implements IScannerProvider {
  id = 'gemini'
  name = 'Gemini'
  supportedFormats = ['pdf', 'jpg', 'png']

  constructor(private apiKey: string) {}

  async scan(files: Buffer[], config: PlatformScanConfig): Promise<ScanResult> {
    const parts: Array<Record<string, unknown>> = []

    for (const file of files) {
      const base64 = file.toString('base64')
      // Detect mime type from buffer magic bytes
      const mimeType = GeminiScanner.detectMimeType(file)
      parts.push({
        inlineData: {
          mimeType,
          data: base64,
        },
      })
    }

    parts.push({ text: config.prompt })

    const requestBody = {
      contents: [{ parts }],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${this.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      }
    )

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Gemini API error ${response.status}: ${errorText}`)
    }

    const data = await response.json()
    const text: string = data.candidates[0].content.parts[0].text
    const parsed = JSON.parse(text) as ScanResult

    return {
      transactions: parsed.transactions,
      holdings: parsed.holdings,
      cashBalances: parsed.cashBalances,
      metadata: parsed.metadata,
    }
  }

  private static detectMimeType(buffer: Buffer): string {
    // PDF: %PDF magic bytes 25 50 44 46
    if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
      return 'application/pdf'
    }
    // PNG: 89 50 4E 47
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return 'image/png'
    }
    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'image/jpeg'
    }
    // Default fallback
    return 'image/jpeg'
  }
}
