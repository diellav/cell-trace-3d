import { BatteryCharging, Boxes, LogOut, Wrench } from 'lucide-react';

export default function WorkspaceSidebar({ homeHref, homeLabel, homeActive, current, user, busy, signOut }) {
  const HomeIcon = user?.role === 'inspector' ? Wrench : BatteryCharging;
  return <aside className="sidebar">
    <a className="brand" href={homeHref}><span><BatteryCharging size={20} /></span><strong>CellTrace<small> 3D</small></strong></a>
    <nav aria-label="Workspace">
      <a href={homeHref} aria-current={homeActive ? 'page' : undefined}><HomeIcon size={17} /> {homeLabel}</a>
      {current && <a className="nav-current" href={current.href} aria-current={!homeActive ? 'page' : undefined}>
        <Boxes size={17} />
        <span><small>Open battery</small><strong>{current.label}</strong></span>
      </a>}
    </nav>
    {user && <div className="sidebar-bottom">
      <div className="sidebar-user">
        <span className="avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</span>
        <span><strong>{user.username}</strong><small>{user.role}</small></span>
      </div>
      <button className="button secondary sm sidebar-signout" disabled={busy} onClick={() => void signOut()}>
        <LogOut size={15} /> Sign out
      </button>
    </div>}
  </aside>;
}
