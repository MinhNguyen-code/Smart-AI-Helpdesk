import {fail} from '../errors/AppError.js';
export function assertServiceApproval(ticket,operation){
 if(['PENDING','REJECTED'].includes(ticket.approval_status)&&!['reply','reply_public','reply_internal','attach'].includes(operation))fail(409,'Yêu cầu dịch vụ chưa được phê duyệt để thực hiện.','SERVICE_APPROVAL_REQUIRED');
}
