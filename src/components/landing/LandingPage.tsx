import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'

const VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260207_050933_33e2620d-09cd-43a2-80ef-4cdbb42f4194.mp4'

const BOTTOM_STEPS = [
  {
    title: 'Open the Builder',
    desc: 'Start crafting your build instantly — no account needed.',
  },
  {
    title: 'Import WynnBuilder Builds',
    desc: 'Paste any WynnBuilder URL to instantly load community builds.',
  },
  {
    title: 'Configure Equipment & Skills',
    desc: 'Slot 9 pieces and auto-assign skill points with one click.',
  },
  {
    title: 'Share & Cross-Export',
    desc: 'Generate a shareable URL or export crafted items as CR-hashes.',
  },
]

const TOOLS = [
  {
    to: '/builder',
    icon: '⚔',
    title: 'Character Builder',
    description:
      'Full 9-slot equipment builder with real-time damage, EHP, and skill point calculations. Import from WynnBuilder or share with a URL.',
    badge: 'Core Tool',
    badgeColor: '#B026FF',
  },
  {
    to: '/crafter',
    icon: '🔨',
    title: 'Crafting Simulator',
    description:
      'Simulate crafted items across all 8 professions. Pick ingredients, material tiers, and export with WynnBuilder-compatible CR-hashes.',
    badge: 'New',
    badgeColor: '#55FF55',
  },
  {
    to: '/atlas',
    icon: '📦',
    title: 'Item Atlas',
    description:
      'Browse and filter the complete Wynncraft item database. Search by stat, rarity, level range, or class requirement.',
    badge: '4 000+ Items',
    badgeColor: '#FFAA00',
  },
  {
    to: '/custom',
    icon: '✦',
    title: 'Custom Items',
    description:
      'Create theoretical items with hand-picked stats for pure theorycrafting. Use them directly inside the Character Builder.',
    badge: 'Experimental',
    badgeColor: '#FF55FF',
  },
  {
    to: '/profile',
    icon: '👤',
    title: 'Player Profile',
    description:
      'View any player\'s stats across 7 tabs: raids, rankings, dungeons, professions, aspects, and more — powered by live Wynncraft data.',
    badge: 'Live Data',
    badgeColor: '#55FFFF',
  },
  {
    to: '/lootpool',
    icon: '🎲',
    title: 'Loot Pool',
    description:
      'Check this week\'s raid aspect pools and lootrun item pools. Link your account to see personalized aspect scores and tier progress.',
    badge: 'Weekly',
    badgeColor: '#FFAA00',
  },
  {
    to: '/gambits',
    icon: '📋',
    title: 'Daily Gambits',
    description:
      "See today's active gambits with descriptions and a countdown to the next daily reset at 19:00 CET.",
    badge: 'Daily',
    badgeColor: '#55FF55',
  },
]

export function LandingPage() {
  const heroRef = useRef<HTMLDivElement>(null)
  const toolsRef = useRef<HTMLDivElement>(null)

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })

  const videoY = useTransform(scrollYProgress, [0, 1], ['0%', '-25%'])
  const heroContentY = useTransform(scrollYProgress, [0, 1], ['0%', '-12%'])
  const heroOpacity = useTransform(scrollYProgress, [0, 0.55], [1, 0])

  function scrollToTools() {
    toolsRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="bg-black">
      {/* ── Hero Section ── */}
      <section
        ref={heroRef}
        className="-mt-16 min-h-screen relative overflow-hidden"
      >
        {/* Background video with parallax */}
        <motion.div
          className="absolute inset-0 z-0"
          style={{ y: videoY }}
        >
          <video
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover object-left-top scale-150 origin-top-left"
            src={VIDEO_URL}
          />
        </motion.div>

        {/* Gradient overlays */}
        <div className="absolute inset-0 z-[1] bg-gradient-to-b from-black/65 via-black/20 to-black/85 pointer-events-none" />
        <div className="absolute inset-0 z-[1] bg-gradient-to-r from-black/50 to-transparent pointer-events-none" />

        {/* Hero Content — centered, fades out on scroll */}
        <motion.div
          className="relative z-10 flex flex-col items-center justify-center min-h-screen text-center px-6 pt-16 pb-52"
          style={{ y: heroContentY, opacity: heroOpacity }}
        >
          {/* Glassmorphic pill tag */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-white text-xs font-medium mb-8"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            Real-Time Build Calculator
          </motion.div>

          {/* Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-6xl md:text-8xl lg:text-[100px] font-bold tracking-tight text-white leading-[1.05] max-w-5xl"
          >
            Build the Perfect
            <br />
            <span
              className="text-transparent bg-clip-text"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #c084fc, #f0abfc, #a78bfa)',
              }}
            >
              Wynncraft Character
            </span>
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.2 }}
            className="text-lg md:text-xl text-white/65 max-w-xl mt-6 leading-relaxed"
          >
            Precise damage calculations, skill point optimization, and seamless
            build sharing — all completely free.
          </motion.p>

          {/* CTA */}
          <motion.button
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            onClick={scrollToTools}
            className="mt-10 inline-flex items-center gap-2.5 bg-white text-black font-semibold text-base px-8 py-3.5 rounded-full transition-all duration-200 hover:scale-105 cursor-pointer select-none"
            style={{
              boxShadow: '0 0 0 0 rgba(255,255,255,0)',
            }}
            whileHover={{ boxShadow: '0 0 40px 4px rgba(255,255,255,0.25)' }}
          >
            Start Exploring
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
            className="max-w-6xl mx-auto rounded-2xl border border-white/10 p-5 md:p-6"
            style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(24px)' }}
          >
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5 md:gap-6">
              {BOTTOM_STEPS.map((step, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full border border-white/20 bg-white/10 text-white text-[10px] flex items-center justify-center font-bold shrink-0">
                      {i + 1}
                    </span>
                    <span className="text-white text-[11px] font-semibold leading-tight">
                      {step.title}
                    </span>
                  </div>
                  <p className="text-white/45 text-[11px] leading-relaxed pl-7">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Tools Section — forum-style cards ── */}
      <section ref={toolsRef} className="min-h-screen bg-black py-24 px-4">
        <div className="max-w-3xl mx-auto">
          {/* Section header */}
          <motion.div
            className="text-center mb-12"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.55 }}
          >
            <h2 className="text-3xl md:text-4xl font-bold text-white">
              Choose a Tool
            </h2>
            <p className="text-white/45 mt-3 text-sm">
              Everything you need to master Wynncraft
            </p>
          </motion.div>

          {/* Forum-style tool cards */}
          <div className="flex flex-col gap-2.5">
            {TOOLS.map((tool, i) => (
              <motion.div
                key={tool.to}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.07 }}
              >
                <Link
                  to={tool.to}
                  className="flex items-center gap-4 p-4 md:p-5 rounded-xl border border-white/8 no-underline group transition-all duration-200 cursor-pointer"
                  style={{ background: 'rgba(255,255,255,0.04)' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.08)'
                    e.currentTarget.style.borderColor = 'rgba(255,255,255,0.15)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.04)'
                    e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'
                  }}
                >
                  {/* Icon */}
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center text-xl shrink-0"
                    style={{ background: 'rgba(255,255,255,0.08)' }}
                  >
                    {tool.icon}
                  </div>

                  {/* Text */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-white font-semibold text-sm">
                        {tool.title}
                      </span>
                      <span
                        className="text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0"
                        style={{
                          color: tool.badgeColor,
                          background: tool.badgeColor + '1a',
                          border: `1px solid ${tool.badgeColor}44`,
                        }}
                      >
                        {tool.badge}
                      </span>
                    </div>
                    <p className="text-white/45 text-xs leading-relaxed">
                      {tool.description}
                    </p>
                  </div>

                  {/* Chevron */}
                  <svg
                    className="shrink-0 transition-all duration-200 group-hover:translate-x-1"
                    style={{ color: 'rgba(255,255,255,0.25)' }}
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.7)')}
                    onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255,255,255,0.25)')}
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
