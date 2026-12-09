import { Component } from 'react';

export default class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="app-recovery" role="alert">
        <h1>Không thể mở trang</h1>
        <p>Tải lại để dùng phiên bản mới nhất của Smart IT Helpdesk.</p>
        <button className="button primary" type="button" onClick={() => window.location.reload()}>
          Tải lại trang
        </button>
      </main>
    );
  }
}
