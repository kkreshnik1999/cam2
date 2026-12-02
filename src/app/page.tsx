import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronRight,
  CirclePlay,
  LockKeyhole,
  Radio,
  ShieldCheck,
  Target,
  Users,
  Zap,
} from "lucide-react";

const features = [
  {
    icon: Target,
    title: "Structured goals",
    text: "Turn one clear objective into measurable requests with a visible finish line.",
  },
  {
    icon: Radio,
    title: "Live collaboration",
    text: "Talk, share progress, and stay accountable in a private real-time room.",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    text: "Anonymous identities and unpredictable invite links keep every session controlled.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden">
      <nav className="nav-shell">
        <Link href="/" className="brand" aria-label="CAM2 home">
          <span className="brand-mark"><Target size={17} strokeWidth={2.5} /></span>
          <span>CAM2</span>
        </Link>
        <div className="nav-links">
          <Link href="#how-it-works">How it works</Link>
          <Link href="#features">Features</Link>
        </div>
        <Link href="/create" className="nav-action">
          Open a goal <ChevronRight size={16} />
        </Link>
      </nav>

      <section className="hero">
        <div className="hero-glow hero-glow-one" />
        <div className="hero-glow hero-glow-two" />

        <div className="hero-copy">
          <div className="eyebrow"><span className="live-dot" /> LIVE GOAL SESSIONS</div>
          <h1>One goal.<br /><span>Two minds.</span><br />Real momentum.</h1>
          <p>
            Create a private live session, break your goal into clear requests,
            and finish it together on camera.
          </p>
          <div className="hero-actions">
            <Link href="/create" className="primary-button">
              Create a Goal <ArrowRight size={18} />
            </Link>
            <Link href="/join" className="secondary-button">
              <CirclePlay size={18} /> Join a Goal
            </Link>
          </div>
          <div className="trust-row">
            <div className="avatar-stack"><span>KC</span><span>JM</span><span>+</span></div>
            <p><strong>Private by default.</strong><br />No account required.</p>
          </div>
        </div>

        <div className="session-preview" aria-label="CAM2 live session preview">
          <div className="preview-topbar">
            <div>
              <span className="preview-status"><span /> LIVE</span>
              <span className="preview-time">42:18</span>
            </div>
            <span className="preview-private"><LockKeyhole size={13} /> Private room</span>
          </div>

          <div className="preview-video">
            <div className="video-person person-one" />
            <div className="video-person person-two" />
            <div className="video-overlay">
              <div className="person-label"><span /> Alex Morgan</div>
              <div className="person-label"><span /> Jordan Lee</div>
            </div>
          </div>

          <div className="preview-panel">
            <div className="preview-panel-head">
              <div><span className="panel-kicker">ACTIVE GOAL</span><h2>Launch campaign assets</h2></div>
              <span className="progress-count">3 / 5</span>
            </div>
            <div className="progress-track"><span /></div>
            <div className="request-row">
              <span className="request-icon complete"><Check size={13} /></span>
              <span>Brand direction</span><b>Done</b>
            </div>
            <div className="request-row">
              <span className="request-icon active"><Zap size={12} /></span>
              <span>Campaign landing page</span><b className="active-text">In progress</b>
            </div>
          </div>
        </div>
      </section>

      <section className="proof-strip" aria-label="Platform highlights">
        <span>FOCUS WITH PURPOSE</span>
        <span><Users size={15} /> 1:1 sessions</span>
        <span><Radio size={15} /> Live collaboration</span>
        <span><Target size={15} /> Clear completion</span>
      </section>

      <section id="how-it-works" className="how-section">
        <div className="section-heading">
          <span className="section-index">01 / PROCESS</span>
          <h2>From intent to completed.</h2>
          <p>A simple workflow built for momentum, not meetings.</p>
        </div>
        <div className="steps">
          <article>
            <span className="step-number">01</span>
            <div className="step-icon"><Target size={22} /></div>
            <h3>Define the goal</h3>
            <p>Set the objective, requests, duration, and conditions.</p>
          </article>
          <article>
            <span className="step-number">02</span>
            <div className="step-icon"><Users size={22} /></div>
            <h3>Invite a partner</h3>
            <p>Share one private link. They review and accept the work.</p>
          </article>
          <article>
            <span className="step-number">03</span>
            <div className="step-icon"><Check size={22} /></div>
            <h3>Finish together</h3>
            <p>Work live, submit requests, and mark every item complete.</p>
          </article>
        </div>
      </section>

      <section id="features" className="features-section">
        <div className="feature-lead">
          <span className="section-index">02 / PLATFORM</span>
          <h2>Everything needed to stay locked in.</h2>
        </div>
        <div className="feature-grid">
          {features.map(({ icon: Icon, title, text }) => (
            <article key={title}>
              <div className="feature-icon"><Icon size={21} /></div>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <footer>
        <Link href="/" className="brand"><span className="brand-mark"><Target size={17} /></span><span>CAM2</span></Link>
        <p>Private sessions. Visible progress.</p>
        <span>DEMO PLATFORM</span>
      </footer>
    </main>
  );
}
