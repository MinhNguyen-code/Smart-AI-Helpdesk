/**
 * Deterministic Incident Spike & Outage Hotspot Detector Policy.
 * Groups recent tickets by Category and Support Unit to detect multi-user outages and sudden spikes.
 */

function buildClusterMetrics(dimension, keyId, code, name, items, minTicketCount) {
  const ticketCount = items.length;
  const p1Count = items.filter(t => t.priority === 'P1').length;
  const p2Count = items.filter(t => t.priority === 'P2').length;
  const openCount = items.filter(t => ['OPEN', 'IN_PROGRESS', 'PENDING_USER'].includes(t.status)).length;
  const distinctReporters = new Set(items.map(t => t.reporter_id).filter(Boolean)).size;

  const isMultiUserP1Spike = p1Count >= 2 && distinctReporters >= 2;
  const meetsVolumeThreshold = ticketCount >= minTicketCount;

  if (!meetsVolumeThreshold && !isMultiUserP1Spike) {
    return null;
  }

  const isMultiUserOutage = distinctReporters >= 2;
  const severity =
    isMultiUserP1Spike || (isMultiUserOutage && ticketCount >= minTicketCount * 2)
      ? 'CRITICAL'
      : 'WARNING';

  const timestamps = items
    .map(t => new Date(t.created_at).getTime())
    .filter(ms => Number.isFinite(ms))
    .sort((a, b) => a - b);

  const firstSeenAt = timestamps.length ? new Date(timestamps[0]).toISOString() : null;
  const latestSeenAt = timestamps.length ? new Date(timestamps[timestamps.length - 1]).toISOString() : null;

  const recommendation =
    severity === 'CRITICAL'
      ? 'Phát hiện cụm sự cố khẩn cấp từ nhiều người dùng; khuyến nghị kích hoạt quy trình sự cố diện rộng và chỉ định đầu mối xử lý tập trung.'
      : isMultiUserOutage
        ? 'Nhiều người dùng cùng báo lỗi trong thời gian ngắn; kiểm tra hạ tầng dùng chung của danh mục/nhóm này.'
        : 'Số lượng ticket tăng đột biến từ một nguồn; kiểm tra khả năng gửi trùng hoặc lỗi cục bộ.';

  return {
    dimension,
    id: keyId,
    code: code || null,
    name: name || 'Chưa phân loại',
    severity,
    ticket_count: ticketCount,
    open_count: openCount,
    p1_count: p1Count,
    p2_count: p2Count,
    distinct_reporters: distinctReporters,
    is_multi_user_outage: isMultiUserOutage,
    sample_ticket_codes: items.slice(0, 5).map(t => t.ticket_code).filter(Boolean),
    first_seen_at: firstSeenAt,
    latest_seen_at: latestSeenAt,
    recommendation,
  };
}

export function detectOutageHotspots(
  recentTickets = [],
  { windowMinutes = 60, minTicketCount = 3, now = new Date() } = {}
) {
  const byCategory = new Map();
  const byUnit = new Map();

  for (const ticket of recentTickets) {
    const catKey = ticket.category_id ?? 'uncategorized';
    if (!byCategory.has(catKey)) {
      byCategory.set(catKey, {
        id: ticket.category_id ?? null,
        name: ticket.category_name || 'Chưa phân loại',
        items: [],
      });
    }
    byCategory.get(catKey).items.push(ticket);

    if (ticket.owner_unit_id != null) {
      const unitKey = ticket.owner_unit_id;
      if (!byUnit.has(unitKey)) {
        byUnit.set(unitKey, {
          id: ticket.owner_unit_id,
          code: ticket.unit_code || null,
          name: ticket.unit_name || `Unit #${ticket.owner_unit_id}`,
          items: [],
        });
      }
      byUnit.get(unitKey).items.push(ticket);
    }
  }

  const hotspots = [];

  for (const group of byUnit.values()) {
    const hotspot = buildClusterMetrics(
      'support_unit',
      group.id,
      group.code,
      group.name,
      group.items,
      minTicketCount
    );
    if (hotspot) hotspots.push(hotspot);
  }

  for (const group of byCategory.values()) {
    const hotspot = buildClusterMetrics(
      'category',
      group.id,
      null,
      group.name,
      group.items,
      minTicketCount
    );
    if (hotspot) hotspots.push(hotspot);
  }

  hotspots.sort(
    (a, b) =>
      (a.severity === 'CRITICAL' ? 0 : 1) - (b.severity === 'CRITICAL' ? 0 : 1) ||
      b.p1_count - a.p1_count ||
      b.ticket_count - a.ticket_count ||
      String(a.dimension).localeCompare(String(b.dimension))
  );

  return {
    evaluated_at: new Date(now).toISOString(),
    window_minutes: windowMinutes,
    min_ticket_count: minTicketCount,
    total_recent_tickets: recentTickets.length,
    outage_detected: hotspots.some(h => h.severity === 'CRITICAL' || h.is_multi_user_outage),
    hotspot_count: hotspots.length,
    hotspots,
  };
}
