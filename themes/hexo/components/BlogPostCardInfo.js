import NotionIcon from '@/components/NotionIcon'
import NotionPage from '@/components/NotionPage'
import TwikooCommentCount from '@/components/TwikooCommentCount'
import { siteConfig } from '@/lib/config'
import { formatDateFmt } from '@/lib/utils/formatDate'
import SmartLink from '@/components/SmartLink'
import CONFIG from '../config'

/**
 * 博客列表的文字内容
 */
export const BlogPostCardInfo = ({
  post,
  showPreview,
  showPageCover,
  showSummary
}) => {
  const dateText = post?.publishDay || post.lastEditedDay

  return (
    <article className='flex flex-col h-full w-full p-4 md:p-8 relative overflow-hidden'> 
      
      {/* 內容垂直置中區塊 */}
      <div className='flex flex-col justify-center h-full w-full text-left items-start'>
        
        {/* 1. 分類與日期 */}
        {(post?.category || dateText) && (
          <div className='flex w-full items-center mb-3 text-xs font-bold tracking-wider text-gray-500 dark:text-gray-400 justify-start'>
            {post?.category && (
              <>
                <SmartLink 
                  href={`/category/${encodeURIComponent(post.category)}`} 
                  className='accent-hover uppercase transition-colors'
                >
                  {post.category}
                </SmartLink>
                <span className='mx-2'>•</span>
              </>
            )}
            {dateText && (
              <span className='tabular-nums font-sans'>{formatDateFmt(dateText, 'yyyy.MM.dd')}</span>
            )}
          </div>
        )}

        {/* 標題 */}
        <h2 className='!text-xl md:!text-2xl font-bold text-gray-800 dark:text-gray-100 !leading-normal mb-3'>
          <SmartLink href={post?.href}>
            <span className='accent-hover dark:accent-hover transition-colors'>
              {post?.title}
            </span>
          </SmartLink>
        </h2>

        {/* 3. 內文預覽區塊：整合原始摘要邏輯 */}
        <div className='w-full flex-grow relative overflow-hidden text-sm text-gray-600 dark:text-gray-400 leading-relaxed mb-4 opacity-90'>
              
             {/* 情況 1: 預覽模式 (顯示 Notion 內文) */}
             {showPreview && post?.blockMap && (
               <div className='max-h-[80px] overflow-hidden pointer-events-none'>
                 <NotionPage post={post} />
               </div>
             )}

             {/* 情況 2: 摘要模式 (復刻原始邏輯：非預覽 或 強制顯示摘要 時) */}
             {(!showPreview || showSummary) && !post.results && (
               <p className='line-clamp-3'>{post.summary}</p>
             )}
             
        </div>
        
        {/* 2. Tag 區塊：使用 tag-pill 樣式 */}
        {post.tagItems?.length > 0 && (
            <div className='mb-4 w-full flex items-center overflow-hidden justify-start'>
              <div className='flex flex-nowrap gap-2 overflow-x-hidden text-ellipsis whitespace-nowrap'>
                {post.tagItems.map(tag => (
                   <SmartLink 
                      key={tag.name} 
                      href={`/tag/${encodeURIComponent(tag.name)}`}
                      className='tag-pill'
                   >
                      #{tag.name}
                   </SmartLink>
                ))}
              </div>
            </div>
        )}

        {/* 底部資訊列：閱讀全文 */}
        <div className='flex w-full items-center justify-start mt-auto'> 
           <SmartLink
             href={post?.href}
             className='group inline-flex items-center text-sm font-bold text-gray-800 dark:text-white accent-hover dark:accent-hover transition-colors'
           >
             閱讀全文
             <span className='ml-1 transform group-hover:translate-x-1 transition-transform'>→</span>
           </SmartLink>
        </div>

      </div>
    </article>
  )
}
