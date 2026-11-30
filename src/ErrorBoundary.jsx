import { Component } from "react";

// Safety net: if something crashes inside a tab, show a message and a button
// instead of a blank page. (React needs a class component for this.)
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Simulator crashed:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <h2>Oops — something went wrong.</h2>
        <p className="muted">{String(this.state.error.message || this.state.error)}</p>
        <button className="btn primary" onClick={() => { this.setState({ error: null }); this.props.onReset?.(); }}>
          ⟲ Restart
        </button>
      </div>
    );
  }
}
