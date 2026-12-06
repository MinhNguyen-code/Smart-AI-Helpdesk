import {businessToday} from '../../../shared/businessDate';
export {businessToday};
export const appointmentStates={BOOKED:'Đã đặt',CANCELLED:'Đã hủy',COMPLETED:'Đã thực hiện'};
export const appointmentEvents={BOOKED:'Đặt lịch',RESCHEDULE:'Đổi giờ hẹn',CANCEL:'Hủy lịch hẹn',COMPLETE:'Xác nhận đã thực hiện'};
const formatter=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
export const appointmentTime=value=>value?formatter.format(new Date(value)):'Chưa có thời gian';
export function dateAfter(day,days){const value=new Date(day+'T00:00:00+07:00');return Number.isFinite(value.getTime())?new Date(value.getTime()+days*86400000+7*3600000).toISOString().slice(0,10):'';}
export function slotTimes(day,time,duration){const start=new Date(day+'T'+time+':00+07:00');if(!Number.isFinite(start.getTime()))throw new Error('Chọn ngày và giờ bắt đầu hợp lệ.');return{starts_at:start.toISOString(),ends_at:new Date(start.getTime()+Number(duration)*60000).toISOString()};}
