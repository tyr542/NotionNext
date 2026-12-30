import fs from 'fs'
import path from 'path'
import { PRISM_JS_AUTO_LOADER, PRISM_JS_PATH } from '@/conf/code.config'

const publicFile = url => path.join(process.cwd(), 'public', url)
const packageDir = path.dirname(require.resolve('prismjs/package.json'))
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')

// 升級 prismjs 後要跑這支測試（GitHub 不會自動跑）；失敗就把 components/*.min.js 與 autoloader 重新複製到 public/js/prismjs
describe('程式碼上色檔', () => {
  it('從自己的網站載入，不靠外部 CDN', () => {
    expect(PRISM_JS_PATH).toMatch(/^\/js\/prismjs\/.*\/$/)
    expect(PRISM_JS_AUTO_LOADER).toMatch(/^\/js\/prismjs\//)
  })

  it('autoloader 跟安裝的 prismjs 相同', () => {
    expect(read(publicFile(PRISM_JS_AUTO_LOADER))).toBe(
      read(path.join(packageDir, 'plugins/autoloader/prism-autoloader.min.js'))
    )
  })

  it('每一種語言的檔案都在，內容跟安裝的 prismjs 相同', () => {
    const names = fs
      .readdirSync(path.join(packageDir, 'components'))
      .filter(name => name.endsWith('.min.js'))
    const different = names.filter(name => {
      const file = publicFile(PRISM_JS_PATH + name)
      return (
        !fs.existsSync(file) ||
        read(file) !== read(path.join(packageDir, 'components', name))
      )
    })

    expect(names.length).toBeGreaterThan(250)
    expect(different).toEqual([])
  })
})
