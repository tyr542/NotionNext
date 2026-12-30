import { fireEvent, render, screen } from '@testing-library/react'

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, fallback = null) => {
    const config = {
      IMAGE_COMPRESS_WIDTH: 1200,
      IMG_LAZY_LOAD_PLACEHOLDER: '/placeholder.png',
      LAZY_LOAD_THRESHOLD: '200px',
      WEBP_SUPPORT: false,
      AVIF_SUPPORT: false
    }

    return key in config ? config[key] : fallback
  })
}))

import LazyImage from '@/components/LazyImage'

const originalImage = global.Image

class MockImage {
  constructor() {
    this.onload = null
    this.onerror = null
    this.decoding = 'async'
    this._src = ''
  }

  get src() {
    return this._src
  }

  set src(value) {
    this._src = value
    setTimeout(() => {
      if (typeof this.onload === 'function') {
        this.onload()
      }
    }, 0)
  }
}

// Mock IntersectionObserver
const mockIntersectionObserver = jest.fn()
mockIntersectionObserver.mockReturnValue({
  observe: () => null,
  unobserve: () => null,
  disconnect: () => null
})
window.IntersectionObserver = mockIntersectionObserver

describe('LazyImage Component', () => {
  const defaultProps = {
    src: '/test-image.jpg',
    alt: 'Test image'
  }

beforeEach(() => {
  global.Image = MockImage
  mockIntersectionObserver.mockClear()
})

afterAll(() => {
  global.Image = originalImage
})

  it('renders with required props', () => {
    render(<LazyImage {...defaultProps} />)

    const image = screen.getByAltText('Test image')
    expect(image).toBeInTheDocument()
    expect(image).toHaveAttribute('alt', 'Test image')
  })

  it('applies custom className', () => {
    const customClass = 'custom-image-class'
    render(<LazyImage {...defaultProps} className={customClass} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveClass(customClass)
  })

  it('sets width and height attributes', () => {
    render(<LazyImage {...defaultProps} width={300} height={200} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('width', '300')
    expect(image).toHaveAttribute('height', '200')
  })

  it('handles priority loading', () => {
    render(<LazyImage {...defaultProps} priority />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('loading', 'eager')
  })

  it('proxies priority Notion images', () => {
    const src =
      'https://www.notion.so/image/example.png?table=block&id=test&width=1080'

    render(<LazyImage src={src} alt='Notion image' priority imageMaxWidth={800} />)

    const image = screen.getByAltText('Notion image')
    expect(image.getAttribute('src')).toContain('/api/image?url=')
    expect(decodeURIComponent(image.getAttribute('src'))).toContain('width=800')
  })

  describe('responsive images (sizes)', () => {
    const notionSrc =
      'https://www.notion.so/image/example.png?table=block&id=test&width=1080'

    it('emits a srcset matching the widths Notion actually returns', () => {
      render(
        <LazyImage src={notionSrc} alt='Hero' sizes='(max-width: 767px) 340px, 800px' />
      )

      const image = screen.getByAltText('Hero')
      const candidates = image.getAttribute('srcset').split(', ')
      expect(candidates.map(c => c.split(' ')[1])).toEqual(['512w', '1024w', '2048w'])
      expect(candidates.every(c => c.startsWith('/api/image?url='))).toBe(true)
      expect(image).toHaveAttribute('sizes', '(max-width: 767px) 340px, 800px')
    })

    it('keeps candidates within imageMaxWidth and src independent of the screen', () => {
      render(
        <LazyImage src={notionSrc} alt='Card' imageMaxWidth={800} sizes='500px' />
      )

      const image = screen.getByAltText('Card')
      expect(image.getAttribute('srcset')).not.toContain('2048w')
      expect(decodeURIComponent(image.getAttribute('src'))).toContain('width=800')
    })

    it('sets src after srcset and sizes so Safari does not fetch twice', () => {
      const order = []
      const original = Element.prototype.setAttribute
      const spy = jest
        .spyOn(Element.prototype, 'setAttribute')
        .mockImplementation(function (name, value) {
          if (this.tagName === 'IMG') order.push(name.toLowerCase())
          return original.call(this, name, value)
        })
      render(<LazyImage src={notionSrc} alt='Order' sizes='500px' />)
      spy.mockRestore()

      expect(order).toContain('srcset')
      expect(order.indexOf('src')).toBeGreaterThan(order.indexOf('srcset'))
      expect(order.indexOf('src')).toBeGreaterThan(order.indexOf('sizes'))
    })

    it('still emits a srcset when the original url is already width=480', () => {
      render(
        <LazyImage src={notionSrc.replace('1080', '480')} alt='Small' sizes='500px' />
      )

      expect(screen.getByAltText('Small').getAttribute('srcset')).toContain('1024w')
    })

    it('does not emit a srcset for images outside Notion', () => {
      render(
        <LazyImage src='https://images.example.com/a.jpg?w=1200' alt='Other' sizes='500px' />
      )

      const image = screen.getByAltText('Other')
      expect(image).not.toHaveAttribute('srcset')
      // src 不能跟著螢幕寬度變，否則伺服器與瀏覽器算出不同網址
      expect(image.getAttribute('src')).toContain('w=1200')
    })

    it('drops the srcset on error so the placeholder can show', () => {
      render(<LazyImage src={notionSrc} alt='Broken' sizes='500px' />)

      const image = screen.getByAltText('Broken')
      fireEvent.error(image)

      expect(image).not.toHaveAttribute('srcset')
      expect(image.getAttribute('src')).toBe('/placeholder.png')
    })
  })

  it('uses lazy loading by default', () => {
    render(<LazyImage {...defaultProps} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('loading', 'lazy')
  })

  it('handles click events', () => {
    const handleClick = jest.fn()
    render(<LazyImage {...defaultProps} onClick={handleClick} />)

    const image = screen.getByAltText('Test image')
    image.click()

    expect(handleClick).toHaveBeenCalledTimes(1)
  })

  it('does not use IntersectionObserver any more (replaced by native loading=lazy)', () => {
    render(<LazyImage {...defaultProps} />)
    render(<LazyImage {...defaultProps} priority />)

    expect(mockIntersectionObserver).not.toHaveBeenCalled()
  })

  it('handles load event', () => {
    const handleLoad = jest.fn()
    render(<LazyImage {...defaultProps} onLoad={handleLoad} priority />)

    fireEvent.load(screen.getByAltText('Test image'))

    expect(handleLoad).toHaveBeenCalled()
  })

  it('handles error gracefully', () => {
    render(<LazyImage {...defaultProps} />)

    const image = screen.getByAltText('Test image')
    image.dispatchEvent(new Event('error'))

    expect(image).toBeInTheDocument()
  })

  it('applies correct decoding attribute', () => {
    render(<LazyImage {...defaultProps} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveAttribute('decoding', 'async')
  })

  it('renders nothing when src is missing', () => {
    render(<LazyImage alt="Test image" />)

    expect(screen.queryByAltText('Test image')).not.toBeInTheDocument()
  })

  it('applies custom styles', () => {
    const customStyle = { border: '1px solid red' }
    render(<LazyImage {...defaultProps} style={customStyle} />)

    const image = screen.getByAltText('Test image')
    expect(image).toHaveStyle('border: 1px solid red')
  })

  it('keeps an empty alt so screen readers skip decorative images', () => {
    const { container } = render(<LazyImage src='/cover.jpg' alt='' />)

    expect(container.querySelector('img')).toHaveAttribute('alt', '')
  })
})
