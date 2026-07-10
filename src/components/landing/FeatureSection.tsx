import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'

interface FeatureSectionProps {
  label?: string
  title: string
  subtitle: string
  ctaText: string
  ctaLink: string
  secondCtaText?: string
  secondCtaHref?: string
  reverse?: boolean
  accentColor?: string
  mockup: React.ReactNode
  dimBg?: boolean
}

export function FeatureSection({
  label,
  title,
  subtitle,
  ctaText,
  ctaLink,
  secondCtaText,
  secondCtaHref,
  reverse = false,
  accentColor = '#34D399',
  mockup,
  dimBg = false,
}: FeatureSectionProps) {
  return (
    <section
      className={dimBg ? 'feature-dim-bg' : undefined}
      style={{
        position: 'relative',
        zIndex: 1,
        background: dimBg ? 'var(--color-surface)' : 'transparent',
      }}
    >
      <div
        className={[
          'max-w-[1600px] mx-auto px-4 md:px-8 py-20 md:py-36 grid grid-cols-1 items-center gap-12 lg:gap-24',
          reverse ? 'lg:grid-cols-[1.5fr_1fr]' : 'lg:grid-cols-[1fr_1.5fr]',
        ].join(' ')}
      >
        {/* Text column */}
        <div className={reverse ? 'lg:order-2' : 'lg:order-1'}>
          {label && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-80px' }}
              transition={{ duration: 0.55 }}
              style={{
                fontSize: 11,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: accentColor,
                border: `1px solid ${accentColor}33`,
                borderRadius: 9999,
                padding: '4px 12px',
                display: 'inline-block',
                marginBottom: 20,
              }}
            >
              {label}
            </motion.div>
          )}

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="feature-heading font-serif font-semibold leading-tight"
            style={{ fontSize: 'clamp(2rem, 3.5vw, 3rem)', marginBottom: 20 }}
          >
            {title}
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.55, delay: 0.2 }}
            className="feature-body leading-relaxed"
            style={{ fontSize: '1.05rem', marginBottom: 36, maxWidth: '58ch' }}
          >
            {subtitle}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.55, delay: 0.3 }}
            style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
          >
            <motion.div
              whileHover={{ y: -3, boxShadow: '0 14px 36px rgba(0, 0, 0, 0.4)' }}
              transition={{ duration: 0.2 }}
              style={{ display: 'inline-block', borderRadius: 9999 }}
            >
              <Link
                to={ctaLink}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'var(--color-accent)',
                  color: 'var(--color-on-accent)',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  borderRadius: 9999,
                  padding: '12px 28px',
                  textDecoration: 'none',
                }}
              >
                {ctaText}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </Link>
            </motion.div>
            {secondCtaText && secondCtaHref && (
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ duration: 0.2 }}
                style={{ display: 'inline-block', borderRadius: 9999 }}
              >
                <a
                  href={secondCtaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    background: 'transparent',
                    border: '1px solid var(--color-border-strong)',
                    color: 'var(--color-text-primary)',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    borderRadius: 9999,
                    padding: '12px 28px',
                    textDecoration: 'none',
                  }}
                >
                  {secondCtaText}
                </a>
              </motion.div>
            )}
          </motion.div>
        </div>

        {/* Mockup column */}
        <div className={reverse ? 'lg:order-1' : 'lg:order-2'}>
          <motion.div
            initial={{ opacity: 0, rotate: 2, y: 24 }}
            whileInView={{ opacity: 1, rotate: 2, y: 0 }}
            whileHover={{ rotate: 0, y: -8, scale: 1.015 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.75, ease: [0.25, 0.1, 0.25, 1] }}
            className="feature-mockup-card"
            style={{
              borderRadius: 16,
              overflow: 'hidden',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.35)',
              transformOrigin: 'center',
            }}
          >
            {mockup}
          </motion.div>
        </div>
      </div>
    </section>
  )
}
