import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RealDashboard from './RealDashboard';
import { apiClient } from '../../api/client';

vi.mock('../../api/client', () => ({ apiClient: vi.fn() }));

const report=patch=>({summary:{total:0,mttaSeconds:null,mttrSeconds:null,slaEvaluated:0,slaCompliant:0,slaCompliancePercent:null,resolvedCount:0,openBacklogCount:0,slaBreachedCount:0,avgSlaPausedSeconds:null,resolutionRatePercent:null,incidentTotal:0,incidentMttrSeconds:null,incidentMttrCount:0,incidentResolvedCount:0},daily:[],prioritiesData:[],categories:[],hotspots:{outage_detected:false,hotspot_count:0,hotspots:[]},serviceMetrics:{selfService:{percent:null,resolved:0,unresolved:0,notTried:0,formula:'RESOLVED / (RESOLVED + UNRESOLVED)',source:'diagnostic_sessions'},knowledgeReuse:{reuses:0,articles:0,formula:'Unique per revision and user'},csat:{eligible:0,responses:0,averageRating:null,responsePercent:null,formula:'average = sum/responses',source:'ticket_csat'},mttr:{incidentSeconds:null,eligibleIncidents:0,formula:'mean elapsed',source:'tickets'},sla:{compliancePercent:null,compliant:0,evaluated:0,breached:0,formula:'eligible compliant/evaluated',source:'tickets'},reopened:{tickets:0,events:0,formula:'distinct tickets',source:'ticket_history'},incidentRecurrence:{groupCount:0,reportedGroups:[],limitation:'Repeat signal only'},workload:{asOfUtc:'2026-12-06 00:00:00',openTickets:0,unassigned:0,waitingForUser:0,pendingServiceApproval:0,teams:[],hasMore:false,formula:'open now',source:'tickets'}},...patch});

describe('RealDashboard', () => {
  it('renders SQL API totals and explicit empty averages, not preview metrics', async () => {
    apiClient.mockResolvedValue(report());
    render(<MemoryRouter><RealDashboard /></MemoryRouter>);
    await waitFor(() => expect(within(screen.getByText('Tổng số Ticket').closest('section')).getByText('0')).toBeTruthy());
    expect(screen.getAllByText('Chưa có dữ liệu').length).toBeGreaterThan(0);
    expect(screen.queryByText('95%')).toBeNull();
    expect(apiClient).toHaveBeenCalledTimes(1);
    expect(apiClient.mock.calls[0][0]).toMatch(/^\/analytics\/report\?/);
  });

  it('keeps the loaded period on a rejected custom range and only fetches when applied', async () => {
    apiClient.mockResolvedValueOnce(report()).mockRejectedValueOnce(Object.assign(new Error('Chờ trước khi thử lại'), {status:429}));
    render(<MemoryRouter><RealDashboard /></MemoryRouter>);
    const exportButton = await screen.findByRole('button', {name:'Xuất báo cáo CSV'});
    await waitFor(() => expect(exportButton).not.toBeDisabled());
    const period = document.querySelector('.report-toolbar > span').textContent;
    const priorCalls = apiClient.mock.calls.length;
    fireEvent.click(screen.getByRole('button', {name:'Tùy chỉnh'}));
    fireEvent.change(screen.getByLabelText('Từ ngày'), {target:{value:'2025-01-01'}});
    expect(apiClient.mock.calls).toHaveLength(priorCalls);
    fireEvent.click(screen.getByRole('button', {name:'Áp dụng'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('Đang hiển thị kỳ đã tải');
    expect(document.querySelector('.report-toolbar > span')).toHaveTextContent(period);
    expect(exportButton).toBeDisabled();
    expect(screen.getByRole('heading', {name:'Phân tích báo cáo và phòng ngừa sự cố'})).toBeVisible();
  });

  it('renders outage hotspot warning banner when /analytics/hotspots detects a cluster', async () => {
    apiClient.mockImplementation(endpoint => {
      if (endpoint.includes('/report')) {
        return Promise.resolve(report({summary:{...report().summary,total:5,mttaSeconds:120,mttrSeconds:600,slaEvaluated:2,slaCompliant:2,slaCompliancePercent:100,resolvedCount:2,openBacklogCount:3,slaBreachedCount:0,avgSlaPausedSeconds:300,resolutionRatePercent:40},hotspots:{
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
        }}));
      }
      return Promise.resolve([]);
    });
    render(<MemoryRouter><RealDashboard /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText(/Cảnh báo nguy cơ sự cố diện rộng/)).toBeTruthy());
    expect(screen.getByText(/IT Mạng \(NETWORK\)/)).toBeTruthy();
    expect(screen.getByText(/4 ticket · 3 người báo/)).toBeTruthy();
    expect(screen.getByText(/Chỉ số Độ tin cậy Hệ thống/)).toBeTruthy();
    expect(screen.getByText('40%')).toBeTruthy();
    expect(screen.getByText('Hiệu quả dịch vụ và tải hỗ trợ')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xuất báo cáo CSV' })).toBeTruthy();
  });
});
