const BLOG = require('./blog.config')

/**
 * 通常没啥用，sitemap交给 /pages/sitemap.xml.js 动态生成
 */
module.exports = {
  siteUrl: BLOG.LINK,
  changefreq: 'daily',
  priority: 0.7,
  generateRobotsTxt: true,
  sitemapSize: 7000,
  robotsTxtOptions: {
    policies: [
      { userAgent: '*', allow: ['/', '/api/image'], disallow: ['/api/', '/_next/', '/admin/', '/private/'] },
      { userAgent: 'Googlebot', allow: '/' },
      { userAgent: 'Bingbot', allow: '/' },
      { userAgent: 'GPTBot', allow: ['/', '/api/image'], disallow: ['/api/', '/_next/', '/admin/', '/private/'] },
      { userAgent: 'ClaudeBot', allow: ['/', '/api/image'], disallow: ['/api/', '/_next/', '/admin/', '/private/'] },
      { userAgent: 'PerplexityBot', allow: '/' },
      { userAgent: 'Amazonbot', disallow: '/' },
      { userAgent: 'Google-Extended', allow: ['/', '/api/image'], disallow: ['/api/', '/_next/', '/admin/', '/private/'] }
    ],
    additionalSitemaps: [
      `${BLOG.LINK}/rss/feed.xml`
    ]
  }
}
