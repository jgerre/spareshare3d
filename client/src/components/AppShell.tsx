import { Box, Compass, Layers3, LogOut, Search, ShieldCheck, TrendingUp, Upload, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useCategories, useCurrentUser, useLogout } from '../api/queries'
import { CookieBanner } from './CookieBanner'
import { SiteFooter } from './SiteFooter'

export function AppShell() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const { data: user } = useCurrentUser()
  const { data: categories = [] } = useCategories()
  const logout = useLogout()

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const term = search.trim()
    navigate(term ? `/?search=${encodeURIComponent(term)}` : '/')
  }

  return (
    <div className="app-frame">
      <header className="topbar">
        <Link className="wordmark" to="/" aria-label="ModelShare home">
          <span className="wordmark-symbol"><Box size={19} strokeWidth={2.4} /></span>
          <span>MODEL<span className="wordmark-light">/</span>SHARE</span>
        </Link>
        <form className="top-search" onSubmit={submitSearch} role="search">
          <Search size={17} aria-hidden="true" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search models, parts, makers" aria-label="Search models" />
          <kbd>ENTER</kbd>
        </form>
        <div className="top-actions">
          <Link className="upload-button" to="/upload"><Upload size={16} /> <span>Upload model</span></Link>
          {user ? (
            <div className="account-actions">
              <Link className="avatar-link" to="/profile" title="Your profile">{user.name.slice(0, 1).toUpperCase()}</Link>
              <button className="icon-button" type="button" title="Sign out" aria-label="Sign out" onClick={() => logout.mutate()}><LogOut size={17} /></button>
            </div>
          ) : <Link className="sign-in-link" to="/login">Sign in</Link>}
        </div>
      </header>

      <div className="workspace">
        <aside className="side-rail" aria-label="Main navigation">
          <p className="rail-label">WORKSHOP</p>
          <nav className={user?.is_admin ? 'rail-nav rail-nav-admin' : 'rail-nav'}>
            <NavLink end to="/" className={({ isActive }) => isActive ? 'rail-link active' : 'rail-link'}><Compass size={17} /><span>Discover</span><span className="rail-key">01</span></NavLink>
            <NavLink to="/categories" className={({ isActive }) => isActive ? 'rail-link active' : 'rail-link'}><Layers3 size={17} /><span>Categories</span><span className="rail-count">{categories.length || '—'}</span></NavLink>
            <Link to="/?sort=trending" className="rail-link"><TrendingUp size={17} /><span>Trending</span><span className="rail-key">↗</span></Link>
            {user && <NavLink to="/profile" className={({ isActive }) => isActive ? 'rail-link active' : 'rail-link'}><UserRound size={17} /><span>My uploads</span></NavLink>}
            {user?.is_admin && <NavLink to="/admin" className={({ isActive }) => isActive ? 'rail-link active' : 'rail-link'}><ShieldCheck size={17} /><span>Admin</span></NavLink>}
          </nav>
          <div className="rail-divider" />
          <p className="rail-label">CATEGORIES</p>
          <nav className="category-rail">
            {categories.slice(0, 6).map((category, index) => (
              <Link key={category.id} to={`/categories/${category.id}`} className="category-rail-link">
                <span className={`category-dot category-dot-${index % 5}`} />{category.name}
              </Link>
            ))}
            {categories.length === 0 && <span className="rail-empty">Category index loading</span>}
          </nav>
        </aside>

        <main className="page-stage">
          <div className="page-stage-content">
            <Outlet />
          </div>
          <SiteFooter />
        </main>
      </div>

      <CookieBanner />
    </div>
  )
}
