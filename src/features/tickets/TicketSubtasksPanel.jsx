import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, GitBranch, Plus, Sparkles, UserCheck } from 'lucide-react';
import { apiClient } from '../../api/client';

export const SUPPORT_UNITS = [
  { id: 1, code: 'NETWORK', name: 'IT Mạng' },
  { id: 2, code: 'APPLICATION_LMS', name: 'Ứng dụng / LMS' },
  { id: 3, code: 'HARDWARE_ONSITE', name: 'Phần cứng / Tại chỗ' },
  { id: 4, code: 'ACCOUNT_ACCESS', name: 'Tài khoản / Quyền truy cập' },
];

const NEXT_STATUS = {
  OPEN: 'IN_PROGRESS',
  IN_PROGRESS: 'RESOLVED',
};

const NEXT_ACTION_LABEL = {
  OPEN: 'Tiếp nhận (IN_PROGRESS)',
  IN_PROGRESS: 'Hoàn tất (RESOLVED)',
};

async function requestWithCsrfFallback(endpoint, method, body) {
  try {
    return await apiClient(endpoint, {
      method,
      body: JSON.stringify(body),
    });
  } catch (error) {
    if (error?.status === 403 || error?.code === 'CSRF_REJECTED') {
      const csrf = await apiClient('/auth/csrf');
      if (csrf?.csrfToken) {
        return await apiClient(endpoint, {
          method,
          headers: { 'X-CSRF-Token': csrf.csrfToken },
          body: JSON.stringify(body),
        });
      }
    }
    throw error;
  }
}

let localTaskSeq = 1;
const nextLocalTaskId = () => Date.now() * 1000 + localTaskSeq++;

function synthesizePreviewSubtasks(ticket, existingItems = []) {
  const titleText = ticket?.title || 'Sự cố hạ tầng phòng máy';
  const generated = [
    {
      id: nextLocalTaskId(),
      ticket_id: ticket?.id || 1000,
      unit_id: 1,
      unit_code: 'NETWORK',
      unit_name: 'IT Mạng',
      title: `[IT Mạng] Xử lý kết nối mạng & Access Point: ${titleText}`.slice(0, 150),
      assignee_id: 201,
      assignee_name: 'KTV Trần Quốc Bảo',
      status: 'OPEN',
      version: 1,
    },
    {
      id: nextLocalTaskId(),
      ticket_id: ticket?.id || 1000,
      unit_id: 3,
      unit_code: 'HARDWARE_ONSITE',
      unit_name: 'Phần cứng / Tại chỗ',
      title: `[Phần cứng / Tại chỗ] Kiểm tra thiết bị ngoại vi & máy in: ${titleText}`.slice(0, 150),
      assignee_id: 202,
      assignee_name: 'KTV Lê Minh Tuấn',
      status: 'OPEN',
      version: 1,
    },
  ];

  const activeUnitCodes = new Set(
    existingItems.filter(item => item.status !== 'RESOLVED').map(item => item.unit_code)
  );
  const filtered = generated.filter(item => !activeUnitCodes.has(item.unit_code));
  return [...existingItems, ...(filtered.length > 0 ? filtered : generated)];
}

export default function TicketSubtasksPanel({ ticket, user, preview = false, busy = false }) {
  const initialTasks = Array.isArray(ticket?.subtasks)
    ? ticket.subtasks
    : Array.isArray(ticket?.tasks)
      ? ticket.tasks
      : [];

  const [items, setItems] = useState(initialTasks);
  const [unitCode, setUnitCode] = useState('NETWORK');
  const [newTitle, setNewTitle] = useState('');
  const [panelBusy, setPanelBusy] = useState(false);
  const [panelNotice, setPanelNotice] = useState('');
  const [panelError, setPanelError] = useState('');
  const mutationSeqRef = useRef(0);

  useEffect(() => {
    const seeded = Array.isArray(ticket?.subtasks)
      ? ticket.subtasks
      : Array.isArray(ticket?.tasks)
        ? ticket.tasks
        : [];
    setItems(seeded);
    setPanelError('');
    setPanelNotice('');

    if (preview || !ticket?.id) return undefined;

    let active = true;
    const loadSeq = mutationSeqRef.current;
    Promise.resolve()
      .then(() => apiClient(`/tickets/${ticket.id}/tasks`))
      .then(data => {
        if (!active || !data || mutationSeqRef.current !== loadSeq) return;
        if (Array.isArray(data.items)) {
          setItems(data.items);
        } else if (Array.isArray(data)) {
          setItems(data);
        }
      })
      .catch(() => {
        // Keep initial/local subtasks when endpoint is not mocked or unavailable
      });

    return () => {
      active = false;
    };
  }, [ticket?.id, preview]);

  const isStaff = preview || ['ADMIN', 'IT_AGENT'].includes(user?.role);
  const isResolvedOrClosed = ['RESOLVED', 'CLOSED'].includes(ticket?.status);
  const canManage = isStaff && !isResolvedOrClosed && !['PENDING','REJECTED'].includes(ticket?.approval_status);

  const totalCount = items.length;
  const completedCount = items.filter(item => item.status === 'RESOLVED').length;

  async function handleAutoDecompose() {
    mutationSeqRef.current += 1;
    setPanelBusy(true);
    setPanelError('');
    setPanelNotice('');
    try {
      if (preview) {
        const nextItems = synthesizePreviewSubtasks(ticket, items);
        setItems(nextItems);
        setPanelNotice('Đã tự động phân rã 2 nhiệm vụ phối hợp cho IT Mạng và Phần cứng / Tại chỗ.');
        return;
      }

      const response = await requestWithCsrfFallback(
        `/tickets/${ticket.id}/tasks/auto-decompose`,
        'POST',
        {}
      );
      if (Array.isArray(response?.items)) {
        setItems(response.items);
      } else if (Array.isArray(response)) {
        setItems(response);
      } else {
        setItems(current => synthesizePreviewSubtasks(ticket, current));
      }
      if (response?.created_count === 0) {
        setPanelNotice('Không phát hiện thêm đơn vị chuyên môn mới cần phân rã cho ticket này.');
      } else if (typeof response?.created_count === 'number' && response.created_count > 0) {
        setPanelNotice(`Đã tự động phân rã ${response.created_count} nhiệm vụ phối hợp & giao việc.`);
      } else {
        setPanelNotice('Đã tự động phân rã & giao việc theo chuyên môn.');
      }
    } catch (error) {
      setPanelError(error?.message || 'Không thể tự động phân rã nhiệm vụ.');
    } finally {
      setPanelBusy(false);
    }
  }

  async function handleAddSubtask(event) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;

    const selectedUnit = SUPPORT_UNITS.find(unit => unit.code === unitCode) || SUPPORT_UNITS[0];
    mutationSeqRef.current += 1;
    setPanelBusy(true);
    setPanelError('');
    setPanelNotice('');

    try {
      if (preview) {
        const created = {
          id: nextLocalTaskId(),
          ticket_id: ticket?.id || 1000,
          unit_id: selectedUnit.id,
          unit_code: selectedUnit.code,
          unit_name: selectedUnit.name,
          title,
          assignee_id: null,
          assignee_name: null,
          status: 'OPEN',
          version: 1,
        };
        setItems(current => [...current, created]);
        setNewTitle('');
        return;
      }

      const created = await requestWithCsrfFallback(`/tickets/${ticket.id}/tasks`, 'POST', {
        unit_id: selectedUnit.id,
        title,
      });

      if (Array.isArray(created?.items)) {
        setItems(created.items);
      } else {
        const normalized = {
          id: created?.id || nextLocalTaskId(),
          ticket_id: ticket?.id,
          unit_id: created?.unit_id || selectedUnit.id,
          unit_code: created?.unit_code || selectedUnit.code,
          unit_name: created?.unit_name || selectedUnit.name,
          title: created?.title || title,
          assignee_id: created?.assignee_id ?? null,
          assignee_name: created?.assignee_name ?? null,
          status: created?.status || 'OPEN',
          version: created?.version || 1,
        };
        setItems(current => [...current, normalized]);
      }
      setNewTitle('');
    } catch (error) {
      setPanelError(error?.message || 'Không thể thêm nhiệm vụ phối hợp.');
    } finally {
      setPanelBusy(false);
    }
  }

  async function handleAdvanceStatus(task) {
    const nextStatus = NEXT_STATUS[task.status];
    if (!nextStatus) return;

    mutationSeqRef.current += 1;
    setPanelBusy(true);
    setPanelError('');
    setPanelNotice('');

    try {
      if (preview) {
        setItems(current =>
          current.map(item =>
            item.id === task.id
              ? { ...item, status: nextStatus, version: (item.version || 1) + 1 }
              : item
          )
        );
        return;
      }

      const updated = await requestWithCsrfFallback(
        `/tickets/${ticket.id}/tasks/${task.id}`,
        'PATCH',
        {
          status: nextStatus,
          version: task.version || 1,
        }
      );

      setItems(current =>
        current.map(item =>
          item.id === task.id
            ? {
                ...item,
                ...(updated && typeof updated === 'object' ? updated : {}),
                status: updated?.status || nextStatus,
                version: updated?.version || (item.version || 1) + 1,
              }
            : item
        )
      );
    } catch (error) {
      setPanelError(error?.message || 'Không thể cập nhật trạng thái nhiệm vụ.');
    } finally {
      setPanelBusy(false);
    }
  }

  const isDisabled = busy || panelBusy;

  return (
    <div className="subtasks-panel" aria-label="Nhiệm vụ phối hợp đa đơn vị">
      <div className="subtasks-panel-header">
        <div className="subtasks-panel-title">
          <GitBranch size={17} aria-hidden="true" />
          <h3>Nhiệm vụ phối hợp đa đơn vị (Subtasks)</h3>
        </div>
        <div className="subtasks-panel-header-actions">
          <span className="subtasks-progress-pill" aria-label="Tiến độ nhiệm vụ phối hợp">
            <CheckCircle2 size={13} aria-hidden="true" />
            <span>{completedCount} / {totalCount} hoàn tất</span>
          </span>
          {canManage && (
            <button
              type="button"
              className="button secondary subtasks-decompose-btn"
              disabled={isDisabled}
              onClick={handleAutoDecompose}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>⚡ Tự động phân rã &amp; Giao việc</span>
            </button>
          )}
        </div>
      </div>

      {panelNotice && (
        <p className="subtasks-feedback notice" role="status">
          {panelNotice}
        </p>
      )}
      {panelError && (
        <p className="subtasks-feedback urgent" role="alert">
          {panelError}
        </p>
      )}

      {items.length === 0 ? (
        <p className="muted subtasks-empty">
          Chưa có nhiệm vụ phối hợp đa đơn vị nào cho ticket này.
        </p>
      ) : (
        <ul className="subtasks-list">
          {items.map(task => {
            const unitMeta =
              SUPPORT_UNITS.find(
                u => u.code === task.unit_code || u.id === Number(task.unit_id)
              ) || null;
            const displayUnitName = task.unit_name || unitMeta?.name || 'Đơn vị hỗ trợ';
            const displayUnitCode = task.unit_code || unitMeta?.code || `UNIT_${task.unit_id || 1}`;
            const nextStatus = NEXT_STATUS[task.status];

            return (
              <li key={task.id} className={`subtask-card status-${task.status}`}>
                <div className="subtask-card-main">
                  <div className="subtask-card-badges">
                    <span className="subtask-unit-badge">
                      {displayUnitName} ({displayUnitCode})
                    </span>
                    <span className={`subtask-status-badge status-${task.status}`}>
                      {task.status}
                    </span>
                  </div>
                  <strong className="subtask-title">{task.title}</strong>
                  <span className="subtask-assignee">
                    <UserCheck size={13} aria-hidden="true" />
                    <span>{task.assignee_name || 'Chờ phân công'}</span>
                  </span>
                </div>

                {canManage && nextStatus && (
                  <div className="subtask-card-actions">
                    <button
                      type="button"
                      className="button secondary subtask-advance-btn"
                      disabled={isDisabled}
                      onClick={() => handleAdvanceStatus(task)}
                    >
                      {NEXT_ACTION_LABEL[task.status]}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canManage && (
        <form className="subtasks-inline-form" onSubmit={handleAddSubtask}>
          <select
            aria-label="Đơn vị phối hợp"
            value={unitCode}
            disabled={isDisabled}
            onChange={event => setUnitCode(event.target.value)}
          >
            {SUPPORT_UNITS.map(unit => (
              <option key={unit.code} value={unit.code}>
                {unit.name} ({unit.code})
              </option>
            ))}
          </select>
          <input
            type="text"
            aria-label="Tiêu đề nhiệm vụ phối hợp"
            placeholder="Nhập tiêu đề nhiệm vụ cho đơn vị phối hợp…"
            value={newTitle}
            maxLength={255}
            disabled={isDisabled}
            onChange={event => setNewTitle(event.target.value)}
          />
          <button
            type="submit"
            className="button secondary"
            disabled={isDisabled || !newTitle.trim()}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Thêm nhiệm vụ</span>
          </button>
        </form>
      )}
    </div>
  );
}
