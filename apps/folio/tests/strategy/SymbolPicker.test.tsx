/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent } from '@testing-library/react'

import { SymbolPicker } from '@/components/strategy/SymbolPicker'

describe('SymbolPicker', () => {
  it('renders an option for each symbol', () => {
    const { container } = render(
      <SymbolPicker symbols={['BTCUSDT', 'ETHUSDT', 'SOLUSDT']} current="BTCUSDT" onChange={() => {}} />,
    )
    const opts = Array.from(container.querySelectorAll('option')).map((o) => o.value)
    expect(opts).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT'])
  })

  it('marks the current symbol as selected', () => {
    const { container } = render(
      <SymbolPicker symbols={['BTCUSDT', 'ETHUSDT']} current="ETHUSDT" onChange={() => {}} />,
    )
    const select = container.querySelector('select')!
    expect((select as HTMLSelectElement).value).toBe('ETHUSDT')
  })

  it('calls onChange with the new symbol when selection changes', () => {
    const onChange = vi.fn()
    const { container } = render(
      <SymbolPicker symbols={['BTCUSDT', 'ETHUSDT']} current="BTCUSDT" onChange={onChange} />,
    )
    const select = container.querySelector('select')!
    fireEvent.change(select, { target: { value: 'ETHUSDT' } })
    expect(onChange).toHaveBeenCalledWith('ETHUSDT')
  })
})
