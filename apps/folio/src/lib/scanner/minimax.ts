import type { IScannerProvider, PlatformScanConfig } from './types'
import type { ScanResult } from '@/types'

export class MinimaxScanner implements IScannerProvider {
  id = 'minimax'
  name = 'Minimax'
  supportedFormats = ['pdf', 'jpg', 'png']

  constructor(private apiKey: string) {}

  async scan(files: Buffer[], config: PlatformScanConfig): Promise<ScanResult> {
    const imageContents = files.map((file) => {
      const base64 = file.toString('base64')
      const mimeType = MinimaxScanner.detectMimeType(file)
      return {
        type: 'image_url',
        image_url: {
          url: `data:${mimeType};base64,${base64}`,
        },
      }
    })

    const messageContent = [
      ...imageContents,
      {
        type: 'text',
        text: config.prompt,
      },
    ]

    const requestBody = {
      model: 'MiniMax-Text-01',
      messages: [
        {
          role: 'user',
          content: messageContent,
        },
      ],
      response_format: { type: 'json_object' },
    }

    const response = await fetch('https://api.minimax.chat/v1/text/chatcompletion_v2', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(requestBody),
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`Minimax API error ${response.status}: ${errorText}`)
    }

    const data = await response.json()
    const text: string = data.choices[0].message.content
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
    return 'image/jpeg'
  }
}
