import { NavLink, Outlet } from 'react-router';
import { SimProvider } from './sim/SimProvider';

const navClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'nav-link active' : 'nav-link';

export function Layout() {
  return (
    <div className="app">
      <a className="skip-link" href="#main">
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
          <NavLink to="/ask" className={navClass}>
            Ask
          </NavLink>
        </nav>
      </header>
      <main id="main" className="app-main">
        <SimProvider>
          <Outlet />
        </SimProvider>
      </main>
    </div>
  );
}
