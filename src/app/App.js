import React, { useEffect } from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import {
  BrowserRouter as Router,
  useLocation,
} from "react-router-dom";
import withRouter from "../hooks/withRouter";
import AppRoutes from "./routes";
import Headermain from "../header";
import { SoftCursor } from "../components/motion";
import { trackPage } from "../analytics/track";
import "./App.css";

function _ScrollToTop(props) {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return props.children;
}
const ScrollToTop = withRouter(_ScrollToTop);

function SiteFrame() {
  const { pathname } = useLocation();
  const admin = pathname.startsWith("/tino");

  useEffect(() => {
    trackPage(pathname);
  }, [pathname]);

  if (admin) return <AppRoutes />;

  return (
    <>
      <SoftCursor />
      <Headermain />
      <AppRoutes />
    </>
  );
}

export default function App() {
  return (
    <Router basename={process.env.PUBLIC_URL}>
      <ScrollToTop>
        <SiteFrame />
      </ScrollToTop>
    </Router>
  );
}
