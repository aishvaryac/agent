import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, ArrowRight, Menu, X, Lock } from 'lucide-react';
import { NexusLogoMark } from './NexusIcons.jsx';
import { NAV_DROPDOWNS } from '../data/nexusData.js';

export function Navbar({
  activeNav,
  currentUser,
  onSelectNav,
  onOpenSearch,
  onOpenContact,
  onOpenCapability,
  onOpenDashboardPage,
  onOpenLogin,
}) {
  const [openDropdown, setOpenDropdown] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const navItems = [
    { label: 'Home', hasDropdown: false, section: 'home' },
    { label: 'About', hasDropdown: true, section: 'about' },
    { label: 'Solutions', hasDropdown: true, section: 'capabilities' },
    { label: 'Products', hasDropdown: true, section: 'capabilities' },
    { label: 'Insights', hasDropdown: true, section: 'highlights' },
    { label: 'Contact', hasDropdown: false, section: 'contact' },
  ];

  const handleNavClick = (item) => {
    if (item.hasDropdown) {
      setOpenDropdown((prev) => (prev === item.label ? null : item.label));
      onSelectNav(item.label);
      return;
    }

    setOpenDropdown(null);
    onSelectNav(item.label);
    if (item.label === 'Contact') {
      onOpenContact();
      return;
    }
    const el = document.getElementById(item.section);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="relative z-40 w-full">
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-4 px-5 py-4 lg:px-10 lg:py-5">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            onSelectNav('Home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex shrink-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366f1] rounded-lg"
        >
          <NexusLogoMark className="h-10 w-11 shrink-0" />
          <div className="leading-tight">
            <div className="font-display text-[21px] font-extrabold tracking-[0.02em] text-[#091138] whitespace-nowrap">
              NEXUS OPS
            </div>
            <div className="text-[10.5px] font-semibold tracking-[0.015em] text-[#28386d] whitespace-nowrap">
              Automate &middot; Coordinate &middot; Optimize
            </div>
          </div>
        </a>

        <div ref={navRef} className="relative hidden lg:block">
          <nav aria-label="Primary Navigation" className="flex items-center gap-1.5">
            {navItems.map((item) => {
              const isActive = activeNav === item.label;
              const isOpen = openDropdown === item.label;

              return (
                <div key={item.label} className="relative">
                  <button
                    type="button"
                    onClick={() => handleNavClick(item)}
                    aria-expanded={item.hasDropdown ? isOpen : undefined}
                    className={`flex items-center gap-1 rounded-full px-4 py-1.5 text-[14px] font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366f1] ${
                      isActive
                        ? 'bg-gradient-to-r from-[#7c3aed] to-[#6366f1] text-white shadow-[0_6px_18px_rgba(124,58,237,0.4)]'
                        : 'text-[#0c1642] hover:bg-white/75 hover:text-[#4f46e5]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.hasDropdown && (
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 opacity-75 transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                  </button>

                  {item.hasDropdown && isOpen && NAV_DROPDOWNS[item.label] && (
                    <div className="absolute left-1/2 top-full z-50 mt-2.5 w-72 -translate-x-1/2 rounded-2xl border border-indigo-100 bg-white/95 p-2 shadow-[0_20px_50px_rgba(30,41,128,0.18)] backdrop-blur-xl">
                      {NAV_DROPDOWNS[item.label].map((entry) => (
                        <button
                          key={entry.title}
                          type="button"
                          onClick={() => {
                            setOpenDropdown(null);
                            if (entry.dashboardPage) {
                              onOpenDashboardPage(entry.dashboardPage);
                            } else if (entry.capabilityId) {
                              onOpenCapability(entry.capabilityId);
                            } else if (entry.targetSection) {
                              document
                                .getElementById(entry.targetSection)
                                ?.scrollIntoView({ behavior: 'smooth' });
                            }
                          }}
                          className="flex w-full flex-col items-start rounded-xl px-3.5 py-2.5 text-left transition-colors hover:bg-indigo-50/90 cursor-pointer"
                        >
                          <span className="text-[13.5px] font-semibold text-[#0c1642]">
                            {entry.title}
                          </span>
                          <span className="text-[12px] text-slate-500">
                            {entry.subtitle}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search NEXUS OPS"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white bg-white/90 text-[#0c1642] shadow-[0_6px_18px_rgba(37,99,235,0.16)] transition-all duration-150 hover:scale-105 hover:text-[#5b3df5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366f1]"
          >
            <Search className="h-[17px] w-[17px]" />
          </button>

          <button
            type="button"
            onClick={onOpenLogin}
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white/95 px-4 py-2 text-[13px] font-semibold text-[#312e81] shadow-sm hover:border-[#6366f1] hover:text-[#4f46e5] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>{currentUser ? `${currentUser.username} (${currentUser.role})` : 'Sign In'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenContact('Get in Touch with NEXUS OPS')}
            className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#090f33] px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_8px_24px_rgba(9,15,51,0.32)] transition-all duration-150 hover:bg-[#141e59] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366f1]"
          >
            <span>Get in Touch</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle Menu"
            className="flex lg:hidden h-10 w-10 items-center justify-center rounded-full border border-white bg-white/90 text-[#0c1642] shadow-md cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-indigo-100 bg-white/95 px-5 py-4 backdrop-blur-xl shadow-xl">
          <div className="flex flex-col gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSelectNav(item.label);
                  if (item.label === 'Contact') {
                    onOpenContact();
                  } else {
                    document
                      .getElementById(item.section)
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer ${
                  activeNav === item.label
                    ? 'bg-gradient-to-r from-[#7c3aed] to-[#4f46e5] text-white'
                    : 'text-[#0c1642] hover:bg-indigo-50'
                }`}
              >
                <span>{item.label}</span>
                {item.hasDropdown && <ChevronDown className="h-4 w-4 opacity-70" />}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenContact('Get in Touch with NEXUS OPS');
              }}
              className="mt-2 flex items-center justify-center gap-2 rounded-full bg-[#090f33] px-5 py-3 text-sm font-semibold text-white cursor-pointer"
            >
              <span>Get in Touch</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
