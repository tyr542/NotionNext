import { act, render } from '@testing-library/react'
import AOSAnimation from '@/components/AOSAnimation'
import { loadExternalResource } from '@/lib/utils'

jest.mock('next/router', () => ({ useRouter: () => ({ asPath: '/' }) }))
jest.mock('@/lib/utils', () => ({ loadExternalResource: jest.fn() }))

const addCard = (id, top) => {
  const card = document.createElement('div')
  card.id = id
  card.setAttribute('data-aos', 'fade-up')
  card.getBoundingClientRect = () => ({ top })
  document.body.appendChild(card)
  return card
}

const renderAndIdle = async () => {
  render(<AOSAnimation />)
  await act(async () => {
    jest.advanceTimersByTime(3000)
  })
}

describe('AOSAnimation', () => {
  let init

  beforeEach(() => {
    jest.useFakeTimers()
    document.body.innerHTML = ''
    init = jest.fn()
    delete window.AOS
    window.matchMedia = jest.fn(() => ({ matches: false }))
    loadExternalResource.mockReset()
    loadExternalResource.mockImplementation(async url => {
      if (url.endsWith('.js')) window.AOS = { init }
    })
  })

  afterEach(() => jest.useRealTimers())

  it('loads nothing on pages without animated elements', async () => {
    await renderAndIdle()
    expect(loadExternalResource).not.toHaveBeenCalled()
  })

  it('animates only elements that are still below the viewport', async () => {
    const visible = addCard('visible', 100)
    const below = addCard('below', window.innerHeight + 200)

    await renderAndIdle()

    expect(visible).not.toHaveAttribute('data-aos')
    expect(below).toHaveAttribute('data-aos', 'fade-up')
    expect(init).toHaveBeenCalledWith(expect.objectContaining({ once: true }))
  })

  it('respects the reduced motion preference', async () => {
    addCard('below', window.innerHeight + 200)
    window.matchMedia = jest.fn(() => ({ matches: true }))

    await renderAndIdle()

    expect(loadExternalResource).not.toHaveBeenCalled()
  })
})
