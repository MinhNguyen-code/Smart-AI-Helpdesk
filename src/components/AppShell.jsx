import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Ticket, Kanban, Clock3, Users, MessageSquare,
  SlidersHorizontal, BarChart3, Headphones, GraduationCap, Workflow,
  ChevronLeft, ChevronRight, ChevronDown, Search, LogOut, Menu, Plus, Wrench, Network, BookOpen, Activity, AlertTriangle, Package, CalendarDays
} from 'lucide-react';
import NotificationMenu from '../features/notifications/NotificationMenu';
import {ThemeToggle} from './ThemeProvider';
import SmartCopilotWidget from './SmartCopilotWidget';
import { displayName as safeDisplayName } from '../utils/privacy';

const STORAGE_KEY = 'smart_helpdesk_sidebar_collapsed';

const roleLabels = {
  ADMIN: 'Quản trị viên (ADMIN)',
  IT_AGENT: 'Kỹ thuật viên (IT_AGENT)',
  END_USER: 'Sinh viên / Cán bộ (END_USER)',
};

function readInitialCollapsed() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function AppShell({
  user,
  preview,
  admin,
  path,
  routeLabels,
  url,
  search,
  onSearchChange,
  menu,
  setMenu,
  mutate,
  copilotTicketId,
  onOpenTicketById,
  onLogout,
  children,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(readInitialCollapsed);
  const [ticketMenuOpen, setTicketMenuOpen] = useState(() =>
    ['/tickets', '/tickets/new'].includes(path)
  );
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // Ignore storage failures in restricted browsing modes
    }
  }, [collapsed]);

  useEffect(() => {
    setUserMenuOpen(false);
  }, [path, location.search]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onPointerDown = event => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [userMenuOpen]);

  const endUser = user?.role === 'END_USER';
  const displayName = safeDisplayName(user?.full_name, preview ? 'Xem mẫu' : 'Người dùng');
  const displayRole = roleLabels[user?.role] || 'Người dùng';
  const displayInitial = preview ? 'M' : (user?.full_name?.slice(0, 1) || 'U');

  const isOverviewActive = path === '/';
  const isKanbanActive = path === '/kanban';
  const isTicketsListActive = path === '/tickets';
  const isNewTicketActive = path === '/tickets/new';
  const isRulesActive = path === '/rules' && location.hash !== '#sla';
  const isSlaActive = path === '/rules' && location.hash === '#sla';
  const isUsersActive = path === '/users';
  const isReportsActive = path === '/dashboard';

  function handleGlobalSearchSubmit(event) {
    event.preventDefault();
    if (!['/kanban', '/tickets'].includes(path)) {
      navigate(url('/tickets'));
    }
  }

  return (
    <div className={`workspace ${collapsed ? 'sidebar-collapsed' : 'sidebar-expanded'}`}>
      <a className="skip-link" href="#main-content">Bỏ qua điều hướng</a>

      <aside
        id="workspace-navigation"
        className={`sidebar ${collapsed ? 'collapsed' : ''} ${menu ? 'open' : ''}`}
        aria-label="Điều hướng chính"
      >
        <div className="sidebar-brand-row">
          <Link className="wordmark" to={url('/')} title="BTEC FPT · Smart IT Helpdesk">
            <span className="brand-mark" aria-hidden="true">
              <GraduationCap size={17} />
            </span>
            {!collapsed && (
              <span className="wordmark-text">
                <strong>BTEC FPT</strong>
                <small>Smart IT Helpdesk</small>
              </span>
            )}
          </Link>
          <button
            type="button"
            className="icon-button sidebar-collapse-btn"
            aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            onClick={() => setCollapsed(value => !value)}
          >
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>

        <div className="sidebar-scroll">
          <div className="sidebar-section-label">{collapsed ? '•' : endUser ? 'Cổng hỗ trợ IT' : user?.role==='IT_AGENT' ? 'Không gian kỹ thuật' : 'Điều hành'}</div>
          <nav aria-label="Menu vận hành">
            {endUser ? <>
              {[[ '/',LayoutDashboard,'Trang chủ'],['/tickets/new',Plus,'Gửi yêu cầu hỗ trợ'],['/tickets',Ticket,'Yêu cầu của tôi'],['/chat',MessageSquare,'Trao đổi với IT'],['/assistant',Headphones,'Trợ lý hỗ trợ IT'],['/guides',GraduationCap,'Hướng dẫn hỗ trợ'],['/profile',Users,'Tài khoản cá nhân']].map(([target,Icon,label])=><NavLink to={url(target)} end key={target} title={label} className={path===target?'active':''}><Icon size={18}/>{!collapsed&&<span>{label}</span>}</NavLink>)}
            </> : <>
            <NavLink
              to={url('/')}
              end
              className={isOverviewActive ? 'active' : ''}
              title="Tổng quan"
            >
              <LayoutDashboard size={18} aria-hidden="true" />
              {!collapsed && <span>Tổng quan</span>}
            </NavLink>

            <div className="sidebar-group">
              <div className="sidebar-group-header">
                <NavLink
                  to={url('/tickets')}
                  end
                  className={isTicketsListActive || isNewTicketActive ? 'active' : ''}
                  title="Ticket"
                >
                  <Ticket size={18} aria-hidden="true" />
                  {!collapsed && <span>Ticket</span>}
                </NavLink>
                {!collapsed && (
                  <button
                    type="button"
                    className="icon-button sidebar-submenu-toggle"
                    aria-label="Mở rộng menu Ticket"
                    aria-expanded={ticketMenuOpen}
                    onClick={() => setTicketMenuOpen(v => !v)}
                  >
                    <ChevronDown size={15} className={ticketMenuOpen ? 'rotated' : ''} />
                  </button>
                )}
              </div>

              {!collapsed && ticketMenuOpen && (
                <div className="sidebar-submenu">
                  <NavLink to={url('/tickets')} end className={isTicketsListActive ? 'active' : ''}>
                    <span>Danh sách Ticket</span>
                  </NavLink>
                  <NavLink to={url('/tickets/new')} className={isNewTicketActive ? 'active' : ''}>
                    <Plus size={14} aria-hidden="true" />
                    <span>Tạo yêu cầu mới</span>
                  </NavLink>
                </div>
              )}

              {collapsed && (
                <NavLink
                  to={url('/tickets/new')}
                  className={isNewTicketActive ? 'active' : ''}
                  title="Tạo yêu cầu"
                >
                  <Plus size={18} aria-hidden="true" />
                </NavLink>
              )}
            </div>

            <NavLink
              to={url('/kanban')}
              className={isKanbanActive ? 'active' : ''}
              title="Kanban"
            >
              <Kanban size={18} aria-hidden="true" />
              {!collapsed && <span>Kanban</span>}
            </NavLink>

            <NavLink
              to={url('/chat')}
              className={path === '/chat' ? 'active' : ''}
              title="Trao đổi nội bộ"
            >
              <MessageSquare size={18} aria-hidden="true" />
              {!collapsed && <span>Trao đổi nội bộ</span>}
            </NavLink>
            <NavLink to={url('/assistant')} className={path === '/assistant' ? 'active' : ''} title="Trợ lý IT">
              <Headphones size={18} aria-hidden="true" />
              {!collapsed && <span>Trợ lý IT</span>}
            </NavLink>
            </>}
          </nav>

          <div className="sidebar-section-label">{collapsed?'•':endUser?'Tự phục vụ':'Công cụ hỗ trợ'}</div>
          <nav aria-label="Menu công cụ">
            <NavLink to={url('/catalog')} className={path==='/catalog'?'active':''} title="Danh mục dịch vụ"><BookOpen size={18}/>{!collapsed&&<span>Danh mục dịch vụ</span>}</NavLink>
            {!endUser&&<NavLink to={url('/runbooks')} className={path==='/runbooks'?'active':''} title="Runbook kỹ thuật"><BookOpen size={18}/>{!collapsed&&<span>Runbook kỹ thuật</span>}</NavLink>}
            {!endUser&&<NavLink to={url('/incidents')}><AlertTriangle size={18}/><span>Sự cố & Problem</span></NavLink>}
            <NavLink to={url('/devices')}><Package size={18}/><span>{endUser?'Thiết bị của tôi':'Tài sản & thiết bị'}</span></NavLink>
            <NavLink to={url('/appointments')}><CalendarDays size={18}/><span>Lịch hỗ trợ</span></NavLink>
            <NavLink to={url('/service-status')}><Activity size={18}/><span>Trạng thái dịch vụ</span></NavLink>
            <NavLink to={url('/diagnostics')} className={path==='/diagnostics'?'active':''} title="Chẩn đoán sự cố"><Activity size={18}/>{!collapsed&&<span>Chẩn đoán sự cố</span>}</NavLink>
            {!endUser&&<NavLink to={url('/guides')} className={path==='/guides'?'active':''} title="Kho tri thức"><BookOpen size={18}/>{!collapsed&&<span>Kho tri thức</span>}</NavLink>}
            <NavLink to={url('/tools')} className={path==='/tools'?'active':''} title="Bộ công cụ IT"><Wrench size={18}/>{!collapsed&&<span>Bộ công cụ IT</span>}</NavLink>
            {!endUser&&<NavLink to={url('/technical-tools')} className={path==='/technical-tools'?'active':''} title="Bộ công cụ kỹ thuật"><Network size={18}/>{!collapsed&&<span>Công cụ kỹ thuật</span>}</NavLink>}
          </nav>
          {admin && (
            <>
              <div className="sidebar-section-label">{collapsed ? '•' : 'Quản trị'}</div>
              <nav aria-label="Menu quản trị">
                <NavLink to={url('/routing')} className={path === '/routing' ? 'active' : ''} title="Phân tuyến & đội hỗ trợ">
                  <Workflow size={18} aria-hidden="true" />{!collapsed && <span>Phân tuyến & đội hỗ trợ</span>}
                </NavLink>
                <NavLink
                  to={url('/rules') + '#sla'}
                  className={isSlaActive ? 'active' : ''}
                  title="SLA"
                >
                  <Clock3 size={18} aria-hidden="true" />
                  {!collapsed && <span>SLA</span>}
                </NavLink>

                <NavLink
                  to={url('/users')}
                  className={isUsersActive ? 'active' : ''}
                  title="Người dùng"
                >
                  <Users size={18} aria-hidden="true" />
                  {!collapsed && <span>Người dùng</span>}
                </NavLink>

                <NavLink
                  to={url('/rules')}
                  className={isRulesActive ? 'active' : ''}
                  title="Quy tắc & SLA"
                >
                  <SlidersHorizontal size={18} aria-hidden="true" />
                  {!collapsed && <span>Quy tắc & SLA</span>}
                </NavLink>

                <NavLink
                  to={url('/dashboard')}
                  className={isReportsActive ? 'active' : ''}
                  title="Báo cáo"
                >
                  <BarChart3 size={18} aria-hidden="true" />
                  {!collapsed && <span>Báo cáo</span>}
                </NavLink>
              </nav>
            </>
          )}
        </div>

        <div className="sidebar-user">
          <div className="avatar" title={displayName}>{displayInitial}</div>
          {!collapsed && (
            <div className="sidebar-user-meta">
              <strong>{displayName}</strong>
              <small>{displayRole}</small>
            </div>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label="Đăng xuất"
            title="Đăng xuất"
            onClick={onLogout}
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {menu && (
        <button
          type="button"
          className="mobile-scrim"
          aria-label="Đóng điều hướng"
          onClick={() => setMenu(false)}
        />
      )}

      <main id="main-content" className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-button mobile-menu-btn"
              aria-label="Mở điều hướng"
              aria-expanded={menu}
              aria-controls="workspace-navigation"
              onClick={() => setMenu(!menu)}
            >
              <Menu size={18} />
            </button>
            <span className="topbar-brand-crumb">
              <Headphones size={15} aria-hidden="true" />
              <span>IT Desk</span>
            </span>
            <span aria-hidden="true">/</span>
            <strong>{(endUser ? {'/':'Trang chủ','/tickets':'Yêu cầu của tôi','/chat':'Trao đổi với IT'}[path] : null) || routeLabels[path] || 'Không gian làm việc'}</strong>
          </div>

          <div className="topbar-right">
            <ThemeToggle/>
            <form className="topbar-search" onSubmit={handleGlobalSearchSubmit} role="search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Tìm nhanh mã ticket hoặc tiêu đề"
                placeholder="Tìm mã hoặc tiêu đề ticket…"
                maxLength={200}
                value={search}
                onChange={event => onSearchChange(event.target.value)}
              />
            </form>

            {!preview && (
              <NotificationMenu
                onService={id=>navigate(url('/service-status')+`${preview?'&':'?'}service=${id}`)}
                onAppointment={id=>navigate(url('/appointments')+`${preview?'&':'?'}appointment=${encodeURIComponent(id)}`)}
                mutate={mutate}
                onTicket={onOpenTicketById}
                onConversation={id=>navigate(url('/chat')+`${preview?'&':'?'}conversation=${id}`)}
              />
            )}

            <div className="topbar-user-dropdown" ref={userMenuRef}>
              <button
                type="button"
                className="topbar-user-trigger"
                aria-label="Tài khoản người dùng"
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen(v => !v)}
              >
                <span className="avatar tiny">{displayInitial}</span>
                <span className="topbar-user-info">
                  <strong>{displayName}</strong>
                  <small>{displayRole}</small>
                </span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>

              {userMenuOpen && (
                <div className="topbar-user-menu panel" role="menu">
                  <div className="topbar-user-menu-head">
                    <strong>{displayName}</strong>
                    <small>{roleLabels[user?.role] || (preview ? 'Chế độ xem giao diện mẫu' : displayRole)}</small>
                  </div>
                  <div className="topbar-user-menu-links">
                    <Link to={url('/profile')} onClick={() => setUserMenuOpen(false)}>Hồ sơ cá nhân</Link>
                    <Link to={url('/')} onClick={() => setUserMenuOpen(false)}>{endUser?'Trang chủ hỗ trợ':'Tổng quan hệ thống'}</Link>
                    {!endUser&&<Link to={url('/kanban')} onClick={() => setUserMenuOpen(false)}>Bảng điều khiển Kanban</Link>}
                    <Link to={url('/tickets/new')} onClick={() => setUserMenuOpen(false)}>Tạo yêu cầu hỗ trợ</Link>
                  </div>
                  <button
                    type="button"
                    className="topbar-user-logout"
                    onClick={() => { setUserMenuOpen(false); onLogout(); }}
                  >
                    <LogOut size={15} aria-hidden="true" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {children}
      </main>

      {!['/appointments','/devices','/incidents','/service-status','/assistant','/tools','/technical-tools','/guides','/diagnostics','/catalog','/runbooks'].includes(path)&&<SmartCopilotWidget key={user?.id+':'+user?.role} preview={preview} url={url} user={user} ticketId={copilotTicketId} onOpenTicketById={onOpenTicketById} />}
    </div>
  );
}
