import { Link } from 'react-router-dom';
export default function PublicInfoPage({ kind }) {
  const privacy = kind === 'privacy';
  return <main className="access-page"><article className="panel access-card public-info">
    <small>SMART IT HELPDESK</small><h1>{privacy ? 'Thông tin về quyền riêng tư' : 'Điều kiện sử dụng'}</h1>
    {privacy ? <><h2>Dữ liệu được xử lý</h2><p>Hệ thống sử dụng định danh Google, email đã xác minh và tên hiển thị để nhận diện tài khoản, xét duyệt quyền truy cập và vận hành Helpdesk. Hệ thống không yêu cầu mật khẩu Google hoặc mã OTP của bạn.</p>
      <h2>Mục đích và phạm vi truy cập</h2><p>Ticket, hội thoại, tệp đính kèm và lịch sử xử lý được lưu để giải quyết yêu cầu IT. Quyền đọc được kiểm tra theo vai trò và người tham gia. Email chỉ hiển thị trong hồ sơ của chính bạn và chức năng quản trị cần thiết.</p>
      <h2>Trợ lý Helpdesk</h2><p>Khi dịch vụ AI được kích hoạt và có thể truy cập, câu hỏi cùng ngữ cảnh Helpdesk tối thiểu được phép có thể được gửi tới Google Gemini. Không nhập mật khẩu, OTP, API key hoặc dữ liệu nhạy cảm vào câu hỏi. Khi dịch vụ không khả dụng, hệ thống sử dụng hướng dẫn từ kho tri thức.</p>
      <h2>Lưu trữ và yêu cầu hỗ trợ</h2><p>Dữ liệu và bản sao lưu do quản trị viên hệ thống quản lý. Chính sách thời hạn lưu trữ cần được đơn vị vận hành xác nhận. Liên hệ quản trị viên Helpdesk để yêu cầu kiểm tra, sửa thông tin hoặc xử lý yêu cầu liên quan tới dữ liệu cá nhân.</p></>
      : <><p>Cổng này dành cho yêu cầu hỗ trợ CNTT của những tài khoản đã được quản trị viên phê duyệt. Đăng nhập Google không tự động cấp quyền truy cập dữ liệu nội bộ.</p><p>Chỉ gửi nội dung liên quan tới công việc hỗ trợ IT; không gửi mật khẩu, mã OTP hoặc thông tin bí mật. Hướng dẫn của trợ lý là đề xuất; thao tác ảnh hưởng tới dữ liệu hoặc hạ tầng cần người có thẩm quyền kiểm tra và xác nhận.</p></>}
    <Link to="/login">Về trang đăng nhập</Link>
  </article></main>;
}
