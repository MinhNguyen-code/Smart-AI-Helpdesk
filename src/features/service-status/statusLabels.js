export const statusLabels={OPERATIONAL:'Hoạt động bình thường',DEGRADED:'Hoạt động hạn chế',OUTAGE:'Gián đoạn',MAINTENANCE:'Đang bảo trì',UNKNOWN:'Chưa xác nhận'};
export const categoryLabels={NETWORK:'Mạng và kết nối',SYSTEM:'Hệ thống',HARDWARE:'Phần cứng',SOFTWARE:'Ứng dụng',ACCESS:'Tài khoản',SECURITY:'An toàn thông tin',PERIPHERAL:'Thiết bị ngoại vi'};
export const eventStates={OPEN:'Đang thông báo',RESOLVED:'Đã kết thúc',CANCELLED:'Đã hủy'};
export const dateText=value=>value?new Date(value).toLocaleString('vi-VN'):'Chưa có xác nhận';
