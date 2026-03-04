import { useRef, useState, useEffect, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import { FeatureSection } from './FeatureSection'
import { AnimatedBackground } from './AnimatedBackground'
import { GlowOrb } from './GlowOrb'
import { fetchRaidPool } from '../../api/wynnExtrasApi'
import { useDataStore } from '../../store/dataStore'
import { getAspectIconPath } from '../../utils/aspectIcons'
import type { RaidType, RaidAspect } from '../../api/wynnExtrasApi'

const DARK_VIDEO_URL = 'https://res.cloudinary.com/diogd9uvq/video/upload/v1771800372/hero_dpbo16.mp4'
const LIGHT_VIDEO_URL = 'https://res.cloudinary.com/diogd9uvq/video/upload/v1771800386/light_hero_nrax8i.mp4'

// Double-buffer crossfade loop: two video elements share the same src.
// When the playing video is FADE seconds from its end, the second starts from 0
// and fades in while the first fades out — hiding the seek-back freeze of native loop.
const LOOP_FADE = 1.2 // seconds of overlap

function SeamlessLoopVideo({ src, visible }: { src: string; visible: boolean }) {
  const refA = useRef<HTMLVideoElement>(null)
  const refB = useRef<HTMLVideoElement>(null)
  const [front, setFront] = useState<'a' | 'b'>('a')
  const [fading, setFading] = useState(false)

  useEffect(() => {
    const frontVid = (front === 'a' ? refA : refB).current
    const backVid  = (front === 'a' ? refB : refA).current
    if (!frontVid || !backVid || fading) return

    let triggered = false
    function onTimeUpdate() {
      if (triggered || !frontVid!.duration) return
      if (frontVid!.duration - frontVid!.currentTime <= LOOP_FADE) {
        triggered = true
        backVid!.currentTime = 0
        backVid!.play().catch(() => {})
        setFading(true)
        setTimeout(() => {
          frontVid!.pause()
          frontVid!.currentTime = 0
          setFront(f => f === 'a' ? 'b' : 'a')
          setFading(false)
        }, LOOP_FADE * 1000)
      }
    }

    frontVid.addEventListener('timeupdate', onTimeUpdate)
    return () => frontVid.removeEventListener('timeupdate', onTimeUpdate)
  }, [front, fading])

  // A is opaque when: (A is front AND not fading) OR (B is front AND fading — A is fading in)
  const aOpacity = ((front === 'a') !== fading) ? 1 : 0
  const bOpacity = 1 - aOpacity

  return (
    <div className="absolute inset-0" style={{ opacity: visible ? 1 : 0, transition: 'opacity 600ms ease' }}>
      <video ref={refA} autoPlay muted playsInline preload="auto" src={src}
        className="absolute inset-0 w-full h-full object-cover object-left-top"
        style={{ opacity: aOpacity, transition: `opacity ${LOOP_FADE}s ease` }}
      />
      <video ref={refB} muted playsInline preload="auto" src={src}
        className="absolute inset-0 w-full h-full object-cover object-left-top"
        style={{ opacity: bOpacity, transition: `opacity ${LOOP_FADE}s ease` }}
      />
    </div>
  )
}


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

function ProfileMockup() {
  const [view, setView] = useState<'ingame' | 'web'>('ingame')
  return (
    <div style={{ position: 'relative' }}>
      <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 10, display: 'flex', gap: 4 }}>
        {(['ingame', 'web'] as const).map(v => (
          <button key={v} onClick={() => setView(v)} style={{
            padding: '3px 8px', fontSize: 10, borderRadius: 6, cursor: 'pointer',
            background: view === v ? 'rgba(124,92,255,0.3)' : 'rgba(0,0,0,0.5)',
            border: `1px solid ${view === v ? 'rgba(124,92,255,0.5)' : 'rgba(255,255,255,0.15)'}`,
            color: view === v ? '#a78bfa' : 'rgba(255,255,255,0.4)',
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
          const className = aspectClassByName.get(asp.name) ?? aspectClassByName.get(asp.name.toLowerCase())
          const iconPath = getAspectIconPath({ className })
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
              {iconPath && (
                <img
                  src={iconPath}
                  alt=""
                  className="aspect-icon-pixel"
                  style={{ width: 16, height: 16, borderRadius: 3, flexShrink: 0 }}
                  loading="lazy"
                />
              )}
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

function LibraryMockup() {
  return (
    <img
      src="/library.png"
      alt="WynnExtras Library"
      style={{ width: '100%', display: 'block', objectFit: 'cover', objectPosition: 'top left' }}
    />
  )
}

function BrowseMockup() {
  return (
    <img
      src="/browser.png"
      alt="WynnExtras Browse"
      style={{ width: '100%', display: 'block', objectFit: 'cover', objectPosition: 'top left' }}
    />
  )
}

const FEATURE_SECTIONS = [
  {
    label: 'Builder',
    title: 'Plan builds in your browser.',
    subtitle:
      'Fill the equipment slots to get real-time damage, EHP and spell cost calculations. Automatically evaluates skill point requirements and allows for quick Auto-assigns. Supports importing WynnBuilder builds with a single click.',
    ctaText: 'Open Builder',
    ctaLink: '/builder',
    reverse: false,
    mockup: <BuilderMockup />,
  },
  {
    label: 'Crafter',
    title: 'Simulate crafted items.',
    subtitle:
      'Pick ingredients, set tiers, and see the result without needing to spend any materials. Copy the simulated item directly into the builder to see how it interacts with the rest of your build.',
    ctaText: 'Open Crafter',
    ctaLink: '/crafter',
    reverse: true,
    dimBg: true,
    mockup: <CrafterMockup />,
  },
  {
    label: 'Library',
    title: 'Save builds, items, and recipes.',
    subtitle:
      'Bookmark anything you want to save it. Load a build back into the builder in one click, share via URL, or continue a crafting recipe right where you left off.',
    ctaText: 'Open Library',
    ctaLink: '/library',
    reverse: false,
    mockup: <LibraryMockup />,
  },
  {
    label: 'Browse',
    title: 'Discover community builds and crafts.',
    subtitle:
      'Browse builds and crafts published by other players. Filter by class, archetype, and other tags. Save any build directly to your library with the click of a button.',
    ctaText: 'Browse Builds',
    ctaLink: '/browse',
    reverse: true,
    dimBg: true,
    mockup: <BrowseMockup />,
  },
  {
    label: 'Profile Viewer',
    title: 'Look up any player.',
    subtitle:
      'Stats, raid completions, dungeon history, professions, aspects and more, all across 9 tabs. Same data as the in-game /pv command, accessible from anywhere.',
    ctaText: 'View Profile',
    ctaLink: '/profile',
    secondCtaText: 'Download Mod',
    secondCtaHref: 'https://modrinth.com/mod/wynnextras',
    reverse: false,
    mockup: <ProfileMockup />,
  },
  {
    label: 'Loot Pool',
    title: 'Weekly raid and lootrun lootpools.',
    subtitle:
      'See current raid and lootrun lootpools. Link your account to track your aspect tier progress and get a personal score for each raid.',
    ctaText: 'View Lootpools',
    ctaLink: '/lootpool',
    reverse: true,
    dimBg: true,
    mockup: <LootPoolMockup />,
  },
  {
    label: 'Item Database',
    title: 'Search 4,000+ items.',
    subtitle:
      'Filter the full Wynncraft item database by stat, rarity, class, or level. Click any item to equip it directly into your active build.',
    ctaText: 'Open Database',
    ctaLink: '/atlas',
    reverse: false,
    mockup: <AtlasMockup />,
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
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 680, margin: '0 auto' }}>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.5 }}
          style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgba(176,38,255,0.8)', marginBottom: 16 }}
        >
          We also have a mod!
        </motion.p>

        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.65, delay: 0.05 }}
          className="final-cta-heading font-bold"
          style={{ fontSize: 'clamp(2rem, 5vw, 3.5rem)', lineHeight: 1.15, marginBottom: 20 }}
        >
          Everything you love,{' '}
          <span
            style={{
              backgroundImage: 'linear-gradient(135deg, #7c5cff, #5caeff)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            now in-game.
          </span>
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="final-cta-body"
          style={{ fontSize: '1rem', lineHeight: 1.75, marginBottom: 48, color: 'rgba(255,255,255,0.55)' }}
        >
          If you like our website you will probably also enjoy our mod — it lets you access everything this site has to offer directly in-game. But that's not all: WynnExtras also offers a custom bank overlay, raiding features, waypoints, and general QoL improvements. There's something for everyone, so why not give it a try?
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.5, delay: 0.25 }}
          style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}
        >
          <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.2 }}>
            <a
              href="https://modrinth.com/mod/wynnextras"
              className="final-cta-dl-btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: '0.9rem', borderRadius: 9999, padding: '13px 28px', textDecoration: 'none' }}
            >
              Download WynnExtras
            </a>
          </motion.div>

          <motion.div whileHover={{ y: -3, boxShadow: '0 0 36px rgba(124,92,255,0.35)' }} transition={{ duration: 0.2 }}>
            <Link
              to="/builder"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'linear-gradient(135deg, #7c5cff, #5caeff)', color: '#fff', fontWeight: 600, fontSize: '0.9rem', borderRadius: 9999, padding: '13px 28px', textDecoration: 'none' }}
            >
              Open Builder
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </Link>
          </motion.div>

          <motion.div whileHover={{ y: -3 }} transition={{ duration: 0.2 }}>
            <a
              href="https://discord.gg/jfe2c8S9z8"
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.7)', fontWeight: 600, fontSize: '0.9rem', borderRadius: 9999, padding: '13px 28px', textDecoration: 'none' }}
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
          <SeamlessLoopVideo src={DARK_VIDEO_URL} visible={videoTheme === 'dark'} />
          <SeamlessLoopVideo src={LIGHT_VIDEO_URL} visible={videoTheme === 'light'} />
        </motion.div>

        {/* Gradient overlays */}
        <div className="hero-gradient-v absolute inset-0 z-[1] pointer-events-none" />
        <div className="hero-gradient-h absolute inset-0 z-[1] pointer-events-none" />

        {/* Hero Content — centered, fades out on scroll */}
        <motion.div
          className="relative z-10 flex flex-col items-center justify-center min-h-screen text-center px-6 pt-16 pb-32"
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
            The key to
            <br />
            <span
              className="text-transparent bg-clip-text hero-gradient-text"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #7c5cff, #5caeff)',
              }}
            >
              Wynning.
            </span>
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.2 }}
            className="text-lg md:text-xl hero-subtitle max-w-xl mt-6 leading-relaxed"
          >
            Build calculator, crafting simulator, weekly loot pools and much more, all in one place.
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
            Explore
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
