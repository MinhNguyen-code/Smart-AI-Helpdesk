import {fail} from '../errors/AppError.js';
const check=(key,label,stage,required=false)=>({key,label,stage,required});
export const workTemplates=Object.freeze({
 NETWORK:{name:'Mạng và Wi-Fi',checks:[check('scope','Xác định phòng/vị trí, thời điểm và số thiết bị bị ảnh hưởng','diagnosis'),check('compare','So sánh với một thiết bị hoặc kết nối đang hoạt động','diagnosis'),check('connection','Ghi kết quả kiểm tra kết nối, DHCP/DNS hoặc mã lỗi phù hợp','diagnosis'),check('repair','Ghi thay đổi đã thực hiện; xin phép trước thay đổi hạ tầng dùng chung','action'),check('verify','Thử lại chức năng bị lỗi trên thiết bị người dùng và lưu kết quả','verification',true)]},
 HARDWARE:{name:'Thiết bị và máy in',checks:[check('identify','Ghi vị trí và mã thiết bị; không thu thập dữ liệu cá nhân không cần thiết','diagnosis'),check('inspect','Kiểm tra nguồn, dây nối và dấu hiệu hỏng an toàn','diagnosis'),check('isolate','Đối chiếu thiết bị hoặc cổng kết nối hoạt động để khoanh vùng','diagnosis'),check('repair','Ghi việc sửa/thay thế, người phối hợp và thay đổi cần phê duyệt','action'),check('verify','Chạy lại thao tác sử dụng thực tế và lưu kết quả','verification',true)]},
 SOFTWARE:{name:'Ứng dụng và LMS',checks:[check('reproduce','Ghi thao tác tái hiện, phiên bản và thông báo lỗi đã che dữ liệu riêng','diagnosis'),check('scope','Xác định lỗi một thiết bị hay nhiều người dùng','diagnosis'),check('isolate','Đối chiếu trình duyệt, kết nối và trạng thái dịch vụ liên quan','diagnosis'),check('repair','Ghi cách khắc phục; chỉ thay cấu hình/cài đặt đã được phép','action'),check('verify','Thử lại chức năng ban đầu với dữ liệu kiểm tra phù hợp','verification',true)]},
 ACCOUNT:{name:'Tài khoản và quyền truy cập',checks:[check('identity','Xác minh yêu cầu và danh tính bằng quy trình của đơn vị; không hỏi mật khẩu/OTP','diagnosis'),check('scope','Ghi dịch vụ và quyền truy cập cần kiểm tra','diagnosis'),check('approval','Đối chiếu quyền hiện có và phê duyệt cần thiết trước thay đổi','diagnosis'),check('repair','Ghi thao tác đã được phép; không lưu mật khẩu hoặc thông tin xác thực','action'),check('verify','Người dùng kiểm tra lại truy cập, không chia sẻ thông tin đăng nhập','verification',true)]},
 GENERAL:{name:'Xử lý sự cố IT',checks:[check('scope','Ghi phạm vi, thời điểm và ảnh hưởng của sự cố','diagnosis'),check('reproduce','Ghi cách tái hiện và bằng chứng đã kiểm tra','diagnosis'),check('cause','Khoanh vùng nguyên nhân hoặc ghi rõ điều chưa xác định','diagnosis'),check('repair','Ghi hành động, người phối hợp và phê duyệt nếu cần','action'),check('verify','Kiểm tra lại chức năng ban đầu và lưu kết quả','verification',true)]},
});
export function templateForTicket(ticket,categoryName=''){
 const text=`${ticket.owner_unit_code||''} ${categoryName}`.toLowerCase();
 return /network|mạng|kết nối/.test(text)?'NETWORK':/hardware|phần cứng|thiết bị/.test(text)?'HARDWARE':/account|tài khoản|quyền/.test(text)?'ACCOUNT':/application|phần mềm|lms/.test(text)?'SOFTWARE':'GENERAL';
}
export const parseChecks=value=>typeof value==='string'?JSON.parse(value):value;
export function workReadiness(record){
 if(!record||!Object.hasOwn(workTemplates,record.template_key))return{ready:false,missing:['Chưa lập hồ sơ xử lý']};
 const missing=[];
 for(const [key,label] of [['diagnosis','Kết quả chẩn đoán'],['root_cause','Nguyên nhân hoặc điều chưa xác định'],['actions_taken','Cách khắc phục'],['verification','Kết quả kiểm chứng'],['public_summary','Nội dung bàn giao cho người dùng']])if(String(record[key]||'').trim().length<10)missing.push(label);
 const checks=parseChecks(record.checks)||[];
 for(const definition of workTemplates[record.template_key]?.checks||[]){
  const result=checks.find(row=>row.key===definition.key);
  if(!result||!['DONE','NOT_APPLICABLE'].includes(result.result)||(definition.required&&result.result!=='DONE')||(result.result==='NOT_APPLICABLE'&&String(result.note||'').trim().length<5))missing.push(definition.label);
 }
 return{ready:missing.length===0,missing};
}
export function assertWorkReady(record){const readiness=workReadiness(record);if(!readiness.ready)fail(409,'Hoàn tất chẩn đoán, cách xử lý, kiểm chứng và checklist trước khi ghi nhận đã xử lý.','WORK_RECORD_INCOMPLETE');}
