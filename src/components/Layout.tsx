import { Link, NavLink, Outlet } from "react-router-dom";

export function Layout() {
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Raven home">
          <img src="/raven.svg" alt="" />
          Raven
        </Link>
        <nav className="nav" aria-label="Main">
          <NavLink to="/sent">Sent</NavLink>
          <NavLink to="/" end>New</NavLink>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

export function ReceiverLayout() {
  // The receiver sees no navigation: just the task. No signup, no app.
  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">
          <img src="/raven.svg" alt="" />
          Raven
        </span>
      </header>
      <main>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

function Footer() {
  return (
    <footer className="footer">
      Raven<span className="dot" />a Relay Labs product
    </footer>
  );
}
