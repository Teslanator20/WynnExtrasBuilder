import { useRef, useState, useEffect } from 'react'
import { useTheme } from '../../hooks/useTheme'
import { Link } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import { FeatureSection } from './FeatureSection'
import { AnimatedBackground } from './AnimatedBackground'
import { GlowOrb } from './GlowOrb'
import { fetchRaidPool } from '../../api/wynnExtrasApi'
import type { RaidType, RaidAspect } from '../../api/wynnExtrasApi'

const DARK_VIDEO_URL = 'https://res.cloudinary.com/diogd9uvq/video/upload/v1771800372/hero_dpbo16.mp4'
const LIGHT_VIDEO_URL = 'https://res.cloudinary.com/diogd9uvq/video/upload/v1771800386/light_hero_nrax8i.mp4'

const BOTTOM_STEPS = [
  {
    title: 'Open the Build Engine',
    desc: 'Configure 9 equipment slots with real-time damage and EHP calculations.',
  },
  {
    title: 'Import Any Build',
    desc: 'Paste any WynnBuilder URL to instantly load community builds.',
  },
  {
    title: 'Optimize Skill Points',
    desc: 'Slot 9 pieces and auto-assign skill points with one click.',
  },
  {
    title: 'Export & Share',
    desc: 'Generate a shareable URL or export crafted items as CR-hashes.',
  },
]

function BuilderMockup() {
  return (
    <img
      src="/screenshot-builder.png"
      alt="WynnExtras Builder"
      style={{ width: '100%', display: 'block', objectFit: 'cover', objectPosition: 'top left' }}
    />
  )
}

function CrafterMockup() {
  return (
    <img
      src="/screenshot-crafter.png"
      alt="WynnExtras Crafter"
      style={{ width: '100%', display: 'block', objectFit: 'cover', objectPosition: 'top left' }}
    />
  )
}

function AtlasMockup() {
  const items = [
    { name: 'Convergence', level: 104, rarity: 'Mythic', type: 'Spear', color: '#AA00AA' },
    { name: 'Labyrinth', level: 104, rarity: 'Mythic', type: 'Bow', color: '#AA00AA' },
    { name: 'Blunt Force', level: 105, rarity: 'Fabled', type: 'Spear', color: '#FF5555' },
    { name: 'Breakthrough', level: 105, rarity: 'Fabled', type: 'Bracelet', color: '#FF5555' },
    { name: 'Adherence', level: 105, rarity: 'Legendary', type: 'Chestplate', color: '#55FFFF' },
  ]
  return (
    <div style={{ padding: '28px 24px', minHeight: 320 }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <div style={{ flex: 1, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '8px 12px', color: 'rgba(255,255,255,0.4)', fontSize: 12 }}>
          Search items...
        </div>
        <div style={{ background: 'rgba(124,92,255,0.15)', border: '1px solid rgba(124,92,255,0.3)', borderRadius: 8, padding: '8px 12px', color: '#7c5cff', fontSize: 12 }}>
          Filter
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((item, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'rgba(255,255,255,0.03)', borderRadius: 8, padding: '10px 12px', borderLeft: `3px solid ${item.color}` }}>
            <div style={{ flex: 1 }}>
              <div style={{ color: item.color, fontSize: 12, fontWeight: 600 }}>{item.name}</div>
              <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 10, marginTop: 1 }}>Lv {item.level} · {item.type} · {item.rarity}</div>
            </div>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
          </div>
        ))}
      </div>
    </div>
  )
}

const PROFILE_RAIDS = [
  { short: 'NOTG', count: 842 },
  { short: 'NOL',  count: 614 },
  { short: 'TNA',  count: 519 },
  { short: 'TCC',  count: 731 },
]
const RAID_COLORS: Record<string, string> = {
  NOTG: '#AA00AA', NOL: '#55FFFF', TNA: '#FF5555', TCC: '#FFAA00',
}

function ProfileMockup() {
  const [view, setView] = useState<'ingame' | 'web'>('ingame')
  const tabs = ['Overview', 'Raids', 'Dungeons', 'Skills', 'Aspects']

  return (
    <div>
      {/* Toggle */}
      <div style={{ display: 'flex', gap: 0, padding: '10px 12px 0', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        {(['ingame', 'web'] as const).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            style={{
              padding: '6px 14px',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              border: 'none',
              background: 'none',
              color: view === v ? '#7c5cff' : 'rgba(255,255,255,0.35)',
              borderBottom: view === v ? '2px solid #7c5cff' : '2px solid transparent',
              transition: 'all 0.15s',
            }}
          >
            {v === 'web' ? 'Web' : 'In-Game'}
          </button>
        ))}
      </div>

      {view === 'ingame' ? (
        <img
          src="/profileviewer.png"
          alt="WynnPalace Profile Viewer"
          style={{ width: '100%', display: 'block', objectFit: 'cover', objectPosition: 'top left' }}
        />
      ) : (
        <div>
          <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            {tabs.map((tab, i) => (
              <div key={tab} style={{
                padding: '12px 16px',
                fontSize: 11,
                color: i === 0 ? '#7c5cff' : 'rgba(255,255,255,0.35)',
                borderBottom: i === 0 ? '2px solid #7c5cff' : 'none',
              }}>
                {tab}
              </div>
            ))}
          </div>
          <div style={{ padding: '20px 24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
              <img
                src="/teslanator.png"
                alt="Teslanator"
                width={44}
                height={44}
                style={{ borderRadius: 6, imageRendering: 'pixelated', flexShrink: 0, background: 'rgba(255,255,255,0.05)' }}
              />
              <div>
                <div style={{ color: '#fff', fontWeight: 700, fontSize: 14 }}>Teslanator</div>
                <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>2,840h playtime</div>
              </div>
            </div>
            <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>
              Raid Completions
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {PROFILE_RAIDS.map(({ short, count }) => {
                const color = RAID_COLORS[short]
                return (
                  <div key={short} style={{ background: `${color}0d`, border: `1px solid ${color}28`, borderRadius: 10, padding: '10px 8px', textAlign: 'center' }}>
                    <div style={{ color, fontSize: 16, fontWeight: 700 }}>{count}</div>
                    <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 10, marginTop: 3 }}>{short}</div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const RAID_TABS: { id: RaidType; label: string }[] = [
  { id: 'NOTG', label: 'NOTG' },
  { id: 'NOL', label: 'NOL' },
  { id: 'TCC', label: 'TCC' },
  { id: 'TNA', label: 'TNA' },
]
const RARITY_COLORS: Record<string, string> = {
  Mythic: '#AA00AA',
  Fabled: '#FF5555',
  Legendary: '#55FFFF',
}
const RARITY_ORDER = ['Mythic', 'Fabled', 'Legendary']

function LootPoolMockup() {
  const [activeRaid, setActiveRaid] = useState<RaidType>('NOTG')
  const [aspects, setAspects] = useState<RaidAspect[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    setLoading(true)
    setError(false)
    fetchRaidPool(activeRaid)
      .then(data => {
        const sorted = [...(data.aspects ?? [])].sort(
          (a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity)
        )
        setAspects(sorted)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [activeRaid])

  return (
    <div style={{ padding: '24px', minHeight: 360 }}>
      {/* Raid tabs */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
        {RAID_TABS.map(r => (
          <button
            key={r.id}
            onClick={() => setActiveRaid(r.id)}
            style={{
              padding: '5px 12px',
              borderRadius: 8,
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              border: 'none',
              transition: 'all 0.15s',
              ...(activeRaid === r.id
                ? { background: 'rgba(176,38,255,0.2)', color: '#fff', outline: '1px solid rgba(176,38,255,0.5)' }
                : { background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.4)' }),
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Aspect list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
        {loading && Array.from({ length: 6 }).map((_, i) => (
          <div key={i} style={{ height: 36, background: 'rgba(255,255,255,0.04)', borderRadius: 8, animation: 'pulse 1.5s ease-in-out infinite' }} />
        ))}

        {error && (
          <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 12, textAlign: 'center', padding: '24px 0' }}>
            Could not load pool data
          </div>
        )}

        {!loading && !error && aspects.map((asp) => {
          const color = RARITY_COLORS[asp.rarity] ?? '#AAAAAA'
          return (
            <div
              key={asp.name}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: 'rgba(255,255,255,0.03)',
                borderRadius: 8,
                padding: '8px 10px',
                borderLeft: `3px solid ${color}55`,
              }}
            >
              <span style={{ flex: 1, color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {asp.name}
              </span>
              <span style={{ color, fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', flexShrink: 0 }}>
                {asp.rarity}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const CLASS_COLORS: Record<string, string> = {
  Warrior: '#FF5555',
  Archer: '#55FF55',
  Mage: '#55AAFF',
  Assassin: '#FF55FF',
  Shaman: '#FFAA00',
}

function LibraryMockup() {
  const builds = [
    { name: 'Divzer Crafted', class: 'Archer', level: 106, ago: '2h ago' },
    { name: 'War Guardian', class: 'Warrior', level: 106, ago: '1d ago' },
    { name: 'Warpcanist', class: 'Mage', level: 106, ago: '3d ago' },
    { name: 'lootrun Idol', class: 'Warrior', level: 106, ago: '5d ago' },
  ]
  const tabs = ['Builds', 'Items', 'Recipes']

  return (
    <div style={{ minHeight: 320 }}>
      {/* Tab bar */}
      <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        {tabs.map((tab, i) => (
          <div key={tab} style={{
            padding: '11px 18px',
            fontSize: 12,
            fontWeight: i === 0 ? 600 : 400,
            color: i === 0 ? '#fff' : 'rgba(255,255,255,0.35)',
            borderBottom: i === 0 ? '2px solid #7c5cff' : 'none',
          }}>
            {tab}
          </div>
        ))}
      </div>

      {/* Search bar */}
      <div style={{ padding: '12px 16px 8px' }}>
        <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8, padding: '7px 12px', color: 'rgba(255,255,255,0.3)', fontSize: 12 }}>
          Filter builds…
        </div>
      </div>

      {/* Build list */}
      <div style={{ padding: '4px 16px 16px', display: 'flex', flexDirection: 'column', gap: 7 }}>
        {builds.map((b) => {
          const color = CLASS_COLORS[b.class]
          return (
            <div key={b.name} style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, padding: '9px 12px' }}>
              <div style={{ width: 30, height: 30, borderRadius: 7, background: `${color}18`, border: `1px solid ${color}33`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <span style={{ color, fontSize: 10, fontWeight: 700 }}>{b.class[0]}</span>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: '#fff', fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</div>
                <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 10, marginTop: 2 }}>Lv. {b.level} · {b.class} · {b.ago}</div>
              </div>
              <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                <div style={{ background: 'rgba(124,92,255,0.15)', border: '1px solid rgba(124,92,255,0.3)', color: '#a78bfa', fontSize: 10, fontWeight: 600, borderRadius: 6, padding: '4px 9px' }}>Load</div>
                <div style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.4)', fontSize: 10, borderRadius: 6, padding: '4px 9px' }}>Share</div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const FEATURE_SECTIONS = [
  {
    label: 'Core Engine',
    title: 'Every Variable. Optimized.',
    subtitle:
      'The flagship build engine computes real-time damage output, effective HP, spell costs, and skill allocation across 9 equipment slots. Plan your build in the browser — then import it directly into WynnExtras in-game.',
    ctaText: 'Open Builder',
    ctaLink: '/builder',
    reverse: false,
    mockup: <BuilderMockup />,
  },
  {
    label: 'Precision Crafting',
    title: 'Simulate Before You Craft.',
    subtitle:
      'Model crafted items across all 8 professions before committing a single material. Select ingredients, set tiers, and export WynnBuilder-compatible CR-hashes — fully compatible with WynnExtras\'s in-game crafting helper.',
    ctaText: 'Open Crafter',
    ctaLink: '/crafter',
    reverse: true,
    dimBg: true,
    mockup: <CrafterMockup />,
  },
  {
    label: 'Build Library',
    title: 'Save Every Build That Matters.',
    subtitle:
      'Star any build, item, or crafting recipe to save it permanently. Load builds back into the builder in one click, share them via URL, or pick up a crafted item right where you left off.',
    ctaText: 'Open Library',
    ctaLink: '/library',
    reverse: false,
    mockup: <LibraryMockup />,
  },
  {
    label: 'Live Sync',
    title: 'Full Player Intelligence.',
    subtitle:
      'Pull live player performance data across 7 analysis tabs — raids, rankings, dungeons, professions, and aspects — synchronized in real time from Wynncraft\'s official API. Everything WynnExtras\'s /pv command shows, and then some.',
    ctaText: 'View Profile',
    ctaLink: '/profile',
    secondCtaText: 'Download Mod',
    secondCtaHref: 'https://modrinth.com/mod/wynnextras',
    reverse: true,
    dimBg: true,
    mockup: <ProfileMockup />,
  },
  {
    label: 'Data Intelligence',
    title: 'Dissect 4,000+ Items.',
    subtitle:
      'Filter the complete Wynncraft item database with precision-level control — by stat threshold, rarity, class, or level range. Equip any item directly into your active build and watch the numbers update in real time.',
    ctaText: 'Open Atlas',
    ctaLink: '/atlas',
    reverse: false,
    mockup: <AtlasMockup />,
  },
  {
    label: 'Performance Tracking',
    title: 'Track Every Weekly Lootpool.',
    subtitle:
      'Monitor this week\'s raid aspect pools, loot run item pools, and daily gambit status from one interface. Link your account for personalized aspect scoring and tier progress — synced with WynnExtras\'s raid tracker.',
    ctaText: 'View Lootpools',
    ctaLink: '/lootpool',
    reverse: true,
    mockup: <LootPoolMockup />,
  },
]

function FinalCTA() {
  return (
    <section
      style={{
        position: 'relative',
        zIndex: 1,
        padding: '160px 32px',
        textAlign: 'center',
        overflow: 'hidden',
      }}
    >
      {/* Radial glow */}
      <div
        className="final-cta-glow"
        style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(124,92,255,0.18) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 800, margin: '0 auto' }}>
        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.65 }}
          className="final-cta-heading font-bold"
          style={{ fontSize: 'clamp(2.5rem, 6vw, 4.5rem)', lineHeight: 1.1, marginBottom: 24 }}
        >
          Your Competitive Edge
          <br />
          <span
            style={{
              backgroundImage: 'linear-gradient(135deg, #7c5cff, #5caeff)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            Starts Here.
          </span>
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="final-cta-body"
          style={{ fontSize: '1.1rem', lineHeight: 1.7, marginBottom: 48 }}
        >
          The WynnExtras web platform and the WynnExtras mod form a complete performance system — engineered for players who optimize, not just play.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.5, delay: 0.25 }}
          style={{ display: 'flex', gap: 16, justifyContent: 'center', flexWrap: 'wrap' }}
        >
          <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.2 }}>
            <a
              href="https://modrinth.com/mod/wynnextras"
              className="final-cta-dl-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 600,
                fontSize: '0.9rem',
                borderRadius: 9999,
                padding: '13px 28px',
                textDecoration: 'none',
              }}
            >
              Download WynnExtras
            </a>
          </motion.div>

          <motion.div
            whileHover={{ y: -3, boxShadow: '0 0 36px rgba(124,92,255,0.35)' }}
            transition={{ duration: 0.2 }}
          >
            <Link
              to="/builder"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: 'linear-gradient(135deg, #7c5cff, #5caeff)',
                color: '#fff',
                fontWeight: 600,
                fontSize: '0.9rem',
                borderRadius: 9999,
                padding: '13px 28px',
                textDecoration: 'none',
              }}
            >
              Open Platform
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}

export function LandingPage() {
  const heroRef = useRef<HTMLDivElement>(null)
  const featuresRef = useRef<HTMLDivElement>(null)
  const { theme: _theme } = useTheme()
  const [videoTheme, setVideoTheme] = useState<'dark' | 'light'>(() =>
    (document.documentElement.dataset.theme as 'dark' | 'light') || 'dark'
  )

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setVideoTheme((document.documentElement.dataset.theme as 'dark' | 'light') || 'dark')
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })

  const videoY = useTransform(scrollYProgress, [0, 1], ['0%', '-25%'])
  const heroContentY = useTransform(scrollYProgress, [0, 1], ['0%', '-12%'])
  const heroOpacity = useTransform(scrollYProgress, [0, 0.55], [1, 0])

  function scrollToFeatures() {
    featuresRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="landing-bg">
      {/* ── Hero Section ── */}
      <section
        ref={heroRef}
        className="-mt-16 min-h-screen relative overflow-hidden"
      >
        {/* Background video with parallax — both always mounted so there's no restart on theme switch */}
        <motion.div
          className="absolute inset-x-0 top-0 z-0"
          style={{ y: videoY, height: '140%' }}
        >
          <video
            autoPlay loop muted playsInline
            className="absolute inset-0 w-full h-full object-cover object-left-top"
            style={{ opacity: videoTheme === 'dark' ? 1 : 0, transition: 'opacity 600ms ease' }}
            src={DARK_VIDEO_URL}
          />
          <video
            autoPlay loop muted playsInline
            className="absolute inset-0 w-full h-full object-cover object-left-top"
            style={{ opacity: videoTheme === 'light' ? 1 : 0, transition: 'opacity 600ms ease' }}
            src={LIGHT_VIDEO_URL}
          />
        </motion.div>

        {/* Gradient overlays */}
        <div className="hero-gradient-v absolute inset-0 z-[1] pointer-events-none" />
        <div className="hero-gradient-h absolute inset-0 z-[1] pointer-events-none" />

        {/* Hero Content — centered, fades out on scroll */}
        <motion.div
          className="relative z-10 flex flex-col items-center justify-center min-h-screen text-center px-6 pt-16 pb-52"
          style={{ y: heroContentY, opacity: heroOpacity }}
        >
          {/* Download WynnExtras button */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            whileHover={{ scale: 1.04 }}
            className="mb-8"
          >
            <a
              href="https://modrinth.com/mod/wynnextras"
              target="_blank"
              rel="noopener noreferrer"
              className="hero-dl-badge inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-white text-xs font-medium no-underline transition-all duration-200 hover:bg-white/15 hover:border-white/30"
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.8 }}>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download WynnExtras
            </a>
          </motion.div>

          {/* Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-6xl md:text-8xl lg:text-[100px] font-bold tracking-tight hero-headline leading-[1.05] max-w-5xl"
          >
            The Architecture
            <br />
            <span
              className="text-transparent bg-clip-text"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #7c5cff, #5caeff)',
              }}
            >
              of Wynning.
            </span>
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.2 }}
            className="text-lg md:text-xl hero-subtitle max-w-xl mt-6 leading-relaxed"
          >
            The performance companion for WynnExtras. Precision build calculations, live data intelligence, and seamless mod integration — engineered for serious play.
          </motion.p>

          {/* CTA */}
          <motion.button
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            onClick={scrollToFeatures}
            className="mt-10 inline-flex items-center gap-2.5 hero-cta-btn font-semibold text-base px-8 py-3.5 rounded-full transition-all duration-200 hover:scale-105 cursor-pointer select-none"
            style={{
              boxShadow: '0 0 0 0 rgba(255,255,255,0)',
            }}
            whileHover={{ boxShadow: '0 0 40px 4px rgba(255,255,255,0.25)' }}
          >
            Explore the Platform
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </motion.button>
        </motion.div>

        {/* Bottom Features Grid — floating card */}
        <div className="absolute bottom-0 left-0 right-0 z-20 px-4 pb-4">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="hero-bottom-card max-w-6xl mx-auto rounded-2xl border border-white/10 p-5 md:p-6"
          >
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5 md:gap-6">
              {BOTTOM_STEPS.map((step, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="hero-step-num w-5 h-5 rounded-full border text-[10px] flex items-center justify-center font-bold shrink-0">
                      {i + 1}
                    </span>
                    <span className="hero-step-title text-[11px] font-semibold leading-tight">
                      {step.title}
                    </span>
                  </div>
                  <p className="hero-step-desc text-[11px] leading-relaxed pl-7">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Feature Sections ── */}
      <div ref={featuresRef} className="features-section-bg">
        <AnimatedBackground />

        {FEATURE_SECTIONS.map((section, i) => (
          <div key={section.label} style={{ position: 'relative' }}>
            {i === 0 && <GlowOrb x="80%" y="10%" size={700} color="rgba(124,92,255,0.12)" />}
            {i === 2 && <GlowOrb x="-10%" y="30%" size={600} color="rgba(92,174,255,0.10)" />}
            {i === 4 && <GlowOrb x="70%" y="20%" size={600} color="rgba(124,92,255,0.10)" />}
            <FeatureSection
              label={section.label}
              title={section.title}
              subtitle={section.subtitle}
              ctaText={section.ctaText}
              ctaLink={section.ctaLink}
              secondCtaText={section.secondCtaText}
              secondCtaHref={section.secondCtaHref}
              reverse={section.reverse}
              dimBg={section.dimBg}
              mockup={section.mockup}
            />
          </div>
        ))}

        <FinalCTA />
      </div>
    </div>
  )
}
