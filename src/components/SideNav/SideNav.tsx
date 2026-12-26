import { useState } from 'react';
import { ROUTES } from '@/core/constants/routes';
import { toNavPreferenceCookie } from '@/core/utils/navPreference';
import './side-nav.css';

const NAV_ITEMS = [
  { id: 'inbox', label: 'Inbox', href: ROUTES.inbox },
  { id: 'applications', label: 'Applications', href: ROUTES.applications },
  { id: 'history', label: 'History', href: ROUTES.history },
  { id: 'search', label: 'Search', href: ROUTES.search },
  { id: 'settings', label: 'Settings', href: ROUTES.settings },
] as const;

export type NavItemId = (typeof NAV_ITEMS)[number]['id'];

const NAV_ID = 'side-nav';

/** Kept in step with the width in side-nav.css and global.css from which the panel stops pushing the page. */
const OVERLAY_VIEWPORT = '(max-width: 720px)';

const ICON_PROPS = {
  width: 18,
  height: 18,
  viewBox: '0 0 18 18',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

interface NavItemIconProps {
  id: NavItemId;
}

const NavItemIcon = ({ id }: NavItemIconProps) => {
  switch (id) {
    case 'inbox':
      return (
        <svg {...ICON_PROPS}>
          <path d="M9 2.75v5.5M6.25 6.5 9 9.25 11.75 6.5" />
          <path d="M2.75 11v2.25a2 2 0 0 0 2 2h8.5a2 2 0 0 0 2-2V11" />
          <path d="M2.75 11h3.25l1.25 2h3.5l1.25-2h3.25" />
        </svg>
      );
    case 'applications':
      return (
        <svg {...ICON_PROPS}>
          <rect x="2.75" y="5.75" width="12.5" height="8.75" rx="2" />
          <path d="M6.75 5.75V4.5a1.5 1.5 0 0 1 1.5-1.5h1.5a1.5 1.5 0 0 1 1.5 1.5v1.25" />
          <path d="M2.75 9.25h12.5" />
        </svg>
      );
    case 'history':
      return (
        <svg {...ICON_PROPS}>
          <circle cx="9" cy="9" r="6.25" />
          <path d="M9 5.5v3.5l2.25 1.5" />
        </svg>
      );
    case 'search':
      return (
        <svg {...ICON_PROPS}>
          <circle cx="7.75" cy="7.75" r="4.5" />
          <path d="M11.25 11.25 15 15" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...ICON_PROPS}>
          <path d="M2.75 5h6M12.75 5h2.5M2.75 9h1.5M8.25 9h7M2.75 13h5M11.5 13h3.75" />
          <circle cx="10.75" cy="5" r="1.5" />
          <circle cx="6.25" cy="9" r="1.5" />
          <circle cx="9.75" cy="13" r="1.5" />
        </svg>
      );
    default: {
      const unhandled: never = id;
      throw new Error(`Unknown navigation item: ${unhandled}`);
    }
  }
};

interface SideNavProps {
  /** Null on a page that belongs to no section, such as the not-found page. */
  section: NavItemId | null;
  initialIsOpen: boolean;
}

export const SideNav = ({ section, initialIsOpen }: SideNavProps) => {
  const [isOpen, setIsOpen] = useState(initialIsOpen);

  const setNavOpen = (next: boolean): void => {
    document.cookie = toNavPreferenceCookie(next);
    setIsOpen(next);
  };

  const handleToggle = (): void => setNavOpen(!isOpen);
  const handleScrimClick = (): void => setNavOpen(false);
  const handleSelect = (): void => {
    if (window.matchMedia(OVERLAY_VIEWPORT).matches) setNavOpen(false);
  };

  const toggleLabel = isOpen ? 'Hide navigation' : 'Show navigation';
  const openState = isOpen ? '' : undefined;

  return (
    <>
      <button
        type="button"
        className="side-nav-toggle"
        data-open={openState}
        aria-expanded={isOpen}
        aria-controls={NAV_ID}
        aria-label={toggleLabel}
        title={toggleLabel}
        onClick={handleToggle}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="2.75" y="4.25" width="14.5" height="11.5" rx="2" />
          <path d="M7.75 4.25v11.5" />
          <rect
            className="side-nav-toggle-fill"
            x="4.5"
            y="6"
            width="2"
            height="8.5"
            rx="1"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      </button>
      {isOpen && (
        <button
          type="button"
          className="side-nav-scrim"
          aria-label={toggleLabel}
          onClick={handleScrimClick}
        />
      )}
      <nav id={NAV_ID} className="side-nav" data-open={openState} aria-label="Main">
        <div className="side-nav-inner">
          <p className="side-nav-head">Job search</p>
          <ul className="side-nav-list">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <a
                  className="side-nav-link"
                  href={item.href}
                  aria-current={item.id === section ? 'page' : undefined}
                  onClick={handleSelect}
                >
                  <NavItemIcon id={item.id} />
                  <span>{item.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </>
  );
};
