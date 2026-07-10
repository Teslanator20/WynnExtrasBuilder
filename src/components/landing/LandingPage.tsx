import { useRef, useState, useEffect, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import { FeatureSection } from './FeatureSection'
import { AnimatedBackground } from './AnimatedBackground'
import { GlowOrb } from './GlowOrb'
import { fetchRaidPool } from '../../api/wynnExtrasApi'
import { useDataStore } from '../../store/dataStore'
import { ClassIcon } from '../ui/ClassIcon'
import type { ClassType } from '../../data/items'
import type { RaidType, RaidAspect } from '../../api/wynnExtrasApi'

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
        <div style={{ flex: 1, background: 'var(--color-surface-light)', border: '1px solid var(--color-surface-hover)', borderRadius: 8, padding: '8px 12px', color: 'var(--color-text-muted)', fontSize: 12 }}>
          Search items...
        </div>
        <div style={{ background: 'var(--color-surface-light)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '8px 12px', color: 'var(--color-text-secondary)', fontSize: 12 }}>
          Filter
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((item, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--color-surface)', borderRadius: 8, padding: '10px 12px', border: `1px solid ${item.color}33` }}>
            <div style={{ flex: 1 }}>
              <div style={{ color: item.color, fontSize: 12, fontWeight: 600 }}>{item.name}</div>
              <div style={{ color: 'var(--color-text-muted)', fontSize: 10, marginTop: 1 }}>Lv {item.level} · {item.type} · {item.rarity}</div>
            </div>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--color-text-dim)" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
          </div>
        ))}
      </div>
    </div>
  )
}

function ProfileMockup() {
  const [view, setView] = useState<'ingame' | 'web'>('ingame')
  return (
    <div style={{ position: 'relative' }}>
      <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 10, display: 'flex', gap: 4 }}>
        {(['ingame', 'web'] as const).map(v => (
          <button key={v} onClick={() => setView(v)} style={{
            padding: '3px 8px', fontSize: 10, borderRadius: 6, cursor: 'pointer',
            background: view === v ? 'rgba(52, 211, 153, 0.18)' : 'rgba(0,0,0,0.5)',
            border: `1px solid ${view === v ? 'rgba(52, 211, 153, 0.45)' : 'var(--color-border)'}`,
            color: view === v ? '#6EE7B7' : 'var(--color-text-muted)',
          }}>
            {v === 'ingame' ? 'In-Game' : 'Web'}
          </button>
        ))}
      </div>
      {view === 'ingame' ? (
        <img
          src="/profileviewer.png"
          alt="WynnExtras Profile Viewer"
          style={{ width: '100%', display: 'block', objectFit: 'cover', objectPosition: 'top left' }}
        />
      ) : (
        <div style={{ width: '100%', overflow: 'hidden' }}>
          <img
            src="/profileviewerweb.png"
            alt="WynnExtras Profile Viewer Web"
            style={{ width: '200%', display: 'block', zoom: 0.5 }}
          />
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
  const allAspects = useDataStore(s => s.aspects)
  const aspectClassByName = useMemo(() => {
    const map = new Map<string, string>()
    for (const aspect of allAspects) {
      map.set(aspect.name, aspect.class)
      map.set(aspect.name.toLowerCase(), aspect.class)
    }
    return map
  }, [allAspects])

  const loadRaidPool = useCallback((raid: RaidType) => {
    setLoading(true)
    setError(false)
    fetchRaidPool(raid)
      .then(data => {
        const sorted = [...(data.aspects ?? [])].sort(
          (a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity)
        )
        setAspects(sorted)
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    queueMicrotask(() => loadRaidPool(activeRaid))
  }, [activeRaid, loadRaidPool])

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
                ? { background: 'rgba(52, 211, 153, 0.18)', color: 'var(--color-text-primary)', outline: '1px solid rgba(52, 211, 153, 0.5)' }
                : { background: 'var(--color-surface)', color: 'var(--color-text-muted)' }),
            }}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Aspect list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto' }}>
        {loading && Array.from({ length: 6 }).map((_, i) => (
          <div key={i} style={{ height: 36, background: 'var(--color-surface)', borderRadius: 8, animation: 'pulse 1.5s ease-in-out infinite' }} />
        ))}

        {error && (
          <div style={{ color: 'var(--color-text-muted)', fontSize: 12, textAlign: 'center', padding: '24px 0' }}>
            Could not load pool data
          </div>
        )}

        {!loading && !error && aspects.map((asp) => {
          const color = RARITY_COLORS[asp.rarity] ?? '#AAAAAA'
          const classKey = (aspectClassByName.get(asp.name) ?? aspectClassByName.get(asp.name.toLowerCase()))?.toLowerCase() as ClassType | undefined
          return (
            <div
              key={asp.name}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: 'var(--color-surface)',
                borderRadius: 8,
                padding: '8px 10px',
                border: `1px solid ${color}30`,
              }}
            >
              {classKey && <ClassIcon classType={classKey} size={16} />}
              <span style={{ flex: 1, color: 'var(--color-text-primary)', fontSize: 11, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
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

const FEATURE_SECTIONS = [
  {
    title: 'Plan builds in your browser.',
    subtitle:
      'Fill the equipment slots to get real-time damage, EHP and spell cost calculations. Automatically evaluates skill point requirements and allows for quick Auto-assigns. Supports importing WynnBuilder builds with a single click.',
    ctaText: 'Open Builder',
    ctaLink: '/builder',
    reverse: false,
    mockup: <BuilderMockup />,
  },
  {
    title: 'Simulate crafted items.',
    subtitle:
      'Pick ingredients, set tiers, and see the result without needing to spend any materials. Copy the simulated item directly into the builder to see how it interacts with the rest of your build.',
    ctaText: 'Open Crafter',
    ctaLink: '/crafter',
    reverse: true,
    dimBg: true,
    mockup: <CrafterMockup />,
  },
]

function BentoCell({
  to,
  title,
  desc,
  media,
  wide,
}: {
  to: string
  title: string
  desc: string
  media: React.ReactNode
  wide?: boolean
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -6 }}
      className={wide ? 'lg:col-span-2' : undefined}
      style={{ borderRadius: 16 }}
    >
      <Link
        to={to}
        className="group flex flex-col h-full no-underline overflow-hidden"
        style={{
          borderRadius: 16,
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
      >
        <div style={{ height: 280, overflow: 'hidden' }}>{media}</div>
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <div>
            <div className="text-text-primary font-semibold text-base">{title}</div>
            <div className="text-text-secondary text-sm mt-0.5">{desc}</div>
          </div>
          <svg
            className="shrink-0 text-text-muted transition-transform duration-200 group-hover:translate-x-1"
            width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </div>
      </Link>
    </motion.div>
  )
}

function BentoSection() {
  return (
    <section className="relative z-[1] max-w-[1600px] mx-auto px-4 md:px-8 py-20 md:py-32">
      <motion.h2
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.55 }}
        className="feature-heading font-serif font-semibold leading-tight"
        style={{ fontSize: 'clamp(2rem, 3.5vw, 3rem)', marginBottom: 12 }}
      >
        More than a builder.
      </motion.h2>
      <motion.p
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.55, delay: 0.1 }}
        className="feature-body leading-relaxed"
        style={{ fontSize: '1.05rem', marginBottom: 40, maxWidth: '58ch' }}
      >
        Everything around your build lives here too.
      </motion.p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <BentoCell
          to="/library"
          title="Library"
          desc="Save builds, items, and recipes. Load or share them in one click."
          wide
          media={<img src="/library.png" alt="WynnExtras Library" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top left', display: 'block' }} />}
        />
        <BentoCell
          to="/atlas"
          title="Item Database"
          desc="5,000+ items, filterable by stat, rarity, class, and level."
          media={<AtlasMockup />}
        />
        <BentoCell
          to="/lootpool"
          title="Loot Pool"
          desc="Weekly raid and lootrun pools with personal aspect tracking."
          media={<LootPoolMockup />}
        />
        <BentoCell
          to="/browse"
          title="Browse"
          desc="Community builds and crafts, filterable by class and archetype."
          wide
          media={<img src="/browser.png" alt="WynnExtras Browse" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top left', display: 'block' }} />}
        />
      </div>
    </section>
  )
}

function ProfileSection() {
  return (
    <section className="relative z-[1] max-w-[1200px] mx-auto px-4 md:px-8 py-20 md:py-32">
      <motion.h2
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.55 }}
        className="feature-heading font-serif font-semibold leading-tight"
        style={{ fontSize: 'clamp(2rem, 3.5vw, 3rem)', marginBottom: 12 }}
      >
        Look up any player.
      </motion.h2>
      <motion.p
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.55, delay: 0.1 }}
        className="feature-body leading-relaxed"
        style={{ fontSize: '1.05rem', marginBottom: 36, maxWidth: '58ch' }}
      >
        Stats, raid completions, professions and aspects across 9 tabs. Same data as the in-game /pv command, accessible from anywhere.
      </motion.p>
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="feature-mockup-card"
        style={{ borderRadius: 16, overflow: 'hidden', boxShadow: '0 20px 60px rgba(0, 0, 0, 0.35)' }}
      >
        <ProfileMockup />
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-80px' }}
        transition={{ duration: 0.5, delay: 0.15 }}
        style={{ marginTop: 28 }}
      >
        <Link
          to="/profile"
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
          View Profile
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </Link>
      </motion.div>
    </section>
  )
}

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
          background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(5, 150, 105, 0.13) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 680, margin: '0 auto' }}>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.5 }}
          style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--color-accent)', marginBottom: 16 }}
        >
          The mod
        </motion.p>

        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.65, delay: 0.05 }}
          className="final-cta-heading font-serif font-semibold"
          style={{ fontSize: 'clamp(2rem, 5vw, 3.5rem)', lineHeight: 1.15, marginBottom: 20 }}
        >
          Everything you love, <span style={{ color: 'var(--color-accent)', fontStyle: 'italic' }}>now in-game.</span>
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="final-cta-body"
          style={{ fontSize: '1rem', lineHeight: 1.75, marginBottom: 48, color: 'var(--color-text-secondary)' }}
        >
          The WynnExtras mod brings this entire site into the game, plus a bank overlay, raid tools, waypoints, and plenty of quality-of-life features.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.5, delay: 0.25 }}
          style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}
        >
          <motion.div whileHover={{ y: -3, boxShadow: '0 14px 36px rgba(0, 0, 0, 0.4)' }} transition={{ duration: 0.2 }} style={{ borderRadius: 9999 }}>
            <a
              href="https://modrinth.com/mod/wynnextras"
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'var(--color-accent)', color: 'var(--color-on-accent)', fontWeight: 600, fontSize: '0.9rem', borderRadius: 9999, padding: '13px 28px', textDecoration: 'none' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download the mod
            </a>
          </motion.div>

          <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.2 }} style={{ borderRadius: 9999 }}>
            <a
              href="https://discord.gg/jfe2c8S9z8"
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'transparent', border: '1px solid var(--color-border-strong)', color: 'var(--color-text-primary)', fontWeight: 600, fontSize: '0.9rem', borderRadius: 9999, padding: '13px 28px', textDecoration: 'none' }}
            >
              Join the Discord
            </a>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}

export function LandingPage() {
  const heroRef = useRef<HTMLDivElement>(null)
  const featuresRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })

  const videoY = useTransform(scrollYProgress, [0, 1], ['0%', '-25%'])
  const heroContentY = useTransform(scrollYProgress, [0, 1], ['0%', '-12%'])
  const heroOpacity = useTransform(scrollYProgress, [0, 0.55], [1, 0])

  return (
    <div className="landing-bg">
      {/* ── Hero Section ── */}
      <section
        ref={heroRef}
        className="-mt-16 min-h-screen relative overflow-hidden landing-hero-bg"
      >
        {/* Hearth atmosphere: slow drifting light field with scroll parallax */}
        <motion.div className="absolute inset-0 z-0 pointer-events-none" style={{ y: videoY }}>
          <div className="hero-glow hero-glow-a" />
          <div className="hero-glow hero-glow-b" />
          <div className="hero-glow hero-glow-c" />
        </motion.div>
        {/* Fine grain against gradient banding */}
        <div className="hero-noise absolute inset-0 z-[1] pointer-events-none" />
        {/* Fade into the page background */}
        <div
          className="absolute inset-x-0 bottom-0 h-48 z-[1] pointer-events-none"
          style={{ background: 'linear-gradient(to bottom, transparent, #131110)' }}
        />

        {/* Hero Content — left-aligned split over the video, fades out on scroll */}
        <motion.div
          className="relative z-10 flex min-h-[100dvh] items-center"
          style={{ y: heroContentY, opacity: heroOpacity }}
        >
          <div className="max-w-[1600px] w-full mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-14 items-center pt-24 pb-16 lg:py-0">
            <div className="max-w-2xl">
              <motion.h1
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="text-6xl md:text-7xl lg:text-8xl font-serif font-semibold tracking-tight hero-headline leading-[1.02]"
              >
                The key to
                <br />
                <span style={{ color: 'var(--color-accent)', fontStyle: 'italic' }}>Wynning.</span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.2 }}
                className="text-lg md:text-xl hero-subtitle max-w-xl mt-6 leading-relaxed"
              >
                Build planner, damage calculator, crafting simulator and weekly loot pools for Wynncraft. Free, in your browser.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.3 }}
                className="mt-10 flex items-center gap-3 flex-wrap"
              >
                <motion.div whileHover={{ y: -3, boxShadow: '0 14px 36px rgba(0, 0, 0, 0.4)' }} transition={{ duration: 0.2 }} style={{ borderRadius: 9999 }}>
                  <Link
                    to="/builder"
                    className="inline-flex items-center gap-2 font-semibold text-base px-8 py-3.5 rounded-full no-underline select-none"
                    style={{ background: 'var(--color-accent)', color: 'var(--color-on-accent)' }}
                  >
                    Open Builder
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </Link>
                </motion.div>
                <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.2 }} style={{ borderRadius: 9999 }}>
                  <a
                    href="https://modrinth.com/mod/wynnextras"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 font-semibold text-base px-8 py-3.5 rounded-full no-underline select-none backdrop-blur-md"
                    style={{ background: 'rgba(19, 17, 16, 0.5)', border: '1px solid rgba(255, 255, 255, 0.25)', color: '#fff' }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                    Download the mod
                  </a>
                </motion.div>
              </motion.div>
            </div>

            {/* Product visual: the real builder, angled in a framed panel */}
            <motion.div
              initial={{ opacity: 0, y: 48 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
              style={{ perspective: 1400 }}
            >
              <motion.div
                style={{ rotateY: -7, rotateX: 3, transformStyle: 'preserve-3d' }}
                whileHover={{ rotateY: -2, rotateX: 1, y: -6 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-2xl"
              >
                <div
                  className="rounded-2xl overflow-hidden"
                  style={{
                    border: '1px solid rgba(237, 230, 220, 0.14)',
                    background: '#181512',
                    boxShadow:
                      '0 30px 90px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
                  }}
                >
                  <img
                    src="/screenshot-builder.png"
                    alt="The WynnExtras build planner"
                    style={{ width: '100%', display: 'block' }}
                    loading="eager"
                  />
                </div>
              </motion.div>
            </motion.div>
          </div>
        </motion.div>

      </section>

      {/* ── Feature Sections ── */}
      <div ref={featuresRef} className="features-section-bg">
        <AnimatedBackground />

        {FEATURE_SECTIONS.map((section, i) => (
          <div key={section.title} style={{ position: 'relative' }}>
            {i === 0 && <GlowOrb x="80%" y="10%" size={700} color="rgba(5, 150, 105, 0.08)" />}
            <FeatureSection
              title={section.title}
              subtitle={section.subtitle}
              ctaText={section.ctaText}
              ctaLink={section.ctaLink}
              reverse={section.reverse}
              dimBg={section.dimBg}
              mockup={section.mockup}
            />
          </div>
        ))}

        <div style={{ position: 'relative' }}>
          <GlowOrb x="-10%" y="30%" size={600} color="rgba(5, 150, 105, 0.07)" />
          <BentoSection />
        </div>

        <ProfileSection />

        <FinalCTA />
      </div>
    </div>
  )
}
