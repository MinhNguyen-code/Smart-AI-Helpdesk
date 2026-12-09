import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Ticket, Kanban, Clock3, Users, MessageSquare,
  SlidersHorizontal, BarChart3, Headphones, GraduationCap, Workflow,
  ChevronLeft, ChevronRight, ChevronDown, Search, LogOut, Menu, Plus, Wrench, Network, BookOpen, Activity, AlertTriangle, Package, CalendarDays
} from 'lucide-react';
import NotificationMenu from '../features/notifications/NotificationMenu';
import {ThemeToggle} from './ThemeProvider';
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
  onOpenTicketById,
  onLogout,
  children,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(readInitialCollapsed);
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

  const mainLinks = endUser ? [
    ['/tickets/new', Plus, 'Gửi yêu cầu hỗ trợ'], ['/tickets', Ticket, 'Yêu cầu của tôi'],
  ] : [
    ['/', LayoutDashboard, admin ? 'Tổng quan' : 'Công việc'], ['/tickets', Ticket, 'Ticket'],
    ['/kanban', Kanban, 'Kanban'],
    ...(admin ? [['/rules#sla', Clock3, 'SLA'], ['/dashboard', BarChart3, 'Báo cáo']] : []),
  ];
  const moreLinks = [
    ...(!endUser ? [['/tickets/new', Plus, 'Tạo yêu cầu mới']] : []),
    ['/chat', MessageSquare, endUser ? 'Trao đổi với IT' : 'Trao đổi nội bộ'],
    ['/assistant', Headphones, 'Trợ lý IT'], ['/guides', BookOpen, 'Hướng dẫn hỗ trợ'],
    ['/catalog', BookOpen, 'Danh mục dịch vụ'], ['/devices', Package, 'Tài sản & thiết bị'],
    ['/appointments', CalendarDays, 'Lịch hỗ trợ'], ['/service-status', Activity, 'Trạng thái dịch vụ'],
    ['/diagnostics', Activity, 'Chẩn đoán sự cố'], ['/tools', Wrench, 'Bộ công cụ IT'],
    ...(!endUser ? [['/runbooks', BookOpen, 'Runbook kỹ thuật'], ['/incidents', AlertTriangle, 'Sự cố & Problem'],
      ['/technical-tools', Network, 'Công cụ kỹ thuật']] : []),
    ...(admin ? [['/routing', Workflow, 'Phân tuyến & đội hỗ trợ'], ['/users', Users, 'Người dùng'],
      ['/rules', SlidersHorizontal, 'Quy tắc ưu tiên']] : []),
  ];
  function renderLink([target, Icon, label]) {
    const [route, anchor] = target.split('#');
    const active = path === route && (route !== '/rules' || location.hash === (anchor ? '#' + anchor : ''));
    return <Link key={target} to={url(route) + (anchor ? '#' + anchor : '')} title={label}
      aria-current={active ? 'page' : undefined} className={active ? 'active' : ''}>
      <Icon size={18} aria-hidden="true" />{!collapsed && <span>{label}</span>}
    </Link>;
  }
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
          <nav aria-label="Menu vận hành">{mainLinks.map(renderLink)}</nav>
          <details key={path} className="sidebar-advanced" open={moreLinks.some(([route]) => route === path && !location.hash)}>
            <summary title="Tiện ích và quản trị"><ChevronDown size={15} aria-hidden="true" />{!collapsed && 'Tiện ích và quản trị'}</summary>
            <nav aria-label="Tiện ích và quản trị">{moreLinks.map(renderLink)}</nav>
          </details>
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

    </div>
  );
}
