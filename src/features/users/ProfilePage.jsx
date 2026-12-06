export default function ProfilePage({ user }) {
  return <section className="panel users-panel"><small>HỒ SƠ CÁ NHÂN</small><h1>Thông tin của bạn</h1>
    <dl><dt>Tên hiển thị</dt><dd>{user.full_name}</dd><dt>Email của bạn</dt><dd>{user.email || 'Chưa có thông tin'}</dd>
      <dt>Vai trò</dt><dd>{user.role}</dd><dt>Xác thực</dt><dd>Google OAuth · phiên làm việc riêng tư</dd></dl>
    <p>Liên hệ quản trị viên nếu cần thay đổi vai trò hoặc cập nhật quyền truy cập.</p></section>;
}
