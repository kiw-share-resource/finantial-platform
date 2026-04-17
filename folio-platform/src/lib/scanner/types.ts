import type { ScanResult } from '@/types'

export interface PlatformScanConfig {
  type: 'bank' | 'credit_card' | 'investment'
  prompt: string
  extractFields: string[]
}

export interface IScannerProvider {
  id: string
  name: string
  supportedFormats: string[]
  scan(files: File[] | Buffer[], config: PlatformScanConfig): Promise<ScanResult>
}
