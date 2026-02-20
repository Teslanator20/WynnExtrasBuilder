import { Link } from "react-router-dom";
import { motion } from "framer-motion";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const staggerContainer = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.12,
    },
  },
};

const features = [
  {
    icon: "\u2694\uFE0F",
    title: "Damage Calculator",
    description:
      "Precise spell and melee damage calculations with full powder and stat integration.",
  },
  {
    icon: "\uD83D\uDCE6",
    title: "Item Database",
    description:
      "Complete database of all Wynncraft items with instant search and smart filtering.",
  },
  {
    icon: "\uD83D\uDD17",
    title: "Build Sharing",
    description:
      "Share your builds with a single URL. Import existing WynnBuilder builds seamlessly.",
  },
] as const;

const stats = [
  { value: "800+", label: "Items" },
  { value: "5", label: "Elements" },
  { value: "100%", label: "Free" },
] as const;

export function LandingPage() {
  return (
    <div>
      {/* ── Hero Section ── */}
      <section className="min-h-[85vh] flex items-center justify-center relative overflow-hidden px-6">
        {/* Decorative glow orb behind text */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 animate-pulse-glow pointer-events-none"
          style={{
            width: "380px",
            height: "380px",
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(176, 38, 255, 0.15) 0%, rgba(176, 38, 255, 0.05) 40%, transparent 70%)",
            filter: "blur(60px)",
          }}
        />

        <motion.div
          className="relative z-10 text-center max-w-3xl mx-auto"
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
        >
          {/* Badge */}
          <motion.div variants={fadeUp} transition={{ duration: 0.5 }}>
            <span className="inline-block rounded-full bg-success/20 text-success text-xs px-3 py-1 mb-6">
              v1.0 &mdash; Now Available
            </span>
          </motion.div>

          {/* Headline */}
          <motion.h1
            className="text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-text-primary leading-[1.1]"
            variants={fadeUp}
            transition={{ duration: 0.5 }}
          >
            Build Your Perfect
            <br />
            Wynncraft Character
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            className="text-lg text-text-secondary max-w-xl mx-auto mt-6"
            variants={fadeUp}
            transition={{ duration: 0.5 }}
          >
            The premium character builder for Wynncraft. Powerful calculations,
            beautiful interface, completely free.
          </motion.p>

          {/* CTA Buttons */}
          <motion.div
            className="flex items-center justify-center gap-4 mt-8"
            variants={fadeUp}
            transition={{ duration: 0.5 }}
          >
            <Link
              to="/builder"
              className="inline-flex items-center justify-center bg-glow-purple text-white rounded-full px-8 py-3 text-base font-medium no-underline transition-all duration-200 hover:bg-glow-purple/90 hover:scale-[1.02] active:bg-glow-purple/80 cursor-pointer select-none"
            >
              Start Building
            </Link>
            <a
              href="#features"
              className="inline-flex items-center justify-center bg-transparent border border-border text-text-primary rounded-full px-8 py-3 text-base no-underline transition-all duration-200 hover:border-glow-purple/30 hover:bg-surface cursor-pointer select-none"
            >
              Learn More
            </a>
          </motion.div>
        </motion.div>
      </section>

      {/* ── Features Section ── */}
      <section id="features" className="py-24 px-6">
        <motion.div
          className="text-center"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.5 }}
        >
          <h2 className="text-3xl font-bold text-text-primary">
            Everything You Need
          </h2>
          <p className="text-text-muted mt-3">
            Built for Wynncraft players who demand the best
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12 max-w-5xl mx-auto">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              className="glass rounded-xl p-6 transition-shadow duration-300 hover:shadow-glow-sm"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.45, delay: index * 0.1 }}
            >
              <div className="w-10 h-10 rounded-lg bg-glow-purple/20 flex items-center justify-center text-lg">
                {feature.icon}
              </div>
              <h3 className="text-lg font-semibold text-text-primary mt-4">
                {feature.title}
              </h3>
              <p className="text-sm text-text-secondary mt-2">
                {feature.description}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── Stats Section ── */}
      <section className="py-16 px-6">
        <motion.div
          className="flex flex-wrap justify-center gap-16"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.5 }}
        >
          {stats.map((stat, index) => (
            <motion.div
              key={stat.label}
              className="text-center"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: index * 0.1 }}
            >
              <div className="text-4xl font-bold text-text-primary">{stat.value}</div>
              <div className="text-sm text-text-muted mt-1">{stat.label}</div>
            </motion.div>
          ))}
        </motion.div>
      </section>
    </div>
  );
}
