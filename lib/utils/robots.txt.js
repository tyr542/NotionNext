import fs from 'fs'

export function generateRobotsTxt(props) {
  const { siteInfo } = props
  const LINK = siteInfo?.link
  const content = `# 搜尋引擎爬蟲
User-agent: *
Allow: /
Allow: /api/image
Disallow: /api/
Disallow: /_next/
Disallow: /admin/
Disallow: /private/

User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

# AI 搜尋引擎爬蟲（部分開放：允許已發布的公開文章）
User-agent: GPTBot
Allow: /
Allow: /api/image
Disallow: /api/
Disallow: /_next/
Disallow: /admin/
Disallow: /private/

User-agent: ClaudeBot
Allow: /
Allow: /api/image
Disallow: /api/
Disallow: /_next/
Disallow: /admin/
Disallow: /private/

User-agent: PerplexityBot
Allow: /

User-agent: Amazonbot
Disallow: /

# 不是爬蟲，是給 Google 的授權標記：開放後 Gemini 可以引用，也會用於模型訓練
User-agent: Google-Extended
Allow: /
Allow: /api/image
Disallow: /api/
Disallow: /_next/
Disallow: /admin/
Disallow: /private/

# Host
Host: ${LINK}

# Sitemaps
Sitemap: ${LINK}/sitemap.xml
Sitemap: ${LINK}/rss/feed.xml

# LLMs.txt — AI 模型專用的網站結構化摘要
# 規範：https://llmstxt.org/
LLMs-Txt: ${LINK}/llms.txt
`
  try {
    fs.mkdirSync('./public', { recursive: true })
    fs.writeFileSync('./public/robots.txt', content)
  } catch (error) {
    // 在vercel运行环境是只读的，这里会报错；
    // 但在vercel编译阶段、或VPS等其他平台这行代码会成功执行
  }
}
