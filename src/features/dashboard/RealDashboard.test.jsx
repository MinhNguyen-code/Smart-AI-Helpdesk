import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import RealDashboard from './RealDashboard';
import { apiClient } from '../../api/client';

vi.mock('../../api/client', () => ({ apiClient: vi.fn() }));

describe('RealDashboard', () => {
  it('renders SQL API totals and explicit empty averages, not preview metrics', async () => {
    apiClient.mockImplementation(endpoint => {
      if (endpoint.includes('/summary')) {
        return Promise.resolve({ total: 0, mttaSeconds: null, mttrSeconds: null, slaEvaluated: 0, slaCompliant: 0, slaCompliancePercent: null });
      }
      if (endpoint.includes('/hotspots')) {
        return Promise.resolve({ outage_detected: false, hotspot_count: 0, hotspots: [] });
      }
      return Promise.resolve([]);
    });
    render(<RealDashboard />);
    await waitFor(() => expect(within(screen.getByText('Tổng số Ticket').closest('section')).getByText('0')).toBeTruthy());
    expect(screen.getAllByText('Chưa có dữ liệu').length).toBeGreaterThan(0);
    expect(screen.queryByText('95%')).toBeNull();
    expect(apiClient).toHaveBeenCalledTimes(5);
  });

  it('renders outage hotspot warning banner when /analytics/hotspots detects a cluster', async () => {
    apiClient.mockImplementation(endpoint => {
      if (endpoint.includes('/summary')) {
        return Promise.resolve({
          total: 5,
          mttaSeconds: 120,
          mttrSeconds: 600,
          slaEvaluated: 2,
          slaCompliant: 2,
          slaCompliancePercent: 100,
          resolvedCount: 2,
          openBacklogCount: 3,
          slaBreachedCount: 0,
          avgSlaPausedSeconds: 300,
          resolutionRatePercent: 40,
        });
      }
      if (endpoint.includes('/hotspots')) {
        return Promise.resolve({
          outage_detected: true,
          window_minutes: 60,
          min_ticket_count: 3,
          hotspot_count: 1,
          hotspots: [
            {
              dimension: 'support_unit',
              id: 1,
              code: 'NETWORK',
              name: 'IT Mạng',
              severity: 'CRITICAL',
              ticket_count: 4,
              distinct_reporters: 3,
              recommendation: 'Phát hiện cụm sự cố khẩn cấp từ nhiều người dùng.',
            },
          ],
        });
      }
      return Promise.resolve([]);
    });
    render(<RealDashboard />);
    await waitFor(() => expect(screen.getByText(/Cảnh báo nguy cơ sự cố diện rộng/)).toBeTruthy());
    expect(screen.getByText(/IT Mạng \(NETWORK\)/)).toBeTruthy();
    expect(screen.getByText(/4 ticket · 3 người báo/)).toBeTruthy();
    expect(screen.getByText(/Chỉ số Độ tin cậy Hệ thống/)).toBeTruthy();
    expect(screen.getByText('40%')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xuất báo cáo CSV' })).toBeTruthy();
  });
});
