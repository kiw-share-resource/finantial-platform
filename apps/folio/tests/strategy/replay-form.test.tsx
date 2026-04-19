/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent } from '@testing-library/react'

import { ReplayForm } from '@/components/strategy/ReplayForm'

describe('ReplayForm', () => {
  it('renders start, end inputs and Load/Live buttons', () => {
    const { container } = render(
      <ReplayForm onLoad={() => {}} onLive={() => {}} live={true} />,
    )
    const inputs = container.querySelectorAll('input[type="datetime-local"]')
    expect(inputs.length).toBe(2)
    expect(container.querySelector('button[data-testid="replay-load"]')).toBeTruthy()
    expect(container.querySelector('button[data-testid="replay-live"]')).toBeTruthy()
  })

  it('calls onLoad with the picked range', () => {
    const onLoad = vi.fn()
    const { container } = render(
      <ReplayForm onLoad={onLoad} onLive={() => {}} live={true} />,
    )
    const [start, end] = Array.from(container.querySelectorAll<HTMLInputElement>(
      'input[type="datetime-local"]',
    ))
    fireEvent.change(start, { target: { value: '2026-04-18T13:00' } })
    fireEvent.change(end, { target: { value: '2026-04-18T14:30' } })
    fireEvent.click(container.querySelector('button[data-testid="replay-load"]')!)
    expect(onLoad).toHaveBeenCalledWith('2026-04-18T13:00', '2026-04-18T14:30')
  })

  it('calls onLive when Live clicked', () => {
    const onLive = vi.fn()
    const { container } = render(
      <ReplayForm onLoad={() => {}} onLive={onLive} live={false} />,
    )
    fireEvent.click(container.querySelector('button[data-testid="replay-live"]')!)
    expect(onLive).toHaveBeenCalled()
  })
})
