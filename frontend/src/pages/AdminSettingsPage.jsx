import { useState } from "react";
import AnalyticsPage from "./AnalyticsPage";
import GeneralSettings from "./GeneralSettings";
import FinancePage from "./FinancePage";
import "../styles/settings-workspace.css";

const tabs = [
    { id: "analytics", label: "Analytics" },
    { id: "finance", label: "Finance" },
    { id: "general", label: "General Settings" }
];

export default function AdminSettingsPage() {
    const [activeTab, setActiveTab] = useState("analytics");

    return (
        <section className="module-page settings-workspace">
            <div className="page-heading-row settings-heading">
                <div>
                    <span className="settings-eyebrow">ADMINISTRATION</span>
                    <h1>Settings & Business Intelligence</h1>
                    <p>Manage platform settings, operational analytics and financial records.</p>
                </div>
            </div>

            <nav className="settings-tabs" aria-label="Settings sections">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        type="button"
                        className={`settings-tab ${activeTab === tab.id ? "active" : ""}`}
                        onClick={() => setActiveTab(tab.id)}
                        aria-current={activeTab === tab.id ? "page" : undefined}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            <div className="settings-tab-content">
                {activeTab === "analytics" && <AnalyticsPage />}
                {activeTab === "finance" && <FinancePage />}
                {activeTab === "general" && <GeneralSettings />}
            </div>
        </section>
    );
}
