import LazyImage from '@/components/LazyImage'
import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'

/**
 * 結尾卡：文章底部的兩個邀請，請喝咖啡（順便點菜）與訂閱電子報
 * 樣式在 public/css/custom.css 的 15.5
 * @returns {JSX.Element}
 */
export default function RewardCard() {
  const { siteInfo } = useGlobal()
  const supportLink =
    siteConfig('CONTACT_PORTALY_SUPPORT') ||
    'https://portaly.cc/gyozalab/support'
  const newsletterLink = siteConfig('CONTACT_NEWSLETTER')

  return (
    <section className='reward-card'>
      {siteInfo?.icon && (
        <LazyImage
          src={siteInfo.icon}
          alt=''
          className='reward-card-face'
          width={58}
          height={58}
          imageMaxWidth={192}
          sizes='58px'
        />
      )}
      <h3 className='reward-card-title'>
        <span>這篇有幫上忙嗎？</span>
      </h3>
      <div className='reward-card-options'>
        <div className='reward-card-option'>
          <div className='reward-card-name'>請煎餃喝杯咖啡</div>
          <p className='reward-card-desc'>
            付款時可以留言點菜，
            <br />
            告訴我下一篇想看什麼。
          </p>
          <a
            href={supportLink}
            target='_blank'
            rel='noreferrer'
            className='reward-card-btn is-primary'>
            請客，順便點菜
          </a>
        </div>
        {newsletterLink && (
          <div className='reward-card-option'>
            <div className='reward-card-name'>新文章寄給你</div>
            <p className='reward-card-desc'>
              留個信箱，新的實驗筆記
              <br />
              直接寄給你，不用自己回來找。
            </p>
            <a
              href={newsletterLink}
              target='_blank'
              rel='noreferrer'
              className='reward-card-btn'>
              訂閱電子報
            </a>
          </div>
        )}
      </div>
    </section>
  )
}
