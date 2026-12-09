import { useEffect, useState } from 'react';
import { ArrowRight, Play, Linkedin, Youtube, Github } from 'lucide-react';
import { Navbar } from './components/Navbar.jsx';
import {
  NexusLogoMark,
  HeroMetricIcon,
  CapabilityGlossIcon,
  HighlightGlossIcon,
  WhyChooseGlossIcon,
} from './components/NexusIcons.jsx';
import { DashboardPreview } from './components/DashboardPreview.jsx';
import {
  CapabilityDetailModal,
  ContactModal,
  WatchDemoModal,
  SearchModal,
} from './components/InteractiveModals.jsx';
import ControlTowerView from './components/ControlTowerView.jsx';
import { AuthView } from './components/AuthView.jsx';
import { AdminDashboardView } from './components/AdminDashboardView.jsx';
import NexosLLMView from './components/NexosLLMView.jsx';
import { authFetch, getStoredToken, setStoredToken } from './utils/api.js';
import {
  CORE_CAPABILITIES,
  HERO_METRICS,
  PROJECT_HIGHLIGHTS,
  WHY_CHOOSE_ITEMS,
} from './data/nexusData.js';

function mapTargetPageToTab(page) {
  if (!page) return 'overview';
  if (page === 'settings' || page === 'help') return 'reports';
  return page;
}

export default function App() {
  const [view, setView] = useState('home');
  const [dashboardTab, setDashboardTab] = useState('overview');
  const [pendingTargetPage, setPendingTargetPage] = useState(undefined);
  const [activeNav, setActiveNav] = useState('Home');
  const [currentUser, setCurrentUser] = useState(null);

  const [selectedCapability, setSelectedCapability] = useState(null);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactTopic, setContactTopic] = useState('');
  const [demoOpen, setDemoOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    void (async () => {
      try {
        const res = await authFetch('/api/auth/me');
        if (!res.ok) {
          setStoredToken(null);
          return;
        }
        const data = await res.json();
        if (data.ok && data.user) {
          setCurrentUser(data.user);
        } else {
          setStoredToken(null);
        }
      } catch {
        // Ignore startup network check errors
      }
    })();
  }, []);

  const routeAfterAuth = (user, requestedPage) => {
    if (user.role === 'admin' && (!requestedPage || requestedPage === 'overview')) {
      setView('admin');
    } else {
      setDashboardTab(mapTargetPageToTab(requestedPage));
      setView('dashboard');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openDashboardPage = (page) => {
    if (!currentUser) {
      setPendingTargetPage(page);
      setView('login');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    routeAfterAuth(currentUser, page);
  };

  const handleOpenLogin = () => {
    if (currentUser) {
      routeAfterAuth(currentUser);
      return;
    }
    setPendingTargetPage(undefined);
    setView('login');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setStoredToken(null);
    setCurrentUser(null);
    setView('login');
  };

  const handleAuthExpired = () => {
    setStoredToken(null);
    setCurrentUser(null);
    setView('login');
  };

  const openCapabilityById = (id) => {
    const found = CORE_CAPABILITIES.find((c) => c.id === id);
    if (found) setSelectedCapability(found);
  };

  const openContact = (topic) => {
    setContactTopic(topic || '');
    setContactOpen(true);
  };

  if (view === 'nexos-llm') {
    return <NexosLLMView onBackHome={() => { setView('home'); setActiveNav('Home'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />;
  }

  if (view === 'login') {
    return (
      <AuthView
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          const target = pendingTargetPage;
          setPendingTargetPage(undefined);
          routeAfterAuth(user, target);
        }}
        onBackHome={() => {
          setView('home');
          setActiveNav('Home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

  if (view === 'admin' && currentUser?.role === 'admin') {
    return (
      <AdminDashboardView
        currentUser={currentUser}
        onOpenControlTower={(targetTab) => {
          setDashboardTab(mapTargetPageToTab(targetTab || 'overview'));
          setView('dashboard');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onBackHome={() => {
          setView('home');
          setActiveNav('Home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onLogout={handleLogout}
      />
    );
  }

  if (view === 'dashboard' && currentUser) {
    return (
      <ControlTowerView
        initialTab={dashboardTab}
        currentUser={currentUser}
        onOpenAdminDashboard={
          currentUser.role === 'admin' ? () => setView('admin') : undefined
        }
        onLogout={handleLogout}
        onAuthExpired={handleAuthExpired}
        onBackHome={() => {
          setView('home');
          setActiveNav('Home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

  return (
    <div id="home" className="nexus-page-bg min-h-screen text-[#091138] overflow-x-hidden">
      <Navbar
        activeNav={activeNav}
        currentUser={currentUser}
        onSelectNav={setActiveNav}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenContact={openContact}
        onOpenCapability={openCapabilityById}
        onOpenDashboardPage={openDashboardPage}
        onOpenLogin={handleOpenLogin}
      />

      <section className="relative mx-auto max-w-[1380px] px-5 pt-4 pb-8 lg:px-10 lg:pt-6">
        <div className="relative overflow-hidden rounded-[34px] border border-white/80 bg-gradient-to-br from-[#eef2ff] via-[#f6f4ff] to-[#e4e9ff] shadow-[0_24px_70px_rgba(79,70,229,0.14)]">
          <div className="relative grid grid-cols-1 lg:grid-cols-12 items-center min-h-[480px] lg:min-h-[540px]">
            <div className="relative lg:absolute lg:inset-y-0 lg:right-0 lg:w-[66%] h-72 sm:h-96 lg:h-full overflow-hidden">
              <img
                src="/assets/hero-team-office.png"
                alt="NEXUS OPS enterprise engineering team collaborating on multi-agent AI operations"
                className="h-full w-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#eef2ff] via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#eef2ff] lg:via-[#eef2ff]/70 lg:to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#6d28d9]/12 via-transparent to-[#3b82f6]/15"
              />
            </div>

            <div className="relative z-10 px-6 py-8 sm:px-10 lg:col-span-6 lg:py-14 lg:pl-12 lg:pr-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/85 px-4 py-1.5 text-[12.5px] font-semibold text-[#312e81] shadow-sm backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-[#7c3aed]" />
                <span>AI-Powered Enterprise Platform</span>
              </div>

              <h1 className="mt-4 font-display text-[44px] sm:text-[56px] lg:text-[64px] font-extrabold leading-[1.02] tracking-[-0.02em] text-[#091138]">
                NEXUS{' '}
                <span className="bg-gradient-to-r from-[#7c3aed] via-[#4f46e5] to-[#0ea5e9] bg-clip-text text-transparent">
                  OPS
                </span>
              </h1>

              <p className="mt-3 font-display text-[22px] sm:text-[26px] font-bold leading-[1.22] text-[#0d1642]">
                Smarter Enterprise Operations.
                <br />
                Powered by AI Agents.
              </p>

              <p className="mt-3.5 max-w-md text-[14.5px] leading-relaxed text-[#36416c]">
                Unify your business operations with intelligent multi-agent collaboration —
                inventory, finance, procurement, transport, and operations, all in one powerful
                Control Tower.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => openDashboardPage('overview')}
                  className="nexus-purple-btn inline-flex items-center gap-2.5 rounded-full px-7 py-3.5 text-[14.5px] font-semibold text-white cursor-pointer"
                >
                  <span>Explore Platform</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setDemoOpen(true)}
                  className="inline-flex items-center gap-2.5 rounded-full border border-indigo-200/90 bg-white/90 px-5 py-3 text-[14.5px] font-semibold text-[#0d1642] shadow-sm transition-all hover:bg-white hover:border-[#6366f1] cursor-pointer"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-r from-[#7c3aed] to-[#2563eb] text-white shadow-sm">
                    <Play className="ml-0.5 h-3.5 w-3.5 fill-white" />
                  </span>
                  <span>Watch Demo</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-20 mx-auto -mt-7 max-w-[1040px] px-2 sm:px-4">
          <div className="nexus-glass-card grid grid-cols-1 divide-y divide-indigo-100 rounded-[24px] px-4 py-3.5 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {HERO_METRICS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openCapabilityById(item.capabilityId)}
                className="flex items-center justify-center gap-3.5 rounded-2xl px-4 py-3 text-left transition-colors hover:bg-indigo-50/75 cursor-pointer"
              >
                <HeroMetricIcon type={item.iconKey} className="h-10 w-10 shrink-0" />
                <div>
                  <div className="font-display text-[15.5px] font-bold text-[#091138]">
                    {item.title}
                  </div>
                  <div className="text-[12.5px] font-medium text-[#475580]">{item.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section id="capabilities" className="mx-auto max-w-[1380px] px-5 py-12 lg:px-10">
        <div className="text-center">
          <div className="flex items-center justify-center gap-4">
            <span className="hidden h-[2px] w-24 bg-gradient-to-r from-transparent to-[#6366f1]/60 sm:block" />
            <h2 className="font-display text-[30px] sm:text-[36px] font-extrabold tracking-tight text-[#091138]">
              Our Core AI Capabilities
            </h2>
            <span className="hidden h-[2px] w-24 bg-gradient-to-l from-transparent to-[#6366f1]/60 sm:block" />
          </div>
          <p className="mt-1.5 text-[15px] font-semibold text-[#29356b]">
            Powering Enterprise Excellence with AI
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {CORE_CAPABILITIES.map((cap) => (
            <button
              key={cap.id}
              type="button"
              onClick={() => setSelectedCapability(cap)}
              className="nexus-glass-card group flex flex-col items-center rounded-[22px] px-4 py-6 text-center transition-all duration-200 hover:-translate-y-1 hover:border-[#818cf8] hover:shadow-[0_18px_40px_rgba(99,102,241,0.18)] cursor-pointer"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50/70 transition-transform duration-200 group-hover:scale-110">
                <CapabilityGlossIcon type={cap.iconKey} className="h-11 w-11" />
              </div>
              <h3 className="mt-4 font-display text-[15px] font-bold leading-snug text-[#091138]">
                {cap.title}
              </h3>
              <p className="mt-2 text-[12.5px] leading-relaxed text-[#4b5684]">
                {cap.description}
              </p>
              <span className="mt-4 inline-flex h-7 w-7 items-center justify-center rounded-full border border-indigo-200 bg-white text-[#4f46e5] transition-all group-hover:bg-[#4f46e5] group-hover:text-white">
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      <section id="about" className="mx-auto max-w-[1380px] px-5 py-10 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/85 px-3.5 py-1 text-[12.5px] font-semibold text-[#4338ca]">
              <span className="h-2 w-2 rounded-full bg-[#7c3aed]" />
              <span>About NEXUS OPS</span>
            </div>

            <h2 className="mt-4 font-display text-[32px] sm:text-[38px] font-extrabold leading-[1.14] text-[#091138]">
              More Than Technology —
              <br />A Smarter Enterprise Partner
            </h2>

            <p className="mt-4 text-[15px] leading-relaxed text-[#3d4873]">
              NEXUS OPS connects all business functions with AI-powered intelligence — from customer
              order intake and BOM inventory verification to vendor scoring, fleet logistics,
              invoice auditing, and human-in-the-loop approvals.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => openDashboardPage('overview')}
                className="nexus-purple-btn inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold text-white cursor-pointer"
              >
                <span>Know More</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => openDashboardPage('orders')}
                className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white/90 px-5 py-3 text-[14px] font-semibold text-[#312e81] hover:bg-white cursor-pointer"
              >
                <span>Place Customer Order</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <DashboardPreview onOpenPlatform={openDashboardPage} />
          </div>
        </div>
      </section>

      <section id="highlights" className="mx-auto max-w-[1380px] px-5 py-10 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/85 px-3.5 py-1 text-[12.5px] font-semibold text-[#4338ca]">
              <span className="h-2 w-2 rounded-full bg-[#7c3aed]" />
              <span>Project Highlights</span>
            </div>

            <h2 className="mt-4 font-display text-[30px] sm:text-[34px] font-extrabold leading-[1.15] text-[#091138]">
              Intelligent. Predictive. Powerful.
            </h2>

            <p className="mt-3 text-[14.5px] leading-relaxed text-[#3d4873]">
              Gain real-time visibility across your manufacturing pipeline and take proactive
              actions with deterministic Python analytics and multi-agent alerts.
            </p>

            <button
              type="button"
              onClick={() => openDashboardPage('agents')}
              className="nexus-purple-btn mt-6 inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold text-white cursor-pointer"
            >
              <span>Explore Features</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-5 lg:col-span-8">
            {PROJECT_HIGHLIGHTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openCapabilityById(item.capabilityId)}
                className="nexus-glass-card group flex flex-col items-center justify-center rounded-[22px] px-3 py-6 text-center transition-all hover:-translate-y-1 hover:border-[#818cf8] cursor-pointer"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50/80 transition-transform group-hover:scale-110">
                  <HighlightGlossIcon type={item.iconKey} className="h-9 w-9" />
                </div>
                <div className="mt-3.5 font-display text-[14px] font-bold leading-snug text-[#091138]">
                  {item.title}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section id="why-choose" className="mx-auto max-w-[1380px] px-5 pt-8 pb-16 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="text-center lg:text-left">
              <div className="flex items-center justify-center gap-3 lg:justify-start">
                <h2 className="font-display text-[30px] sm:text-[34px] font-extrabold text-[#091138]">
                  Why Choose NEXUS OPS?
                </h2>
              </div>
              <p className="mt-1 text-[14.5px] font-semibold text-[#29356b]">
                Built for Smarter, Faster and More Efficient Business
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-5">
              {WHY_CHOOSE_ITEMS.map((item) => (
                <div
                  key={item.id}
                  className="nexus-glass-card flex flex-col items-center rounded-[22px] px-3 py-5 text-center"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50/80">
                    <WhyChooseGlossIcon type={item.iconKey} className="h-9 w-9" />
                  </div>
                  <div className="mt-3 font-display text-[13.5px] font-bold leading-snug text-[#091138]">
                    {item.title}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4">
            <div className="nexus-cta-dark-card relative overflow-hidden rounded-[26px] p-7 text-white">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-5 bottom-4 flex items-end gap-1.5 opacity-45"
              >
                <span className="h-7 w-2.5 rounded-t bg-gradient-to-t from-indigo-600 to-sky-400" />
                <span className="h-11 w-2.5 rounded-t bg-gradient-to-t from-indigo-600 to-sky-400" />
                <span className="h-16 w-2.5 rounded-t bg-gradient-to-t from-violet-600 to-cyan-300" />
                <span className="h-22 w-2.5 rounded-t bg-gradient-to-t from-violet-500 to-cyan-300" />
                <span className="h-28 w-2.5 rounded-t bg-gradient-to-t from-fuchsia-500 to-sky-300" />
              </div>

              <div className="relative z-10 max-w-[240px]">
                <h3 className="font-display text-[23px] font-extrabold leading-tight">
                  Ready to Transform Your Business?
                </h3>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-indigo-100/85">
                  Let&apos;s build a smarter, more efficient enterprise together.
                </p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => openContact('Enterprise Control Tower Deployment')}
                    className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13px] font-bold text-[#091138] shadow-md transition-transform hover:scale-[1.02] cursor-pointer"
                  >
                    <span>Contact Us</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#4f46e5]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="relative overflow-hidden bg-gradient-to-r from-[#070b2b] via-[#0d1244] to-[#130c3d] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-r from-violet-600/20 via-indigo-500/20 to-sky-500/20 blur-2xl"
        />
        <div className="relative mx-auto max-w-[1380px] px-5 py-10 lg:px-10">
          <div className="flex flex-col items-center justify-between gap-6 border-b border-white/10 pb-7 md:flex-row">
            <div className="flex items-center gap-2.5">
              <NexusLogoMark className="h-9 w-10" />
              <div>
                <div className="font-display text-[19px] font-extrabold tracking-wide text-white">
                  NEXUS OPS
                </div>
                <div className="text-[10.5px] text-indigo-200/80">
                  Automate &middot; Coordinate &middot; Optimize
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 text-[13.5px] font-medium text-indigo-100/85">
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="hover:text-white cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => document.getElementById('about')?.scrollIntoView({ behavior: 'smooth' })}
                className="hover:text-white cursor-pointer"
              >
                About
              </button>
              <button
                type="button"
                onClick={() => openDashboardPage('orders')}
                className="hover:text-white cursor-pointer"
              >
                Solutions
              </button>
              <button
                type="button"
                onClick={() => openDashboardPage('overview')}
                className="hover:text-white cursor-pointer"
              >
                Control Tower
              </button>
              <button
                type="button"
                onClick={() => openDashboardPage('agents')}
                className="hover:text-white cursor-pointer"
              >
                AI Agents
              </button>
              <button
                type="button"
                onClick={() => openContact('General Inquiry')}
                className="hover:text-white cursor-pointer"
              >
                Contact
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              {[
                { label: 'LinkedIn', icon: Linkedin },
                { label: 'YouTube', icon: Youtube },
                { label: 'GitHub', icon: Github },
              ].map(({ label, icon: Icon }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => openDashboardPage('overview')}
                  aria-label={label}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-indigo-100 transition-colors hover:bg-white/20 cursor-pointer"
                >
                  <Icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          <div className="pt-6 text-center text-[12.5px] text-indigo-200/75">
            &copy; {new Date().getFullYear()} NEXUS OPS. All rights reserved. Powered by Python 3, MongoDB &amp; SQLite Multi-Agent Automation.
          </div>
        </div>
      </footer>

      <CapabilityDetailModal
        capability={selectedCapability}
        onClose={() => setSelectedCapability(null)}
        onRequestConsultation={(topic) => openContact(topic)}
        onOpenDashboardPage={openDashboardPage}
      />
      <ContactModal
        open={contactOpen}
        initialTopic={contactTopic}
        onClose={() => setContactOpen(false)}
      />
      <WatchDemoModal
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        onStartTrial={() => openDashboardPage('overview')}
      />
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectCapability={openCapabilityById}
        onOpenDashboardPage={openDashboardPage}
      />
    </div>
  );
}
