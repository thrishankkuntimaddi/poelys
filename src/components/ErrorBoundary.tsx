import { Component, type ReactNode } from 'react';

/** Keeps the header and footer up when a page fails to draw. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="section nf"><div className="wrap">
        <p className="t-label t-label--red">Something broke</p>
        <h1 className="t-h1">This page didn't load.</h1>
        <p className="t-lede">The rest of the site still works.</p>
        <div className="btn-row">
          <button className="btn btn--solid" onClick={() => location.reload()}>Try again</button>
          <a href="/" className="btn">Back to Poelys</a>
        </div>
      </div></section>
    );
  }
}
