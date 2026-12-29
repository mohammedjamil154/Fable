import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { t } from "./i18n";
import "./index.css";
import "./rtl.css";
import "./archive.css";

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <main><p role="alert">{t("Something went wrong.")}</p><button className="pill" onClick={() => { location.hash = ""; location.reload(); }}>{t("Back to Home")}</button></main>
      : this.props.children;
  }
}
createRoot(document.getElementById("root")!).render(<Boundary><App /></Boundary>);
