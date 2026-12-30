import Live2D from '@/components/Live2D'
import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'
import dynamic from 'next/dynamic'
import CONFIG from '../config'
import { AnalyticsCard } from './AnalyticsCard'
import Card from './Card'
import Catalog from './Catalog'
import CategoryGroup from './CategoryGroup'
import { InfoCard } from './InfoCard'
import LatestPostsGroup from './LatestPostsGroup'
import TagGroups from './TagGroups'

const HexoRecentComments = dynamic(() => import('./HexoRecentComments'))
const FaceBookPage = dynamic(
  () => {
    let facebook = <></>
    try {
      facebook = import('@/components/FacebookPage')
    } catch (err) {
      console.error(err)
    }
    return facebook
  },
  { ssr: false }
)

/**
 * Hexo主题右侧栏
 * @param {*} props
 * @returns
 */
export default function SideRight(props) {
  const {
    post,
    currentCategory,
    categories,
    latestPosts,
    latestUpdatedPosts,
    tags,
    currentTag,
    showCategory,
    showTag,
    rightAreaSlot,
    notice,
    className
  } = props

  const { locale } = useGlobal()

  // 文章全屏处理
  if (post && post?.fullWidth) {
    return null
  }

  return (
    <div
      id='sideRight'
      className={` lg:w-80 lg:pt-8 ${post ? 'lg:pt-0' : 'lg:pt-4'}`}>
      <div className='sticky top-8 space-y-4'>
        {post && post.toc && post.toc.length > 1 && (
          // 手機右下角已有目錄按鈕，文章後面不再重複一份
          <div className='hidden lg:block'>
            <Card>
              <Catalog toc={post.toc} />
            </Card>
          </div>
        )}

        <InfoCard {...props} />
        {siteConfig('HEXO_WIDGET_ANALYTICS', null, CONFIG) && (
          <AnalyticsCard {...props} />
        )}

        {showCategory && (
          <Card>
            <div className='section-heading mb-2 flex flex-nowrap justify-between'>
              <div className='section-heading-label'>
                <i className='section-heading-icon mr-2 fas fa-folder' />
                {locale.COMMON.CATEGORY}
              </div>
              <div className='section-heading-divider' />
            </div>
            <CategoryGroup
              currentCategory={currentCategory}
              categories={categories}
            />
          </Card>
        )}
        {showTag && (
          <Card>
            <div className='section-heading mb-2 flex flex-nowrap justify-between'>
              <div className='section-heading-label'>
                <i className='section-heading-icon mr-2 fas fa-tag' />
                {locale.COMMON.TAGS}
              </div>
              <div className='section-heading-divider' />
            </div>
            <TagGroups tags={tags} currentTag={currentTag} />
          </Card>
        )}
        {siteConfig('HEXO_WIDGET_LATEST_POSTS', null, CONFIG) &&
          (latestUpdatedPosts || latestPosts) &&
          (latestUpdatedPosts || latestPosts).length > 0 && (
            <Card>
              <LatestPostsGroup
                {...props}
                latestPosts={latestUpdatedPosts || latestPosts}
              />
            </Card>
          )}

        {siteConfig('COMMENT_WALINE_SERVER_URL') &&
          siteConfig('COMMENT_WALINE_RECENT') && <HexoRecentComments />}

        {rightAreaSlot}
        <FaceBookPage />
        <Live2D />
      </div>
    </div>
  )
}
