import { NavLink, Outlet } from 'react-router';
import { ASK_ENABLED } from '../lib/features';
import { SimProvider } from './sim/SimProvider';
import { TourProvider } from './tour/TourProvider';

const navClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'nav-link active' : 'nav-link';

export function Layout() {
  return (
    <div className="app">
      {/* The app routes on the URL's hash, so the link moves focus instead of changing the hash. */}
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="app-header">
        <NavLink to="/" className="brand" end aria-label="Hardware Explorer home">
          <img src="./favicon.svg" alt="" width={22} height={22} />
          <span className="brand-name">Hardware Explorer</span>
        </NavLink>
        <nav aria-label="Main" className="app-nav">
          <NavLink to="/mcu" className={navClass}>
            Microcontroller lab
          </NavLink>
          <NavLink to="/logic" className={navClass}>
            Logic lab
          </NavLink>
          <NavLink to="/circuits" className={navClass}>
            Circuit projects
          </NavLink>
          <NavLink to="/tours" className={navClass}>
            Tours
          </NavLink>
          {ASK_ENABLED && (
            <NavLink to="/ask" className={navClass}>
              Ask
            </NavLink>
          )}
        </nav>
      </header>
      <main id="main" className="app-main" tabIndex={-1}>
        <SimProvider>
          <TourProvider>
            <Outlet />
          </TourProvider>
        </SimProvider>
      </main>
    </div>
  );
}
