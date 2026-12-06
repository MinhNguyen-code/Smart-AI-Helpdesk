export const businessTimeZone='Asia/Ho_Chi_Minh';
export function businessToday(now=new Date()){
  const parts=new Intl.DateTimeFormat('en',{timeZone:businessTimeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const value=type=>parts.find(part=>part.type===type).value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}
