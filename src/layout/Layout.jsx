import React from "react";
import Header from "../components/Header";
import { InstallBanner } from "../components/InstallHelp";
import { AccountPrompt } from "../components/AccountPanel";

const Layout = ({ children }) => (
  <div className="app">
    <Header />
    <main className="main">{children}</main>
    <InstallBanner />
    <AccountPrompt />
  </div>
);

export default Layout;
