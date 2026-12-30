import LazyImage from '@/components/LazyImage'
import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import SmartLink from '@/components/SmartLink'
import CONFIG from '../config'

/**
 * 關聯推薦文章
 * @returns
 */
export default function ArticleRecommend({ recommendPosts, siteInfo }) {
  const { locale } = useGlobal()
  const visiblePosts = recommendPosts?.slice(0, 6) || []

  if (
    !siteConfig('HEXO_ARTICLE_RECOMMEND', null, CONFIG) ||
    visiblePosts.length === 0
  ) {
    return <></>
  }

  return (
    <div className='px-5 pt-8'>
      <div className='section-heading mb-2 flex flex-nowrap justify-between'>
        <div className='section-heading-label ml-1'>
          <i className='section-heading-icon mr-2 fas fa-thumbs-up' />
          {locale.COMMON.RELATE_POSTS}
        </div>
        <div className='section-heading-divider' />
      </div>
      <div className='related-grid grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3'>
        {visiblePosts.map(post => {
          const headerImage = post?.pageCoverThumbnail || siteInfo?.pageCover

          return (
            <SmartLink
              key={post.id}
              title={post.title}
              href={post?.href}
              passHref
              className='related-card group block'>
              <div className='aspect-[3/2] w-full overflow-hidden rounded-xl'>
                <LazyImage
                  src={headerImage}
                  alt=''
                  className='h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105'
                />
              </div>
              <div className='related-card-title'>{post.title}</div>
            </SmartLink>
          )
        })}
      </div>
    </div>
  )
}
