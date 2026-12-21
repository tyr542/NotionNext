/**
 * SmartLink：內部連結預設關閉進入視窗時的預抓（prefetch），
 * 滑鼠移上與觸控時 Next 仍會預抓；呼叫端明確傳 prefetch 時以呼叫端為準。
 */
import React from 'react'
import { render } from '@testing-library/react'

const mockLink = jest.fn(({ children }) => <a>{children}</a>)
jest.mock('next/link', () => ({ __esModule: true, default: props => mockLink(props) }))
jest.mock('@/lib/config', () => ({ siteConfig: () => 'https://gyozalab.com' }))

import SmartLink from '@/components/SmartLink'

describe('SmartLink prefetch', () => {
  beforeEach(() => mockLink.mockClear())

  it('內部連結預設 prefetch={false}', () => {
    render(<SmartLink href='/about'>about</SmartLink>)
    expect(mockLink.mock.calls[0][0].prefetch).toBe(false)
  })

  it('呼叫端傳 prefetch 時以呼叫端為準', () => {
    render(<SmartLink href='/about' prefetch>about</SmartLink>)
    expect(mockLink.mock.calls[0][0].prefetch).toBe(true)
  })

  it('外部連結不經過 next/link', () => {
    render(<SmartLink href='https://example.com/x'>x</SmartLink>)
    expect(mockLink).not.toHaveBeenCalled()
  })
})
