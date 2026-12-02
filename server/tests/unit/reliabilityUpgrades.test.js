import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSlaPauseExtension } from '../../src/policies/ticketPolicy.js';
import { detectOutageHotspots } from '../../src/policies/outageDetectorPolicy.js';
import { validateTriageSimulationInput } from '../../src/validators/triageValidator.js';
import { validateHotspotQuery } from '../../src/validators/analyticsValidator.js';
import { validateSimilarTicketQuery } from '../../src/validators/ticketValidator.js';

test('Upgrade 1: validateTriageSimulationInput validates dry-run simulation payloads', () => {
  assert.deepEqual(
    validateTriageSimulationInput({
      title: '  Máy chủ bị sập ',
      description: ' Không truy cập được ',
      impact: 'department',
      category_id: 2,
    }),
    {
      title: 'Máy chủ bị sập',
      description: 'Không truy cập được',
      impact: 'department',
      category_id: 2,
    }
  );
  assert.throws(() => validateTriageSimulationInput({ title: '' }), {
    statusCode: 400,
    code: 'INVALID_INPUT',
  });
  assert.throws(() => validateTriageSimulationInput({ title: 'Valid', category_id: -1 }), {
    statusCode: 400,
    code: 'INVALID_INPUT',
  });
});

test('Upgrade 2: calculateSlaPauseExtension shifts resolution_deadline_at by exact PENDING_USER duration', () => {
  const ticket = {
    id: 50,
    status: 'PENDING_USER',
    pending_user_started_at: '2026-12-01T01:00:00.000Z',
    resolution_deadline_at: '2026-12-01T03:00:00.000Z',
    sla_paused_seconds: 120,
  };
  const resumedAt = new Date('2026-12-01T01:25:00.000Z'); // 25 minutes = 1500 seconds paused
  const result = calculateSlaPauseExtension(ticket, resumedAt);

  assert.equal(result.pending_user_started_at, null);
  assert.equal(result.extended_seconds, 1500);
  assert.equal(result.sla_paused_seconds, 1620); // 120 + 1500
  assert.equal(result.resolution_deadline_at.toISOString(), '2026-12-01T03:25:00.000Z');
});

test('Upgrade 3: detectOutageHotspots identifies multi-user P1 spikes and distinguishes single-user bursts', () => {
  const now = new Date('2026-12-01T03:00:00.000Z');
  const recentTickets = [
    {
      id: 101,
      ticket_code: 'T101',
      reporter_id: 11,
      category_id: 1,
      category_name: 'Mạng & Kết nối',
      owner_unit_id: 1,
      unit_code: 'NETWORK',
      unit_name: 'IT Mạng',
      priority: 'P1',
      status: 'OPEN',
      created_at: '2026-12-01T02:45:00.000Z',
    },
    {
      id: 102,
      ticket_code: 'T102',
      reporter_id: 12,
      category_id: 1,
      category_name: 'Mạng & Kết nối',
      owner_unit_id: 1,
      unit_code: 'NETWORK',
      unit_name: 'IT Mạng',
      priority: 'P1',
      status: 'IN_PROGRESS',
      created_at: '2026-12-01T02:50:00.000Z',
    },
    {
      id: 201,
      ticket_code: 'T201',
      reporter_id: 99,
      category_id: 3,
      category_name: 'Phần cứng & Thiết bị',
      owner_unit_id: 3,
      unit_code: 'HARDWARE_ONSITE',
      unit_name: 'Phần cứng / Tại chỗ',
      priority: 'P3',
      status: 'OPEN',
      created_at: '2026-12-01T02:40:00.000Z',
    },
    {
      id: 202,
      ticket_code: 'T202',
      reporter_id: 99,
      category_id: 3,
      category_name: 'Phần cứng & Thiết bị',
      owner_unit_id: 3,
      unit_code: 'HARDWARE_ONSITE',
      unit_name: 'Phần cứng / Tại chỗ',
      priority: 'P3',
      status: 'OPEN',
      created_at: '2026-12-01T02:41:00.000Z',
    },
    {
      id: 203,
      ticket_code: 'T203',
      reporter_id: 99,
      category_id: 3,
      category_name: 'Phần cứng & Thiết bị',
      owner_unit_id: 3,
      unit_code: 'HARDWARE_ONSITE',
      unit_name: 'Phần cứng / Tại chỗ',
      priority: 'P3',
      status: 'OPEN',
      created_at: '2026-12-01T02:42:00.000Z',
    },
  ];

  const report = detectOutageHotspots(recentTickets, { windowMinutes: 60, minTicketCount: 3, now });
  assert.equal(report.outage_detected, true);
  assert.equal(report.hotspot_count, 4); // 2 unit hotspots + 2 category hotspots

  const criticalNetworkUnit = report.hotspots.find(
    h => h.dimension === 'support_unit' && h.code === 'NETWORK'
  );
  assert.ok(criticalNetworkUnit);
  assert.equal(criticalNetworkUnit.severity, 'CRITICAL');
  assert.equal(criticalNetworkUnit.is_multi_user_outage, true);
  assert.equal(criticalNetworkUnit.distinct_reporters, 2);

  const singleUserHardware = report.hotspots.find(
    h => h.dimension === 'support_unit' && h.code === 'HARDWARE_ONSITE'
  );
  assert.ok(singleUserHardware);
  assert.equal(singleUserHardware.severity, 'WARNING');
  assert.equal(singleUserHardware.is_multi_user_outage, false);
  assert.equal(singleUserHardware.distinct_reporters, 1);

  assert.deepEqual(validateHotspotQuery({ windowMinutes: '30', minTicketCount: '4' }), {
    windowMinutes: 30,
    minTicketCount: 4,
  });
  assert.throws(() => validateHotspotQuery({ windowMinutes: '2' }), {
    statusCode: 400,
    code: 'INVALID_INPUT',
  });
});

test('Error Prevention: validateSimilarTicketQuery trims valid queries and rejects oversized input', () => {
  assert.equal(validateSimilarTicketQuery({ q: '  Lỗi Wi-Fi tầng 3  ' }), 'Lỗi Wi-Fi tầng 3');
  assert.equal(validateSimilarTicketQuery({}), '');
  assert.throws(() => validateSimilarTicketQuery({ q: 'a'.repeat(201) }), {
    statusCode: 400,
  });
});
