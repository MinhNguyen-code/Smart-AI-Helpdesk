export const kinds={MAJOR_INCIDENT:'Sự cố diện rộng',PROBLEM:'Problem — điều tra nguyên nhân'};
export const states={OPEN:'Mới ghi nhận',INVESTIGATING:'Đang điều tra',MITIGATED:'Đã giảm ảnh hưởng',RESOLVED:'Đã xử lý',CLOSED:'Đã kết thúc'};
export const causes={UNKNOWN:'Chưa xác định',HYPOTHESIS:'Giả thuyết cần xác minh',CONFIRMED:'Đã xác minh'};
export const preventionStates={OPEN:'Cần thực hiện',DONE:'Đã kiểm chứng',CANCELLED:'Dừng có lý do'};
export const eventLabels={CREATED:'Tạo hồ sơ',UPDATED:'Cập nhật điều tra',LINKED:'Liên kết ticket',UNLINKED:'Bỏ liên kết',PUBLIC_UPDATE:'Cập nhật cho người bị ảnh hưởng'};
export const freshIncident=()=>({kind:'MAJOR_INCIDENT',title:'',summary:'',location:'',category_id:null,it_service_id:null,owner_unit_id:null,incident_id:null,status:'OPEN',root_cause_state:'UNKNOWN',root_cause:'',workaround:'',permanent_solution:'',prevention:[],version:0});
const fields=Object.keys(freshIncident());
export const incidentFields=record=>Object.fromEntries(fields.map(key=>[key,record[key]]));
